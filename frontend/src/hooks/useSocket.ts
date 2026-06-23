import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

interface RobloxAccount {
  id: string;
  username: string;
  displayName: string;
  level: number;
  beli: number;
  fragments: number;
  race: string;
  sea: number;
  fruit: string;
  mastery: number;
  swords: string[];
  fightingStyles: string[];
  guns: string[];
  accessories: string[];
  materials: Array<{ name: string; amount: number }>;
  onlineTime: string;
  startTime: string;
  lastUpdate: string;
  screenshotUrl: string;
  isOnline: boolean;
  history: Array<{
    timestamp: string;
    level: number;
    beli: number;
    fragments: number;
  }>;
}

interface LogEntry {
  _id?: string;
  username: string;
  type: 'level' | 'item' | 'status' | 'error' | 'general';
  message: string;
  timestamp: string;
}

interface UseSocketOptions {
  onAccountUpdate?: (account: RobloxAccount) => void;
  onAccountNew?: (account: RobloxAccount) => void;
  onAccountDelete?: (data: { username: string }) => void;
  onLogNew?: (log: LogEntry) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
}

export function useSocket(options: UseSocketOptions = {}) {
  const socketRef = useRef<Socket | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const connect = useCallback(() => {
    if (socketRef.current?.connected) return;

    const socketUrl = import.meta.env.DEV ? 'http://127.0.0.1:5000' : window.location.origin;
    const socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 10,
    });

    socket.on('connect', () => {
      console.log('[Socket.IO] Connected:', socket.id);
      optionsRef.current.onConnect?.();
    });

    socket.on('disconnect', (reason) => {
      console.log('[Socket.IO] Disconnected:', reason);
      optionsRef.current.onDisconnect?.();
    });

    socket.on('account:update', (data: RobloxAccount) => {
      optionsRef.current.onAccountUpdate?.(data);
    });

    socket.on('account:new', (data: RobloxAccount) => {
      optionsRef.current.onAccountNew?.(data);
    });

    socket.on('account:delete', (data: { username: string }) => {
      optionsRef.current.onAccountDelete?.(data);
    });

    socket.on('log:new', (data: LogEntry) => {
      optionsRef.current.onLogNew?.(data);
    });

    socketRef.current = socket;
  }, []);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
  }, []);

  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    socket: socketRef.current,
    isConnected: socketRef.current?.connected ?? false,
    connect,
    disconnect,
  };
}

export type { RobloxAccount, LogEntry };
