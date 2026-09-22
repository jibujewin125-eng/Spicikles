"use client";

import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

type EventHandler = (data: any) => void;
const listeners = new Map<string, Set<EventHandler>>();

function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? match[2] : undefined;
}

export function connectSocket(): Socket | null {
  if (socket?.connected) return socket;

  const token = getCookie("access_token");
  if (!token) return null;

  const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  socket = io(backendUrl, {
    path: "/socket.io",
    transports: ["websocket", "polling"],
    withCredentials: true,
    auth: { token },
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
