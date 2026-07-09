"use client";

import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

type EventHandler = (data: any) => void;
const listeners = new Map<string, Set<EventHandler>>();

export function connectSocket(): Socket {
  if (socket?.connected) return socket;

  const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  socket = io(backendUrl, {
    path: "/socket.io",
    transports: ["websocket", "polling"],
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

  // Re-register listeners on reconnect
  socket.io.on("reconnect", () => {
    console.log("[Socket] Reconnected");
    listeners.forEach((handlers, event) => {
      handlers.forEach((h) => socket?.on(event, h));
    });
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
