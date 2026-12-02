import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types.ts';
import { envResult } from './env.ts';

let cachedClient: SupabaseClient<Database> | null = null;

export function getSupabaseClient(): SupabaseClient<Database> {
  if (cachedClient) {
    return cachedClient;
  }

  if (!envResult.ok) {
    throw new Error(
      'Không thể khởi tạo Supabase client khi cấu hình môi trường chưa hợp lệ.',
    );
  }

  cachedClient = createClient<Database>(
    envResult.env.supabaseUrl,
    envResult.env.supabaseAnonKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    },
  );

  return cachedClient;
}
