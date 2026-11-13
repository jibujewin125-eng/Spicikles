"use client";

import { io, Socket } from "socket.io-client";

import { PRODUCTION_BACKEND_URL } from "@/lib/backend-origin";

let socket: Socket | null = null;

type EventHandler = (data: any) => void;
const listeners = new Map<string, Set<EventHandler>>();

// Connect Socket.IO directly to the FastAPI backend, bypassing the
// Cloudflare Worker proxy. The Worker cannot reliably handle Socket.IO's
// WebSocket upgrade requests (returns HTTP 400 instead of 101), and its
// HTTP proxy breaks polling session continuity (sid mismatches → 400).
// Connecting directly lets the browser speak Socket.IO to the backend
// origin; withCredentials + CORS (already configured on the backend) carry
// the HttpOnly access_token cookie across origins.
//
// The URL comes from NEXT_PUBLIC_API_URL, which vinext/rolldown inlines at
// build time: production builds bake in .env.production.local
// (https://spicikles.onrender.com), dev builds bake in .env.local (the
// local backend). The fallback for a build with no env file at all lives in
// lib/backend-origin.js — the same constant next.config.mjs and the
// build-time guard read — and must point at the real backend, never at a
// loopback address, or a deployed bundle would silently dial the build
// machine and the Cloudflare edge would refuse every such request
// (Error 1003).
const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || PRODUCTION_BACKEND_URL;

export function connectSocket(): Socket | null {
  if (socket?.connected) return socket;

  socket = io(BACKEND_URL, {
    path: "/socket.io",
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
