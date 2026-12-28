import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback, type ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { isRealtimeEnabled, subscribePresence } from '../lib/realtime';

const EMPTY_ONLINE_USERS = new Set<string>();

export type RealtimeMode = 'supabase' | 'socket' | 'none';

interface SocketContextType {
    socket: Socket | null;
    connected: boolean;
    realtimeMode: RealtimeMode;
    realtimeConnected: boolean;
    onlineUsers: Set<string>;
    isUserOnline: (userId: string) => boolean;
    checkUserOnline: (userId: string) => Promise<boolean>;
}

const globalSocketStore = globalThis as { __quizSocketContext?: React.Context<SocketContextType | undefined> };
const SocketContext = import.meta.env.DEV
    ? (globalSocketStore.__quizSocketContext ??= createContext<SocketContextType | undefined>(undefined))
    : createContext<SocketContextType | undefined>(undefined);

// eslint-disable-next-line react-refresh/only-export-components
export const useSocket = () => {
    const context = useContext(SocketContext);
    if (!context) {
        return {
            socket: null,
            connected: false,
            realtimeMode: 'none' as RealtimeMode,
            realtimeConnected: false,
            onlineUsers: new Set<string>(),
            isUserOnline: () => false,
            checkUserOnline: async () => false
        };
    }
    return context;
};

const resolveSocketConfig = () => {
    // When Supabase Realtime is configured, use it instead of Socket.IO
    if (isRealtimeEnabled()) {
        return { mode: 'supabase' as const, enabled: false };
    }

    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
    const isServerlessDomain = hostname.includes('vercel.app') || hostname.includes('netlify.app');

    const envUrl = import.meta.env.VITE_SOCKET_URL as string | undefined;
    const envPath = import.meta.env.VITE_SOCKET_PATH as string | undefined;
    const envEnabled = import.meta.env.VITE_ENABLE_SOCKET as string | undefined;

    if (envEnabled === 'false') {
        return { mode: 'none' as const, enabled: false };
    }

    if (isServerlessDomain && !envUrl && envEnabled !== 'true') {
        return { mode: 'none' as const, enabled: false };
    }

    const url = envUrl ?? (isLocal ? 'http://localhost:5000' : window.location.origin);
    const path = envPath ?? '/socket.io/';
    const transports = ['websocket', 'polling'];

    return { mode: 'socket' as const, enabled: true, url, path, transports };
};

export const SocketProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const { currentUser } = useAuth();
    const socketRef = useRef<Socket | null>(null);
    const [socket, setSocket] = useState<Socket | null>(null);
    const [connected, setConnected] = useState(false);
    const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());

    const socketConfig = useMemo(() => resolveSocketConfig(), []);
    const realtimeMode: RealtimeMode = socketConfig.mode;

    const userId = currentUser?.userId ?? null;
    const userRole = currentUser?.role ?? 'user';
    const userRoleRef = useRef<string>(userRole);
    const onlineUsersRef = useRef<Set<string>>(onlineUsers);

    useEffect(() => {
        onlineUsersRef.current = onlineUsers;
    }, [onlineUsers]);

    useEffect(() => {
        userRoleRef.current = userRole;
        if (socketRef.current?.connected && userId) {
            socketRef.current.emit('join_user', { userId, role: userRole });
        }
    }, [userId, userRole]);

    const isUserOnline = useCallback((targetUserId: string): boolean => {
        return Boolean(realtimeMode !== 'none' && userId && onlineUsers.has(targetUserId));
    }, [realtimeMode, userId, onlineUsers]);

    const checkUserOnline = useCallback((targetUserId: string): Promise<boolean> => {
        if (realtimeMode === 'supabase') {
            return Promise.resolve(onlineUsersRef.current.has(targetUserId));
        }
        return new Promise((resolve) => {
            const currentSock = socketRef.current;
            if (!currentSock || !currentSock.connected) {
                resolve(false);
                return;
            }
            currentSock.emit('check_user_online', targetUserId, (response: { userId: string; isOnline: boolean }) => {
                if (response.isOnline) {
                    setOnlineUsers(prev => new Set(prev).add(response.userId));
                }
                resolve(response.isOnline);
            });
        });
    }, [realtimeMode]);

    // Mode 1: Supabase Realtime Global Presence
    useEffect(() => {
        if (realtimeMode !== 'supabase' || !userId) {
            return;
        }

        const unsubscribe = subscribePresence(
            'presence:global',
            userId,
            { role: userRoleRef.current },
            (onlineKeys) => {
                setOnlineUsers(onlineKeys);
            },
            (status) => {
                setConnected(status === 'SUBSCRIBED');
            }
        );

        return () => {
            unsubscribe();
            setConnected(false);
            setOnlineUsers(new Set());
        };
    }, [realtimeMode, userId]);

    // Mode 2: Local Socket.IO Fallback (when Supabase env vars are not configured)
    useEffect(() => {
        if (socketConfig.mode !== 'socket' || !socketConfig.enabled || !userId) {
            socketRef.current?.disconnect();
            socketRef.current = null;
            return;
        }

        const { url: socketUrl, path: socketPath, transports } = socketConfig;
        let cancelled = false;

        try {
            const newSocket = io(socketUrl, {
                transports,
                autoConnect: true,
                reconnection: true,
                reconnectionAttempts: 5,
                reconnectionDelay: 1000,
                reconnectionDelayMax: 5000,
                timeout: 10000,
                path: socketPath
            });
            socketRef.current = newSocket;
            void Promise.resolve().then(() => {
                if (!cancelled) {
                    setSocket(newSocket);
                    setConnected(newSocket.connected);
                }
            });

            newSocket.on('connect', () => {
                if (cancelled) return;
                if (import.meta.env.DEV) console.log('✅ WebSocket connected successfully');
                setSocket(newSocket);
                setConnected(true);
                newSocket.emit('join_user', { userId, role: userRoleRef.current });
            });

            newSocket.on('disconnect', (reason) => {
                if (cancelled) return;
                if (import.meta.env.DEV) console.log('❌ WebSocket disconnected:', reason);
                setConnected(false);
            });

            newSocket.on('connect_error', (error) => {
                if (cancelled) return;
                if (import.meta.env.DEV) console.log('⚠️ Socket connection error:', error.message);
                setConnected(false);
            });

            newSocket.on('user_online', ({ userId: onlineUserId }: { userId: string }) => {
                if (cancelled) return;
                setOnlineUsers(prev => {
                    const updated = new Set(prev);
                    updated.add(onlineUserId);
                    return updated;
                });
            });

            newSocket.on('user_offline', ({ userId: offlineUserId }: { userId: string }) => {
                if (cancelled) return;
                setOnlineUsers(prev => {
                    const updated = new Set(prev);
                    updated.delete(offlineUserId);
                    return updated;
                });
            });

            return () => {
                cancelled = true;
                newSocket.disconnect();
                socketRef.current = null;
            };
        } catch (error) {
            if (import.meta.env.DEV) console.error('Socket initialization failed:', error);
            return;
        }
    }, [userId, socketConfig]);

    const isRealtimeActive = Boolean(realtimeMode !== 'none' && userId);
    const activeSocket = socketConfig.mode === 'socket' && userId ? socket : null;
    const activeConnected = isRealtimeActive ? connected : false;
    const activeOnlineUsers = isRealtimeActive ? onlineUsers : EMPTY_ONLINE_USERS;

    const contextValue = useMemo(() => ({
        socket: activeSocket,
        connected: activeConnected,
        realtimeMode,
        realtimeConnected: activeConnected,
        onlineUsers: activeOnlineUsers,
        isUserOnline,
        checkUserOnline
    }), [activeSocket, activeConnected, realtimeMode, activeOnlineUsers, isUserOnline, checkUserOnline]);

    return (
        <SocketContext.Provider value={contextValue}>
            {children}
        </SocketContext.Provider>
    );
};
