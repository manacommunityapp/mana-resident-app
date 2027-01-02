export interface StompFrame {
  command: string;
  headers: Record<string, string>;
  body: string;
}

const NULL_BYTE = '\0';

/** Serializes a single STOMP 1.1/1.2 frame terminated with a NUL byte. */
export function buildStompFrame(
  command: string,
  headers: Record<string, string> = {},
  body = '',
): string {
  const lines = [command];
  for (const [k, v] of Object.entries(headers)) {
    lines.push(`${k}:${v}`);
  }
  lines.push('', body + NULL_BYTE);
  return lines.join('\n');
}

/** Parses one or more NUL-delimited STOMP frames from a WebSocket text payload. */
export function parseStompFrames(raw: string): StompFrame[] {
  const frames: StompFrame[] = [];
  for (const chunk of raw.split(NULL_BYTE)) {
    const trimmed = chunk.replace(/^\r?\n+/, '');
    if (!trimmed) continue;
    const normalized = trimmed.replace(/\r\n/g, '\n');
    const sep = normalized.indexOf('\n\n');
    const head = sep === -1 ? normalized : normalized.slice(0, sep);
    const body = sep === -1 ? '' : normalized.slice(sep + 2);
    const [command, ...headerLines] = head.split('\n');
    if (!command) continue;
    const headers: Record<string, string> = {};
    for (const line of headerLines) {
      const colon = line.indexOf(':');
      if (colon > 0) {
        headers[line.slice(0, colon)] = line.slice(colon + 1);
      }
    }
    frames.push({ command: command.trim(), headers, body });
  }
  return frames;
}

export interface StompConnectionHandle {
  subscribe(destination: string, onMessage: (payload: unknown) => void): () => void;
  publish(destination: string, payload: unknown): boolean;
  close(): void;
}

function defaultWsUrl(): string {
  if (typeof window === 'undefined') return '';
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.host}/ws`;
}

/**
 * Lightweight native-WebSocket STOMP client for `/ws` (reuses HttpOnly session cookies
 * validated by core-service `WebSocketConfig` during handshake).
 */
export function connectCommStomp(options?: {
  url?: string;
  onStateChange?: (connected: boolean) => void;
}): StompConnectionHandle {
  const url = options?.url ?? defaultWsUrl();
  let ws: WebSocket | null = null;
  let connected = false;
  let closed = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;
  let nextSubId = 1;

  const subs = new Map<string, { destination: string; onMessage: (payload: unknown) => void; sent: boolean }>();

  const sendRaw = (frame: string): boolean => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(frame);
    return true;
  };

  const flushSubscriptions = () => {
    if (!connected) return;
    for (const [id, entry] of subs.entries()) {
      if (!entry.sent) {
        if (sendRaw(buildStompFrame('SUBSCRIBE', { id, destination: entry.destination }))) {
          entry.sent = true;
        }
      }
    }
  };

  const scheduleReconnect = () => {
    if (closed || reconnectTimer) return;
    const delay = Math.min(30_000, 1000 * Math.pow(2, Math.min(attempt, 5)));
    attempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      openSocket();
    }, delay);
  };

  const openSocket = () => {
    if (closed || !url || typeof WebSocket === 'undefined') return;
    try {
      ws = new WebSocket(url, ['v12.stomp', 'v11.stomp']);
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      sendRaw(buildStompFrame('CONNECT', {
        'accept-version': '1.2,1.1',
        host: typeof window !== 'undefined' ? window.location.host : 'localhost',
        'heart-beat': '15000,15000',
      }));
    };

    ws.onmessage = (event) => {
      if (typeof event.data !== 'string') return;
      for (const frame of parseStompFrames(event.data)) {
        if (frame.command === 'CONNECTED') {
          connected = true;
          attempt = 0;
          options?.onStateChange?.(true);
          flushSubscriptions();
        } else if (frame.command === 'MESSAGE') {
          const subId = frame.headers.subscription;
          const entry = subId ? subs.get(subId) : undefined;
          if (entry) {
            try {
              entry.onMessage(frame.body ? JSON.parse(frame.body) : null);
            } catch {
              entry.onMessage(frame.body);
            }
          }
        }
      }
    };

    ws.onclose = () => {
      connected = false;
      for (const entry of subs.values()) {
        entry.sent = false;
      }
      options?.onStateChange?.(false);
      scheduleReconnect();
    };

    ws.onerror = () => {
      ws?.close();
    };
  };

  openSocket();

  return {
    subscribe(destination, onMessage) {
      const id = `sub-${nextSubId++}`;
      subs.set(id, { destination, onMessage, sent: false });
      flushSubscriptions();
      return () => {
        const current = subs.get(id);
        subs.delete(id);
        if (current?.sent && connected) {
          sendRaw(buildStompFrame('UNSUBSCRIBE', { id }));
        }
      };
    },
    publish(destination, payload) {
      if (!connected) return false;
      return sendRaw(
        buildStompFrame(
          'SEND',
          { destination, 'content-type': 'application/json' },
          JSON.stringify(payload),
        ),
      );
    },
    close() {
      closed = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (connected) {
        sendRaw(buildStompFrame('DISCONNECT'));
      }
      connected = false;
      ws?.close();
    },
  };
}
