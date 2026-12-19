// Executable security tests for firestore.rules ("Dirty Dozen" + positive controls).
// Run with:  npm run test:rules   (starts the Firestore emulator; requires Java 11+)
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-iridium663',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(async () => env.cleanup());
beforeEach(async () => env.clearFirestore());

const verified = (uid: string) => env.authenticatedContext(uid, { email_verified: true }).firestore();
const unverified = (uid: string) => env.authenticatedContext(uid, { email_verified: false }).firestore();

const strategy = (uid: string, extra: Record<string, unknown> = {}) => ({
  ownerId: uid,
  name: 'ORB test',
  symbol: 'MES',
  timeframe: '15M',
  strategyType: 'ORB',
  config: { risk: 1 },
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra,
});

const journal = (uid: string, extra: Record<string, unknown> = {}) => ({
  ownerId: uid,
  symbol: 'MES',
  side: 'LONG',
  qty: 1,
  entryPrice: 5000,
  exitPrice: 5010,
  pnl: 50,
  rMultiple: 1,
  setupTag: 'ORB',
  sessionTag: 'NY_OPEN',
  notes: 'ok',
  source: 'MANUAL',
  tradeTimeMs: 1_700_000_000_000,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra,
});

const backtest = (uid: string, extra: Record<string, unknown> = {}) => ({
  ownerId: uid,
  name: 'run 1',
  symbol: 'MES',
  timeframe: '15M',
  strategyType: 'ORB',
  totalReturnPct: 5,
  sharpeRatio: 1.2,
  maxDrawdownPct: 3,
  winRatePct: 55,
  profitFactor: 1.4,
  totalTrades: 100,
  finalEquity: 105000,
  createdAt: serverTimestamp(),
  ...extra,
});

const propAccount = (uid: string, extra: Record<string, unknown> = {}) => ({
  ownerId: uid,
  firmName: 'Apex',
  label: 'Eval 1',
  phase: 'EVAL',
  accountSize: 50000,
  currentBalance: 50000,
  highWaterMark: 50000,
  profitTarget: 3000,
  maxDrawdown: 2500,
  dailyLossLimit: 1000,
  bestDayPnl: 0,
  consistencyPct: 0,
  tradingDays: 0,
  minTradingDays: 5,
  copyGroup: 'A',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra,
});

const ledger = (uid: string) => ({
  ownerId: uid,
  eventType: 'DEPOSIT',
  amount: 1000,
  equityAfter: 251000,
  note: 'test',
  createdAt: serverTimestamp(),
});

/** Writes a document bypassing rules (test fixtures only). */
async function seed(path: string, data: Record<string, unknown>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), path), data);
  });
}
const seededTimestamps = { createdAt: Timestamp.now(), updatedAt: Timestamp.now() };

describe('positive controls (the rules must not be so strict the app breaks)', () => {
  it('verified owner can create and read their own strategy', async () => {
    const db = verified('userA');
    await assertSucceeds(setDoc(doc(db, 'users/userA/strategies/s1'), strategy('userA')));
    await assertSucceeds(getDoc(doc(db, 'users/userA/strategies/s1')));
  });

  it('owner can list own journal when filtering by ownerId', async () => {
    await seed('users/userA/journal/j1', journal('userA', seededTimestamps));
    const db = verified('userA');
    await assertSucceeds(getDocs(query(collection(db, 'users/userA/journal'), where('ownerId', '==', 'userA'))));
  });

  it('owner can update an allowed journal field', async () => {
    await seed('users/userA/journal/j1', journal('userA', seededTimestamps));
    await assertSucceeds(
      updateDoc(doc(verified('userA'), 'users/userA/journal/j1'), { notes: 'edited', updatedAt: serverTimestamp() })
    );
  });
});

describe('Dirty Dozen: every one of these must be PERMISSION_DENIED', () => {
  it('1. cross-user journal get', async () => {
    await seed('users/victimUid/journal/entry1', journal('victimUid', seededTimestamps));
    await assertFails(getDoc(doc(verified('attackerUid'), 'users/victimUid/journal/entry1')));
  });

  it('2. cross-user strategies list', async () => {
    await assertFails(
      getDocs(query(collection(verified('attackerUid'), 'users/victimUid/strategies'), where('ownerId', '==', 'victimUid')))
    );
  });

  it('3. identity spoofing ownerId on create', async () => {
    await assertFails(setDoc(doc(verified('userA'), 'users/userA/journal/j1'), journal('userB')));
  });

  it('4. shadow field injection (isAdmin)', async () => {
    await assertFails(setDoc(doc(verified('userA'), 'users/userA/strategies/s1'), strategy('userA', { isAdmin: true })));
  });

  it('5. unverified email write', async () => {
    await assertFails(setDoc(doc(unverified('userA'), 'users/userA/strategies/s1'), strategy('userA')));
  });

  it('6. poisoned 200-char document id', async () => {
    await assertFails(setDoc(doc(verified('userA'), `users/userA/strategies/${'a'.repeat(200)}`), strategy('userA')));
  });

  it('7. invalid symbol regex', async () => {
    await assertFails(setDoc(doc(verified('userA'), 'users/userA/journal/j2'), journal('userA', { symbol: 'es<script>' })));
  });

  it('8. oversized journal notes (601 chars)', async () => {
    await assertFails(setDoc(doc(verified('userA'), 'users/userA/journal/j3'), journal('userA', { notes: 'x'.repeat(601) })));
  });

  it('9. forged createdAt timestamp', async () => {
    await assertFails(
      setDoc(doc(verified('userA'), 'users/userA/backtests/b1'), backtest('userA', { createdAt: Timestamp.fromDate(new Date('2020-01-01')) }))
    );
  });

  it('10. mutating immutable ownerId', async () => {
    await seed('users/userA/propAccounts/p1', propAccount('userA', seededTimestamps));
    await assertFails(
      updateDoc(doc(verified('userA'), 'users/userA/propAccounts/p1'), { ownerId: 'userB', updatedAt: serverTimestamp() })
    );
  });

  it('11. invalid prop account phase enum', async () => {
    await assertFails(setDoc(doc(verified('userA'), 'users/userA/propAccounts/p2'), propAccount('userA', { phase: 'GODMODE' })));
  });

  it('12. type-poisoned balance update', async () => {
    await seed('users/userA/propAccounts/p1', propAccount('userA', seededTimestamps));
    await assertFails(
      updateDoc(doc(verified('userA'), 'users/userA/propAccounts/p1'), { currentBalance: 'not-a-number', updatedAt: serverTimestamp() })
    );
  });
});

describe('extra hardening checks', () => {
  it('ledger is append-only: owner can create but not update or delete', async () => {
    const db = verified('userA');
    await assertSucceeds(setDoc(doc(db, 'users/userA/ledger/l1'), ledger('userA')));
    await assertFails(updateDoc(doc(db, 'users/userA/ledger/l1'), { note: 'tampered' }));
    await assertFails(deleteDoc(doc(db, 'users/userA/ledger/l1')));
  });

  it('backtests are immutable after creation', async () => {
    const db = verified('userA');
    await assertSucceeds(setDoc(doc(db, 'users/userA/backtests/b1'), backtest('userA')));
    await assertFails(updateDoc(doc(db, 'users/userA/backtests/b1'), { totalReturnPct: 9999 }));
  });

  it('anything outside the declared paths is denied', async () => {
    await assertFails(setDoc(doc(verified('userA'), 'public/anything'), { x: 1 }));
    await assertFails(getDocs(collection(verified('userA'), 'users')));
  });
});
