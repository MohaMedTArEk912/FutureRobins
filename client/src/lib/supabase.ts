import { createClient, SupabaseClient } from '@supabase/supabase-js';

// These should be in your .env file (and Vercel Environment Variables)
const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isValidSupabaseConfig = () => {
    return supabaseUrl !== '' && supabaseAnonKey !== '' && supabaseUrl.startsWith('http');
};

export const getSupabaseCredentials = () => {
    if (!isValidSupabaseConfig()) return null;
    return { url: supabaseUrl, anonKey: supabaseAnonKey };
};

// Only create Supabase client if valid credentials are provided.
// Otherwise, export null (app falls back cleanly to local Socket.IO or REST polling).
let supabaseClient: SupabaseClient | null = null;

if (isValidSupabaseConfig()) {
    supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
        realtime: {
            params: {
                eventsPerSecond: 20
            }
        }
    });
}

export const supabase = supabaseClient;
