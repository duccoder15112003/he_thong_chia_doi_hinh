import type { AppError } from '../../lib/errors.ts';

export type AuthMode = 'signin' | 'signup';

export interface AuthUser {
  readonly id: string;
  readonly email: string;
  readonly nickname: string;
}

export type SignUpOutcome =
  | { readonly kind: 'signed_in'; readonly user: AuthUser }
  | { readonly kind: 'confirmation_required'; readonly email: string };

export type AuthState =
  | { readonly status: 'loading' }
  | { readonly status: 'unauthenticated' }
  | { readonly status: 'authenticated'; readonly user: AuthUser }
  | { readonly status: 'error'; readonly error: AppError };
