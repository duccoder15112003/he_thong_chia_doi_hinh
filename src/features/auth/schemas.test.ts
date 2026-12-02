import { describe, expect, it } from 'vitest';
import {
  extractNickname,
  NICKNAME_MAX,
  NICKNAME_MIN,
  PASSWORD_MIN,
  signInSchema,
  signUpSchema,
} from './schemas.ts';

describe('signInSchema', () => {
  it('accepts valid credentials and trims email without trimming password', () => {
    const parsed = signInSchema.safeParse({
      email: '  player@example.com  ',
      password: '  secret123  ',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('player@example.com');
      expect(parsed.data.password).toBe('  secret123  ');
    }
  });

  it('rejects empty email and invalid email format with Vietnamese messages', () => {
    const emptyEmail = signInSchema.safeParse({
      email: '   ',
      password: 'password123',
    });
    const invalidEmail = signInSchema.safeParse({
      email: 'not-an-email',
      password: 'password123',
    });

    expect(emptyEmail.success).toBe(false);
    if (!emptyEmail.success) {
      expect(emptyEmail.error.issues[0]?.message).toBe('Vui lòng nhập email.');
    }

    expect(invalidEmail.success).toBe(false);
    if (!invalidEmail.success) {
      expect(invalidEmail.error.issues[0]?.message).toBe(
        'Email không đúng định dạng.',
      );
    }
  });

  it('rejects password shorter than minimum length', () => {
    const result = signInSchema.safeParse({
      email: 'player@example.com',
      password: '1'.repeat(PASSWORD_MIN - 1),
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toContain(`${PASSWORD_MIN}`);
    }
  });
});

describe('signUpSchema', () => {
  it('accepts valid sign-up input and trims nickname and email', () => {
    const result = signUpSchema.safeParse({
      nickname: '  Minh Gà  ',
      email: '  minh@example.com  ',
      password: 'password123',
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.nickname).toBe('Minh Gà');
      expect(result.data.email).toBe('minh@example.com');
    }
  });

  it('rejects nickname shorter than minimum or longer than maximum', () => {
    const tooShort = signUpSchema.safeParse({
      nickname: ' A ',
      email: 'minh@example.com',
      password: 'password123',
    });
    const tooLong = signUpSchema.safeParse({
      nickname: 'A'.repeat(NICKNAME_MAX + 1),
      email: 'minh@example.com',
      password: 'password123',
    });

    expect(tooShort.success).toBe(false);
    if (!tooShort.success) {
      expect(tooShort.error.issues[0]?.message).toContain(`${NICKNAME_MIN}`);
    }

    expect(tooLong.success).toBe(false);
    if (!tooLong.success) {
      expect(tooLong.error.issues[0]?.message).toContain(`${NICKNAME_MAX}`);
    }
  });

  it('handles astral emojis by code points and rejects lone surrogates', () => {
    const exactEmojiMax = `${'a'.repeat(NICKNAME_MAX - 1)}😀`;
    const valid = signUpSchema.safeParse({
      nickname: exactEmojiMax,
      email: 'minh@example.com',
      password: 'password123',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.nickname).toBe(exactEmojiMax);
    }

    const overEmojiMax = signUpSchema.safeParse({
      nickname: '😀'.repeat(NICKNAME_MAX + 1),
      email: 'minh@example.com',
      password: 'password123',
    });
    expect(overEmojiMax.success).toBe(false);

    const loneOnly = signUpSchema.safeParse({
      nickname: '\uD83D',
      email: 'minh@example.com',
      password: 'password123',
    });
    expect(loneOnly.success).toBe(false);

    const shortAfterStrip = signUpSchema.safeParse({
      nickname: 'a\uD83D',
      email: 'minh@example.com',
      password: 'password123',
    });
    expect(shortAfterStrip.success).toBe(false);
  });
});

describe('extractNickname', () => {
  it('returns trimmed nickname from user_metadata when present', () => {
    expect(
      extractNickname({
        email: 'minh@example.com',
        user_metadata: { nickname: '  TeamLead  ' },
      }),
    ).toBe('TeamLead');
  });

  it('falls back to email local part when nickname metadata is missing or blank', () => {
    expect(
      extractNickname({
        email: 'gamer.pro@example.com',
        user_metadata: { nickname: '   ' },
      }),
    ).toBe('gamer.pro');

    expect(
      extractNickname({
        email: 'solo@example.com',
        user_metadata: {},
      }),
    ).toBe('solo');
  });

  it('falls back to Người chơi when both nickname and email are unavailable', () => {
    expect(
      extractNickname({
        email: undefined,
        user_metadata: {},
      }),
    ).toBe('Người chơi');
  });

  it('truncates by code points and strips lone surrogates in metadata and email local-part', () => {
    const exactEmoji = `${'a'.repeat(NICKNAME_MAX - 1)}😀`;
    expect(
      extractNickname({
        email: 'minh@example.com',
        user_metadata: { nickname: exactEmoji },
      }),
    ).toBe(exactEmoji);

    expect(
      extractNickname({
        email: 'minh@example.com',
        user_metadata: { nickname: `${'a'.repeat(NICKNAME_MAX)}😀` },
      }),
    ).toBe('a'.repeat(NICKNAME_MAX));

    expect(
      extractNickname({
        email: 'minh@example.com',
        user_metadata: { nickname: `${'a'.repeat(NICKNAME_MAX - 1)}😀x` },
      }),
    ).toBe(exactEmoji);

    expect(
      extractNickname({
        email: 'minh@example.com',
        user_metadata: { nickname: '\uD83D' },
      }),
    ).toBe('minh');

    expect(
      extractNickname({
        email: undefined,
        user_metadata: { nickname: '\uD83D' },
      }),
    ).toBe('Người chơi');

    expect(
      extractNickname({
        email: `${'a'.repeat(NICKNAME_MAX - 1)}😀@example.com`,
        user_metadata: {},
      }),
    ).toBe(exactEmoji);
  });
});
