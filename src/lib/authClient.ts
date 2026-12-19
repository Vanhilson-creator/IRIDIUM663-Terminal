// Holds the terminal session Bearer token for the current browser tab only (sessionStorage + memory).
// Survives page refreshes mid-session, clears automatically on manual lock, screen sleep, or tab close.
const SESSION_KEY = 'iridium663_session_token';

function readStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(SESSION_KEY);
    return val && val.length > 0 ? val : null;
  } catch {
    return null;
  }
}

let memoryToken: string | null = readStoredToken();
let onUnauthorizedCb: (() => void) | null = null;

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setAuthToken(token: string | null) {
  memoryToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Fallback to in-memory token if sessionStorage is unavailable
  }
}

export function setUnauthorizedHandler(cb: (() => void) | null) {
  onUnauthorizedCb = cb;
}

// Safe fetch helper that attaches the Bearer session token without mutating window.fetch
// (some strict browser/iframe environments define window.fetch as a getter-only property).
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));

  if (
    memoryToken &&
    !urlStr.includes('/api/auth/login') &&
    !urlStr.includes('/api/auth/setup') &&
    !headers.has('Authorization')
  ) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const resp = await fetch(input, { ...init, headers });
  if (resp.status === 401 && !urlStr.includes('/api/auth/')) {
    setAuthToken(null);
    onUnauthorizedCb?.();
  }
  return resp;
}
