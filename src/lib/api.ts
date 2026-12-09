// In-memory auth token store (never written to localStorage or sessionStorage)
let activeBearerToken: string | null = null;

export function setAuthToken(token: string | null) {
  activeBearerToken = token;
}

export function getAuthToken(): string | null {
  return activeBearerToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (activeBearerToken) {
    headers.set('Authorization', `Bearer ${activeBearerToken}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errorMsg =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(errorMsg);
  }
  return data as T;
}

export function createLiveSocket(
  onMessage: (event: { type: string; payload?: unknown }) => void
): () => void {
  let ws: WebSocket | null = null;
  let closedManually = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closedManually) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as {
            type: string;
            payload?: unknown;
          };
          onMessage(parsed);
        } catch {
          // Ignore malformed frames
        }
      };
      ws.onclose = () => {
        if (!closedManually) {
          reconnectTimer = setTimeout(connect, 4000);
        }
      };
      ws.onerror = () => {
        ws?.close();
      };
    } catch {
      if (!closedManually) {
        reconnectTimer = setTimeout(connect, 4000);
      }
    }
  };

  connect();

  return () => {
    closedManually = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    ws?.close();
  };
}
