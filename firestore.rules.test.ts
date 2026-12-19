// Reference security specification tests for IRIDIUM663 Quant Lab Firestore Rules
// Verify every "Dirty Dozen" adversarial payload is rejected by firestore.rules.
export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  reason: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  { id: 1, name: 'Cross-user journal get', collection: 'users/victimUid/journal/entry1', operation: 'get', expected: 'PERMISSION_DENIED', reason: 'isOwner(userId) blocks non-owner reads.' },
  { id: 2, name: 'Cross-user strategies list', collection: 'users/victimUid/strategies', operation: 'list', expected: 'PERMISSION_DENIED', reason: 'allow list requires isOwner(userId) && resource.data.ownerId == request.auth.uid.' },
  { id: 3, name: 'Identity spoofing ownerId', collection: 'users/userA/journal/j1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'isValidJournalRecord enforces data.ownerId == userId.' },
  { id: 4, name: 'Shadow field injection (isAdmin)', collection: 'users/userA/strategies/s1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'keys().hasOnly() rejects undeclared shadow fields.' },
  { id: 5, name: 'Unverified email write', collection: 'users/userA/strategies/s1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'isVerifiedOwner checks request.auth.token.email_verified == true.' },
  { id: 6, name: 'Poisoned 200-char doc ID', collection: 'users/userA/strategies/' + 'a'.repeat(200), operation: 'create', expected: 'PERMISSION_DENIED', reason: 'isValidId enforces size <= 128.' },
  { id: 7, name: 'Invalid symbol regex', collection: 'users/userA/journal/j2', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'isValidSymbol enforces ^[A-Z0-9.\\-]+$.' },
  { id: 8, name: 'Oversized journal notes (601 chars)', collection: 'users/userA/journal/j3', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'data.notes.size() <= 600.' },
  { id: 9, name: 'Forged createdAt timestamp', collection: 'users/userA/backtests/b1', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'incoming().createdAt == request.time.' },
  { id: 10, name: 'Mutating immutable ownerId', collection: 'users/userA/propAccounts/p1', operation: 'update', expected: 'PERMISSION_DENIED', reason: 'incoming().ownerId == existing().ownerId and affectedKeys().hasOnly().' },
  { id: 11, name: 'Invalid prop account phase enum', collection: 'users/userA/propAccounts/p2', operation: 'create', expected: 'PERMISSION_DENIED', reason: 'data.phase in [EVAL, PA, FUNDED].' },
  { id: 12, name: 'Type-poisoned balance update', collection: 'users/userA/propAccounts/p1', operation: 'update', expected: 'PERMISSION_DENIED', reason: 'isValidPropAccount requires data.currentBalance is number.' },
];
