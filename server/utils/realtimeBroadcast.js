import { runInBackground } from './vercelUtils.js';

/**
 * Stateless server-side Supabase Realtime Broadcast helper.
 * Uses Supabase Realtime's HTTP Broadcast API so Vercel Serverless Functions
 * can push authoritative updates (Classroom Arena, Clan Chat, Tournaments,
 * Notifications, Track Requests, and User Events) without holding persistent
 * WebSocket connections.
 */

const BROADCAST_TIMEOUT_MS = 5000;

function getSupabaseBroadcastConfig() {
  // Always prefer the same Supabase project bundled into the Vite client so
  // server broadcasts and browser WebSocket subscribers never split across projects.
  const candidates = [
    {
      url: process.env.VITE_SUPABASE_URL,
      key:
        process.env.SUPASUPA_SUPABASE_SERVICE_ROLE_KEY ||
        process.env.VITE_SUPABASE_ANON_KEY ||
        process.env.SUPASUPA_SUPABASE_ANON_KEY ||
        process.env.NEXT_PUBLIC_SUPASUPA_SUPABASE_ANON_KEY
    },
    {
      url: process.env.SUPASUPA_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPASUPA_SUPABASE_URL,
      key:
        process.env.SUPASUPA_SUPABASE_SERVICE_ROLE_KEY ||
        process.env.SUPASUPA_SUPABASE_SECRET_KEY ||
        process.env.SUPASUPA_SUPABASE_ANON_KEY ||
        process.env.NEXT_PUBLIC_SUPASUPA_SUPABASE_ANON_KEY
    },
    {
      url: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL,
      key:
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.SUPABASE_SECRET_KEY ||
        process.env.SUPABASE_ANON_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    }
  ];

  for (const candidate of candidates) {
    const url = (candidate.url || '').trim().replace(/\/+$/, '');
    const key = (candidate.key || '').trim();
    if (url && key && url.startsWith('http')) {
      return { url, key };
    }
  }

  return null;
}

export function isServerRealtimeConfigured() {
  return Boolean(getSupabaseBroadcastConfig());
}

/**
 * Push one or more broadcast events to Supabase Realtime.
 * Non-blocking and fault-tolerant: failures are logged and never throw.
 *
 * @param {string} topic - Channel topic (e.g. "classroom:123456", "clan:abc")
 * @param {string} event - Event name (e.g. "classroom_room_update")
 * @param {Record<string, unknown>} payload - JSON-serializable payload
 * @returns {Promise<boolean>}
 */
export async function broadcastRealtimeEvent(topic, event, payload) {
  const config = getSupabaseBroadcastConfig();
  if (!config || !topic || !event) return false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), BROADCAST_TIMEOUT_MS);

  try {
    const response = await fetch(`${config.url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: config.key,
        Authorization: `Bearer ${config.key}`
      },
      body: JSON.stringify({
        messages: [
          {
            topic,
            event,
            payload: payload ?? {}
          }
        ]
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      console.warn(
        `⚠️ [RealtimeBroadcast] HTTP ${response.status} for ${topic}/${event}:`,
        text.slice(0, 200)
      );
    }

    return response.ok;
  } catch (error) {
    console.warn(
      `⚠️ [RealtimeBroadcast] Failed for ${topic}/${event}:`,
      error?.message || String(error)
    );
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fire-and-forget convenience wrapper for Express route handlers.
 * Registered with Vercel `waitUntil` via `runInBackground` so serverless
 * functions never freeze before the HTTP broadcast completes.
 */
export function emitRealtimeBackground(topic, event, payload) {
  runInBackground(
    broadcastRealtimeEvent(topic, event, payload),
    `realtime:${topic}/${event}`
  );
}
