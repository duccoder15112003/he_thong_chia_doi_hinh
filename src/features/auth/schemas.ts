import type { User } from '@supabase/supabase-js';
import { z } from 'zod';
import { sliceCodePoints, stripLoneSurrogates } from '../../lib/text.ts';

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 30;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 72;

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập email.')
  .pipe(z.email('Email không đúng định dạng.'));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`)
  .max(PASSWORD_MAX, `Mật khẩu tối đa ${PASSWORD_MAX} ký tự.`);

export const nicknameSchema = z
  .string()
  .transform(stripLoneSurrogates)
  .pipe(
    z
      .string()
      .trim()
      .min(NICKNAME_MIN, `Biệt danh cần ít nhất ${NICKNAME_MIN} ký tự.`)
      .max(NICKNAME_MAX, `Biệt danh tối đa ${NICKNAME_MAX} ký tự.`),
  );

export const signInSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const signUpSchema = z.object({
  nickname: nicknameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;

export function extractNickname(
  user: Pick<User, 'email' | 'user_metadata'>,
): string {
  const metadata = user.user_metadata;
  if (typeof metadata === 'object' && metadata !== null) {
    const rawNickname = metadata['nickname'];
    if (typeof rawNickname === 'string') {
      const cleaned = stripLoneSurrogates(rawNickname).trim();
      if (cleaned.length > 0) {
        return sliceCodePoints(cleaned, NICKNAME_MAX);
      }
    }
  }

  if (typeof user.email === 'string') {
    const localPart = stripLoneSurrogates(
      user.email.split('@')[0] ?? '',
    ).trim();
    if (localPart.length > 0) {
      return sliceCodePoints(localPart, NICKNAME_MAX);
    }
  }

  return 'Người chơi';
}
