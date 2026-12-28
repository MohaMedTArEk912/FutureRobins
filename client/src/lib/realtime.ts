import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, isValidSupabaseConfig, getSupabaseCredentials } from './supabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type BroadcastHandler = (payload: any) => void;
export type StatusHandler = (status: 'SUBSCRIBED' | 'CLOSED' | 'CHANNEL_ERROR' | 'TIMED_OUT') => void;

interface ManagedChannelEntry {
    topic: string;
    channel: RealtimeChannel;
    listeners: Map<string, Set<BroadcastHandler>>;
    statusListeners: Set<StatusHandler>;
    subscribed: boolean;
    refCount: number;
}

const activeChannels = new Map<string, ManagedChannelEntry>();

export function isRealtimeEnabled(): boolean {
    return Boolean(supabase && isValidSupabaseConfig());
}

function getOrCreateChannel(topic: string): ManagedChannelEntry | null {
    if (!supabase) return null;

    const existing = activeChannels.get(topic);
    if (existing) {
        existing.refCount += 1;
        return existing;
    }

    const listeners = new Map<string, Set<BroadcastHandler>>();
    const statusListeners = new Set<StatusHandler>();

    const channel = supabase.channel(topic, {
        config: {
            broadcast: { self: false, ack: false }
        }
    });

    const entry: ManagedChannelEntry = {
        topic,
        channel,
        listeners,
        statusListeners,
        subscribed: false,
        refCount: 1
    };

    // Single wildcard broadcast dispatcher per channel so dynamically added handlers always fire
    channel.on('broadcast', { event: '*' }, (message: { event?: string; payload?: unknown }) => {
        const eventName = message?.event;
        if (!eventName) return;
        const handlers = entry.listeners.get(eventName);
        if (!handlers || handlers.size === 0) return;
        handlers.forEach((fn) => {
            try {
                fn(message.payload);
            } catch (err) {
                if (import.meta.env.DEV) {
                    console.error(`[Realtime] Handler error for ${topic}/${eventName}:`, err);
                }
            }
        });
    });

    channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
            entry.subscribed = true;
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            entry.subscribed = false;
        }
        entry.statusListeners.forEach((cb) => {
            try {
                cb(status as 'SUBSCRIBED' | 'CLOSED' | 'CHANNEL_ERROR' | 'TIMED_OUT');
            } catch {
                // ignore listener errors
            }
        });
    });

    activeChannels.set(topic, entry);
    return entry;
}

function releaseChannel(topic: string) {
    const entry = activeChannels.get(topic);
    if (!entry) return;
    entry.refCount -= 1;
    if (entry.refCount <= 0) {
        activeChannels.delete(topic);
        if (supabase) {
            void supabase.removeChannel(entry.channel);
        }
    }
}

/**
 * Subscribe to broadcast events on a Supabase Realtime topic.
 * Multiple callers subscribing to the same topic share one underlying WebSocket channel.
 */
export function subscribeBroadcast(
    topic: string,
    handlers: Record<string, BroadcastHandler>,
    onStatus?: StatusHandler
): () => void {
    if (!topic || !isRealtimeEnabled()) {
        return () => {};
    }

    const entry = getOrCreateChannel(topic);
    if (!entry) return () => {};

    const registered: Array<[string, BroadcastHandler]> = [];
    for (const [event, fn] of Object.entries(handlers)) {
        let set = entry.listeners.get(event);
        if (!set) {
            set = new Set();
            entry.listeners.set(event, set);
        }
        set.add(fn);
        registered.push([event, fn]);
    }

    if (onStatus) {
        entry.statusListeners.add(onStatus);
        if (entry.subscribed) {
            onStatus('SUBSCRIBED');
        }
    }

    let cleanedUp = false;
    return () => {
        if (cleanedUp) return;
        cleanedUp = true;

        for (const [event, fn] of registered) {
            const set = entry.listeners.get(event);
            if (set) {
                set.delete(fn);
                if (set.size === 0) entry.listeners.delete(event);
            }
        }
        if (onStatus) {
            entry.statusListeners.delete(onStatus);
        }
        releaseChannel(topic);
    };
}

/**
 * Send a broadcast event to a Supabase Realtime topic.
 * Uses the active WebSocket channel if already subscribed; otherwise uses the
 * Supabase Realtime HTTP Broadcast API so cross-user events (e.g. DMs, game invites)
 * work without subscribing to another user's private channel.
 */
export async function sendBroadcast(
    topic: string,
    event: string,
    payload: Record<string, unknown>
): Promise<boolean> {
    if (!topic || !event || !isRealtimeEnabled()) return false;

    const existing = activeChannels.get(topic);
    if (existing && existing.subscribed) {
        try {
            const status = await existing.channel.send({
                type: 'broadcast',
                event,
                payload
            });
            return status === 'ok';
        } catch {
            // Fall through to HTTP broadcast
        }
    }

    const creds = getSupabaseCredentials();
    if (!creds) return false;

    try {
        const res = await fetch(`${creds.url}/realtime/v1/api/broadcast`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                apikey: creds.anonKey,
                Authorization: `Bearer ${creds.anonKey}`
            },
            body: JSON.stringify({
                messages: [{ topic, event, payload }]
            })
        });
        return res.ok;
    } catch {
        return false;
    }
}

/**
 * Subscribe to a dedicated Supabase Presence channel (e.g., global online users or a VS game room).
 */
export function subscribePresence(
    topic: string,
    presenceKey: string,
    meta: Record<string, unknown>,
    onSync: (onlineKeys: Set<string>, state: Record<string, Array<Record<string, unknown>>>) => void,
    onStatus?: StatusHandler
): () => void {
    if (!topic || !presenceKey || !supabase || !isRealtimeEnabled()) {
        return () => {};
    }

    const channel = supabase.channel(topic, {
        config: {
            presence: { key: presenceKey }
        }
    });

    const emitSync = () => {
        const rawState = channel.presenceState() as Record<string, Array<Record<string, unknown>>>;
        const keys = new Set<string>(Object.keys(rawState));
        onSync(keys, rawState);
    };

    channel.on('presence', { event: 'sync' }, emitSync);
    channel.on('presence', { event: 'join' }, emitSync);
    channel.on('presence', { event: 'leave' }, emitSync);

    channel.subscribe(async (status) => {
        if (onStatus) {
            onStatus(status as 'SUBSCRIBED' | 'CLOSED' | 'CHANNEL_ERROR' | 'TIMED_OUT');
        }
        if (status === 'SUBSCRIBED') {
            try {
                await channel.track({ ...meta, userId: presenceKey, onlineAt: Date.now() });
            } catch (err) {
                if (import.meta.env.DEV) {
                    console.warn(`[Realtime] Presence track error on ${topic}:`, err);
                }
            }
        }
    });

    let cleanedUp = false;
    return () => {
        if (cleanedUp) return;
        cleanedUp = true;
        if (supabase) {
            void supabase.removeChannel(channel);
        }
    };
}
