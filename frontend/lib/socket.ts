"use client";

import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

type EventHandler = (data: any) => void;
const listeners = new Map<string, Set<EventHandler>>();

export function connectSocket(): Socket | null {
  if (socket?.connected) return socket;

  // Auth travels via the HttpOnly access_token cookie issued by FastAPI.
  // The handshake runs through the same-origin /api proxy (next.config.mjs
  // rewrite -> backend /socket.io), so the browser attaches the cookie and
  // the backend socket auth reads it server side. document.cookie cannot
  // read HttpOnly cookies, so a client-side token lookup is impossible by
  // design — do not reintroduce one.
  socket = io("/", {
    path: "/api/socket.io",
    // socket.io always starts on long-polling and then attempts a websocket
    // upgrade; if the upgrade cannot pass through a proxy it stays on
    // polling transparently.
    transports: ["polling", "websocket"],
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30000,
    randomizationFactor: 0.1,
  });

  socket.on("connect", () => {
    console.log("[Socket] Connected");
  });

  socket.on("disconnect", (reason) => {
    console.log("[Socket] Disconnected:", reason);
  });

  socket.on("connect_error", (err) => {
    console.error("[Socket] Connection error:", err.message);
  });

  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
    listeners.clear();
  }
}

export function onSocketEvent(event: string, handler: EventHandler): () => void {
  if (!listeners.has(event)) {
    listeners.set(event, new Set());
  }
  listeners.get(event)!.add(handler);
  socket?.on(event, handler);

  return () => {
    listeners.get(event)?.delete(handler);
    socket?.off(event, handler);
  };
}

export function emitTypingStart(expressionId: string): void {
  socket?.emit("typing_start", { expression_id: expressionId });
}

export function emitTypingStop(expressionId: string): void {
  socket?.emit("typing_stop", { expression_id: expressionId });
}

export function emitMarkRead(expressionId: string): void {
  socket?.emit("mark_read", { expression_id: expressionId });
}
