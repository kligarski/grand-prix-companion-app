import { useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";

import type { ClientMessage, DriverNumber, Patch, PositionFrame, ServerMessage, SessionState } from "./protocol";
import { applyPatch, websocketUrl } from "./server";

export type LiveStatus = "idle" | "connecting" | "open" | "closed" | "error";

export type LiveSession = {
  /** Where this viewer is in the timeline. */
  t: number;
  liveT: number;
  delayMs: number;
  /**
   * Counts the snapshots received; changes when the server sends a whole new state (connect, delay change,
   * replay jump or loop), so differences across it aren't live changes.
   */
  snapshot: number;
  state: SessionState;
  /** Latest car positions received. */
  positions: PositionFrame | null;
  previousBestSectorsMs: PreviousBestSectors;
};

export type PreviousBestSectors = Record<DriverNumber, (number | null)[]>;

function trackPreviousBests(
  previous: PreviousBestSectors,
  before: SessionState,
  after: SessionState,
  patch: Patch,
): PreviousBestSectors {
  let result = previous;
  for (const number of Object.keys(patch.drivers ?? {})) {
    const old = before.drivers[number]?.bestSectorsMs;
    const current = after.drivers[number]?.bestSectorsMs;
    if (!old || !current || old === current) continue;
    const kept = result[number] ?? [];
    result = {
      ...result,
      [number]: current.map((ms, index) => (ms !== old[index] ? (old[index] ?? null) : (kept[index] ?? null))),
    };
  }
  return result;
}

function reduce(live: LiveSession | null, message: ServerMessage): LiveSession | null {
  switch (message.type) {
    case "snapshot":
      return {
        t: message.t,
        liveT: message.liveT,
        delayMs: message.delayMs,
        snapshot: (live?.snapshot ?? 0) + 1,
        state: message.state,
        positions: null,
        previousBestSectorsMs: {},
      };
    case "update": {
      if (!live) return live;
      const state = message.patch ? applyPatch(live.state, message.patch) : live.state;
      return {
        ...live,
        t: message.t,
        liveT: message.liveT,
        state,
        positions: message.positions?.at(-1) ?? live.positions,
        previousBestSectorsMs: message.patch
          ? trackPreviousBests(live.previousBestSectorsMs, live.state, state, message.patch)
          : live.previousBestSectorsMs,
      };
    }
    case "error":
      return live;
  }
}

type Setter<T> = Dispatch<SetStateAction<T>>;

/** Opens a socket in place of the current one. State only changes in the socket's callbacks. */
function openSocket(
  socket: RefObject<WebSocket | null>,
  url: string,
  setStatus: Setter<LiveStatus>,
  setLive: Setter<LiveSession | null>,
  setLastMessage: Setter<ServerMessage | null>,
) {
  socket.current?.close();
  const ws = new WebSocket(url);
  socket.current = ws;
  // Ignore events from a socket that has since been replaced.
  ws.onopen = () => socket.current === ws && setStatus("open");
  ws.onerror = () => socket.current === ws && setStatus("error");
  ws.onclose = () => socket.current === ws && setStatus((current) => (current === "error" ? current : "closed"));
  ws.onmessage = (event) => {
    if (socket.current !== ws) return;
    const message = JSON.parse(String(event.data)) as ServerMessage;
    setLastMessage(message);
    setLive((current) => reduce(current, message));
  };
}

/** Connects to `WS /sessions/:id/live` and keeps the session state up to date. */
export function useLiveSession(sessionId: string, { autoConnect = false } = {}) {
  const socket = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<LiveStatus>(autoConnect ? "connecting" : "idle");
  const [live, setLive] = useState<LiveSession | null>(null);
  const [lastMessage, setLastMessage] = useState<ServerMessage | null>(null);

  const connect = (delayMs = 0) => {
    setStatus("connecting");
    setLive(null);
    openSocket(
      socket,
      websocketUrl(`/sessions/${sessionId}/live?delay=${delayMs}`),
      setStatus,
      setLive,
      setLastMessage,
    );
  };

  const disconnect = () => {
    socket.current?.close();
    socket.current = null;
    setStatus("closed");
  };

  /** Sends a message if the socket is open. Returns whether it was sent. */
  const send = (message: ClientMessage) => {
    const ws = socket.current;
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(message));
    return true;
  };

  useEffect(() => {
    if (autoConnect) {
      openSocket(socket, websocketUrl(`/sessions/${sessionId}/live?delay=0`), setStatus, setLive, setLastMessage);
    }
    return () => socket.current?.close();
  }, [autoConnect, sessionId]);

  return { status, live, lastMessage, connect, disconnect, send };
}
