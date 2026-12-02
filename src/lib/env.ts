import { z } from 'zod';

const MIN_ANON_KEY_LENGTH = 20;

const PLACEHOLDER_ANON_KEYS = new Set([
  'your-supabase-anon-key',
  'your-anon-key',
  'changeme',
]);

export type EnvField = 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY';

export interface EnvIssue {
  readonly field: EnvField;
  readonly message: string;
}

export interface AppEnv {
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
}

export type EnvValidationResult =
  | { readonly ok: true; readonly env: AppEnv }
  | { readonly ok: false; readonly issues: readonly EnvIssue[] };

function isHttpOrHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isNotPlaceholderAnonKey(rawKey: string): boolean {
  return !PLACEHOLDER_ANON_KEYS.has(rawKey.toLowerCase());
}

function decodeJwtPayloadRole(rawKey: string): string | null {
  const parts = rawKey.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const payloadSegment = parts[1];
  if (!payloadSegment) {
    return null;
  }

  try {
    const base64 = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (base64.length % 4)) % 4;
    const paddedBase64 = base64 + '='.repeat(padLength);
    const binary = atob(paddedBase64);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const decodedJson = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(decodedJson);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'role' in parsed &&
      typeof parsed.role === 'string'
    ) {
      return parsed.role;
    }
    return null;
  } catch {
    return null;
  }
}

function isClientSafeKey(rawKey: string): boolean {
  if (rawKey.toLowerCase().startsWith('sb_secret_')) {
    return false;
  }

  return decodeJwtPayloadRole(rawKey)?.toLowerCase() !== 'service_role';
}

const envSchema = z.object({
  VITE_SUPABASE_URL: z
    .string({ error: 'Thiếu biến môi trường VITE_SUPABASE_URL.' })
    .trim()
    .min(1, 'Thiếu biến môi trường VITE_SUPABASE_URL.')
    .refine(
      isHttpOrHttpsUrl,
      'VITE_SUPABASE_URL phải là URL http:// hoặc https:// hợp lệ.',
    ),
  VITE_SUPABASE_ANON_KEY: z
    .string({ error: 'Thiếu biến môi trường VITE_SUPABASE_ANON_KEY.' })
    .trim()
    .min(1, 'Thiếu biến môi trường VITE_SUPABASE_ANON_KEY.')
    .refine(
      isNotPlaceholderAnonKey,
      'VITE_SUPABASE_ANON_KEY đang dùng giá trị mẫu. Hãy thay bằng anon key thật từ Supabase.',
    )
    .refine(
      isClientSafeKey,
      'Không được dùng service_role key hoặc secret key cho VITE_SUPABASE_ANON_KEY ở client.',
    )
    .refine(
      (value) => value.length >= MIN_ANON_KEY_LENGTH,
      'VITE_SUPABASE_ANON_KEY quá ngắn hoặc không đúng định dạng.',
    ),
});

function toEnvField(pathKey: PropertyKey | undefined): EnvField {
  return pathKey === 'VITE_SUPABASE_URL'
    ? 'VITE_SUPABASE_URL'
    : 'VITE_SUPABASE_ANON_KEY';
}

export function validateEnv(raw: Record<string, unknown>): EnvValidationResult {
  const parsed = envSchema.safeParse(raw);
  if (parsed.success) {
    return {
      ok: true,
      env: {
        supabaseUrl: parsed.data.VITE_SUPABASE_URL,
        supabaseAnonKey: parsed.data.VITE_SUPABASE_ANON_KEY,
      },
    };
  }

  const seenFields = new Set<EnvField>();
  const issues: EnvIssue[] = [];

  for (const issue of parsed.error.issues) {
    const field = toEnvField(issue.path[0]);
    if (!seenFields.has(field)) {
      seenFields.add(field);
      issues.push({ field, message: issue.message });
    }
  }

  return { ok: false, issues };
}

export const envResult: EnvValidationResult = validateEnv(import.meta.env);
