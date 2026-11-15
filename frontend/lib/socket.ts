"use client";

import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

type EventHandler = (data: any) => void;
const listeners = new Map<string, Set<EventHandler>>();

// Socket.IO talks to the backend THROUGH the same-origin /api proxy, exactly
// like every other request.
//
// The reason is authentication, not transport. The backend authenticates a
// socket from the HttpOnly `access_token` cookie, and that cookie is issued
// WITHOUT a Domain attribute — the browser therefore scopes it to the exact
// host that received it (the Worker). A direct connection from the Worker
// origin to https://spicikles.onrender.com is a DIFFERENT origin, so the
// cookie is never sent, the backend finds no token and refuses the
// connection with `44 {"message":"Authentication required"}`. `withCredentials`
// does not carry a cookie across origins; it only sends the cookies that
// already belong to the target origin.
//
// Through the proxy the request is same-origin, the cookie is sent, and the
// connection is authenticated.
//
// The WebSocket upgrade itself does not survive the proxy — the upgrade
// headers are not relayed, so the backend answers the upgrade request with
// 400. That is fine: listing "polling" FIRST makes socket.io establish the
// session over long-polling (which works and is authenticated) and only then
// attempt an upgrade. A failed upgrade leaves the working polling connection
// in place, so real-time events still arrive.
export function connectSocket(): Socket | null {
  if (socket?.connected) return socket;

  socket = io("/", {
    path: "/api/socket.io",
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
