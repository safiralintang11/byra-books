import { createClient } from '@supabase/supabase-js';
import { createMockClient } from './mockSupabase';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Mode demo lokal: tanpa Supabase, data dummy di localStorage (lihat lib/mockSupabase.js).
export const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === '1';

export const isSupabaseConfigured = isDemoMode || Boolean(url && key);

if (!isDemoMode && !isSupabaseConfigured && typeof window !== 'undefined') {
  console.warn(
    '[Byra Books] NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY belum diisi. ' +
      'Buat file .env.local di folder utama project lalu restart server.'
  );
}

export const supabase = isDemoMode
  ? createMockClient()
  : createClient(url || 'https://placeholder.supabase.co', key || 'placeholder-key');
