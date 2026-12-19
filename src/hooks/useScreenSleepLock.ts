import { useCallback, useEffect, useRef, useState } from 'react';

export interface LockPolicy {
  /** Lock when the device sleeps, suspends, or the OS locks the screen (via clock-jump + optional IdleDetector). */
  lockOnSleep: boolean;
  /** Optional minutes the tab can remain hidden before locking (0 = never lock just from switching tabs). */
  hiddenMinutes: number;
}

export type IdleDetectorStatus = 'unsupported' | 'prompt' | 'granted' | 'denied';

const POLICY_STORAGE_KEY = 'iridium663_lock_policy';
const DEFAULT_POLICY: LockPolicy = { lockOnSleep: true, hiddenMinutes: 0 };
const HEARTBEAT_MS = 5_000;
// If the JS timer stalls for >= 45s while the tab is visible, the computer slept/suspended or the screen locked.
const SLEEP_GAP_MS = 45_000;

interface IdleDetectorLike extends EventTarget {
  screenState?: 'locked' | 'unlocked';
  start: (options?: { threshold?: number; signal?: AbortSignal }) => Promise<void>;
}

interface IdleDetectorCtor {
  new (): IdleDetectorLike;
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function getIdleDetectorCtor(): IdleDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { IdleDetector?: IdleDetectorCtor }).IdleDetector;
  return typeof ctor === 'function' ? ctor : null;
}

export function loadLockPolicy(): LockPolicy {
  if (typeof window === 'undefined') return DEFAULT_POLICY;
  try {
    const raw = window.localStorage.getItem(POLICY_STORAGE_KEY);
    if (!raw) return DEFAULT_POLICY;
    const parsed = JSON.parse(raw) as Partial<LockPolicy>;
    return {
      lockOnSleep: typeof parsed.lockOnSleep === 'boolean' ? parsed.lockOnSleep : true,
      hiddenMinutes:
        typeof parsed.hiddenMinutes === 'number' && parsed.hiddenMinutes >= 0 && parsed.hiddenMinutes <= 240
          ? parsed.hiddenMinutes
          : 0,
    };
  } catch {
    return DEFAULT_POLICY;
  }
}

export function saveLockPolicy(policy: LockPolicy) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(POLICY_STORAGE_KEY, JSON.stringify(policy));
  } catch {
    // ignore storage errors
  }
}

/**
 * Locks the terminal only when:
 *  - The PC sleeps / screen turns off (detected via visible-tab heartbeat clock-jump and optional OS IdleDetector), or
 *  - The user explicitly enabled a hidden-tab timeout and kept the tab hidden past that duration.
 * Never locks mid-session while the user is actively trading or briefly switching apps/tabs.
 */
export function useScreenSleepLock(
  enabled: boolean,
  policy: LockPolicy,
  onLock: () => void
) {
  const onLockRef = useRef(onLock);
  onLockRef.current = onLock;

  const [idleStatus, setIdleStatus] = useState<IdleDetectorStatus>(() =>
    getIdleDetectorCtor() ? 'prompt' : 'unsupported'
  );

  // Check current IdleDetector permission state passively (never auto-prompts).
  useEffect(() => {
    const ctor = getIdleDetectorCtor();
    if (!ctor || typeof navigator === 'undefined' || !navigator.permissions?.query) {
      setIdleStatus(ctor ? 'prompt' : 'unsupported');
      return;
    }
    let cancelled = false;
    navigator.permissions
      .query({ name: 'idle-detection' as PermissionName })
      .then((res) => {
        if (cancelled) return;
        if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
          setIdleStatus(res.state);
        }
        res.onchange = () => {
          if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
            setIdleStatus(res.state);
          }
        };
      })
      .catch(() => {
        if (!cancelled) setIdleStatus('prompt');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const requestOsScreenLock = useCallback(async () => {
    const ctor = getIdleDetectorCtor();
    if (!ctor?.requestPermission) return false;
    try {
      const result = await ctor.requestPermission();
      setIdleStatus(result);
      return result === 'granted';
    } catch {
      setIdleStatus('denied');
      return false;
    }
  }, []);

  // Heartbeat clock-jump detector (sleep/suspend) + optional hidden-tab timeout.
  useEffect(() => {
    if (!enabled) return;

    let lastVisibleTick = Date.now();
    let hiddenAt: number | null = document.hidden ? Date.now() : null;
    let locked = false;

    const triggerLock = () => {
      if (locked) return;
      locked = true;
      onLockRef.current();
    };

    const interval = window.setInterval(() => {
      const now = Date.now();
      if (!document.hidden) {
        if (policy.lockOnSleep && now - lastVisibleTick >= SLEEP_GAP_MS) {
          triggerLock();
          return;
        }
        lastVisibleTick = now;
      }
    }, HEARTBEAT_MS);

    const handleVisibilityChange = () => {
      const now = Date.now();
      if (document.hidden) {
        hiddenAt = now;
      } else {
        // Tab just became visible again
        if (hiddenAt !== null && policy.hiddenMinutes > 0 && now - hiddenAt >= policy.hiddenMinutes * 60_000) {
          triggerLock();
          return;
        }
        hiddenAt = null;
        // Reset visible heartbeat so switching back from another tab never false-triggers sleep lock
        lastVisibleTick = now;
      }
    };

    const handleWindowFocus = () => {
      if (!document.hidden) {
        const now = Date.now();
        if (policy.lockOnSleep && hiddenAt === null && now - lastVisibleTick >= SLEEP_GAP_MS) {
          triggerLock();
          return;
        }
        lastVisibleTick = now;
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [enabled, policy.lockOnSleep, policy.hiddenMinutes]);

  // Exact OS screen-lock / monitor-off detection via IdleDetector when already granted.
  useEffect(() => {
    if (!enabled || !policy.lockOnSleep || idleStatus !== 'granted') return;
    const Ctor = getIdleDetectorCtor();
    if (!Ctor) return;

    const controller = new AbortController();
    const detector = new Ctor();
    const handleChange = () => {
      if (detector.screenState === 'locked') {
        onLockRef.current();
      }
    };
    detector.addEventListener('change', handleChange);
    detector.start({ threshold: 60_000, signal: controller.signal }).catch(() => {
      // Ignore permission or unsupported environment errors
    });

    return () => {
      detector.removeEventListener('change', handleChange);
      controller.abort();
    };
  }, [enabled, policy.lockOnSleep, idleStatus]);

  return { idleStatus, requestOsScreenLock };
}
