/**
 * Stateless server-side Supabase Realtime Broadcast helper.
 * Uses Supabase Realtime's HTTP Broadcast API so Vercel Serverless Functions
 * can push authoritative updates (Classroom Arena, Clan Chat, Tournaments)
 * without holding persistent WebSocket connections.
 */

const BROADCAST_TIMEOUT_MS = 3000;

function getSupabaseBroadcastConfig() {
  const rawUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const apiKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    '';

  const url = rawUrl.trim().replace(/\/+$/, '');
  const key = apiKey.trim();

  if (!url || !key || !url.startsWith('http')) {
    return null;
  }

  return { url, key };
}

export function isServerRealtimeConfigured() {
  return Boolean(getSupabaseBroadcastConfig());
}

/**
 * Push one or more broadcast events to Supabase Realtime.
 * Non-blocking and fault-tolerant: failures are logged in dev and never throw.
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

    if (!response.ok && process.env.NODE_ENV !== 'production') {
      const text = await response.text().catch(() => '');
      console.warn(
        `⚠️ [RealtimeBroadcast] HTTP ${response.status} for ${topic}/${event}:`,
        text.slice(0, 200)
      );
    }

    return response.ok;
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn(
        `⚠️ [RealtimeBroadcast] Failed for ${topic}/${event}:`,
        error?.message || String(error)
      );
    }
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fire-and-forget convenience wrapper for Express route handlers.
 */
export function emitRealtimeBackground(topic, event, payload) {
  void broadcastRealtimeEvent(topic, event, payload);
}
