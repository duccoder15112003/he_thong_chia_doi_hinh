import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.ts';

const VALID_ANON_KEY = 'sb_publishable_valid_anon_key_1234567890';

function toBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function createFakeJwt(payload: Record<string, unknown>): string {
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = toBase64Url(JSON.stringify(payload));
  return `${header}.${body}.signature_placeholder`;
}

describe('validateEnv', () => {
  it('accepts valid local http URL and anon key', () => {
    const result = validateEnv({
      VITE_SUPABASE_URL: '  http://localhost:8000  ',
      VITE_SUPABASE_ANON_KEY: ` ${VALID_ANON_KEY} `,
    });

    expect(result).toEqual({
      ok: true,
      env: {
        supabaseUrl: 'http://localhost:8000',
        supabaseAnonKey: VALID_ANON_KEY,
      },
    });
  });

  it('accepts valid cloud https URL and anon key', () => {
    const result = validateEnv({
      VITE_SUPABASE_URL: 'https://demo-project.supabase.co',
      VITE_SUPABASE_ANON_KEY: VALID_ANON_KEY,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.env.supabaseUrl).toBe('https://demo-project.supabase.co');
      expect(result.env.supabaseAnonKey).toBe(VALID_ANON_KEY);
    }
  });

  it('fails with Vietnamese messages when both variables are missing', () => {
    const result = validateEnv({});

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toHaveLength(2);
      expect(result.issues.map((issue) => issue.field)).toEqual([
        'VITE_SUPABASE_URL',
        'VITE_SUPABASE_ANON_KEY',
      ]);
      expect(result.issues[0]?.message).toContain('VITE_SUPABASE_URL');
      expect(result.issues[1]?.message).toContain('VITE_SUPABASE_ANON_KEY');
    }
  });

  it('rejects empty string values', () => {
    const result = validateEnv({
      VITE_SUPABASE_URL: '   ',
      VITE_SUPABASE_ANON_KEY: '',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toHaveLength(2);
    }
  });

  it('rejects non-http(s) URLs such as ftp and javascript schemes', () => {
    const ftpResult = validateEnv({
      VITE_SUPABASE_URL: 'ftp://example.com',
      VITE_SUPABASE_ANON_KEY: VALID_ANON_KEY,
    });
    const jsResult = validateEnv({
      VITE_SUPABASE_URL: 'javascript:alert(1)',
      VITE_SUPABASE_ANON_KEY: VALID_ANON_KEY,
    });
    const malformedResult = validateEnv({
      VITE_SUPABASE_URL: 'not-a-url',
      VITE_SUPABASE_ANON_KEY: VALID_ANON_KEY,
    });

    for (const result of [ftpResult, jsResult, malformedResult]) {
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.issues).toHaveLength(1);
        expect(result.issues[0]?.field).toBe('VITE_SUPABASE_URL');
        expect(result.issues[0]?.message).toContain('http://');
      }
    }
  });

  it('rejects placeholder anon key from .env.example', () => {
    const result = validateEnv({
      VITE_SUPABASE_URL: 'http://localhost:8000',
      VITE_SUPABASE_ANON_KEY: 'your-supabase-anon-key',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]?.field).toBe('VITE_SUPABASE_ANON_KEY');
      expect(result.issues[0]?.message).toContain('giá trị mẫu');
    }
  });

  it('rejects too-short anon keys', () => {
    const result = validateEnv({
      VITE_SUPABASE_URL: 'http://localhost:8000',
      VITE_SUPABASE_ANON_KEY: 'short-key',
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toHaveLength(1);
      expect(result.issues[0]?.field).toBe('VITE_SUPABASE_ANON_KEY');
    }
  });

  it('rejects sb_secret_ keys regardless of casing for VITE_SUPABASE_ANON_KEY', () => {
    for (const secretKey of [
      'sb_secret_test_key_should_never_be_in_client',
      'SB_SECRET_UPPERCASE_KEY_1234567890',
      'Sb_Secret_Mixed_Case_Key_1234567890',
    ]) {
      const result = validateEnv({
        VITE_SUPABASE_URL: 'http://localhost:8000',
        VITE_SUPABASE_ANON_KEY: secretKey,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.issues).toHaveLength(1);
        expect(result.issues[0]).toEqual({
          field: 'VITE_SUPABASE_ANON_KEY',
          message:
            'Không được dùng service_role key hoặc secret key cho VITE_SUPABASE_ANON_KEY ở client.',
        });
      }
    }
  });

  it('rejects JWT tokens with role service_role regardless of casing', () => {
    for (const role of ['service_role', 'SERVICE_ROLE', 'Service_Role']) {
      const serviceRoleJwt = createFakeJwt({
        role,
        iss: 'supabase-demo',
        note: 'base64url+check/padding?',
      });
      const result = validateEnv({
        VITE_SUPABASE_URL: 'http://localhost:8000',
        VITE_SUPABASE_ANON_KEY: serviceRoleJwt,
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.issues).toHaveLength(1);
        expect(result.issues[0]).toEqual({
          field: 'VITE_SUPABASE_ANON_KEY',
          message:
            'Không được dùng service_role key hoặc secret key cho VITE_SUPABASE_ANON_KEY ở client.',
        });
      }
    }
  });

  it('accepts valid anon JWT tokens and does not throw on malformed dot strings', () => {
    const anonJwt = createFakeJwt({
      role: 'anon',
      iss: 'supabase-demo',
    });
    const anonResult = validateEnv({
      VITE_SUPABASE_URL: 'http://localhost:8000',
      VITE_SUPABASE_ANON_KEY: anonJwt,
    });
    expect(anonResult).toEqual({
      ok: true,
      env: {
        supabaseUrl: 'http://localhost:8000',
        supabaseAnonKey: anonJwt,
      },
    });

    const malformedJwtResult = validateEnv({
      VITE_SUPABASE_URL: 'http://localhost:8000',
      VITE_SUPABASE_ANON_KEY: 'abc.!!!invalid_base64!!!.1234567890',
    });
    expect(malformedJwtResult.ok).toBe(true);
  });
});
