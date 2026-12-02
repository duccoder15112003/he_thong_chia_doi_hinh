import type { User } from '@supabase/supabase-js';
import { mapErrorToVietnamese, type AppError } from '../../lib/errors.ts';
import { getSupabaseClient } from '../../lib/supabase.ts';
import {
  extractNickname,
  type SignInInput,
  type SignUpInput,
} from './schemas.ts';
import type { AuthUser, SignUpOutcome } from './types.ts';

export class AuthServiceError extends Error {
  readonly appError: AppError;

  constructor(appError: AppError) {
    super(appError.message);
    this.name = 'AuthServiceError';
    this.appError = appError;
  }
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AuthServiceError) {
    return error.appError;
  }
  return mapErrorToVietnamese(error);
}

function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email ?? '',
    nickname: extractNickname(user),
  };
}

export async function getInitialUser(): Promise<AuthUser | null> {
  try {
    const { data, error } = await getSupabaseClient().auth.getSession();
    if (error) {
      throw new AuthServiceError(mapErrorToVietnamese(error));
    }
    return data.session?.user ? toAuthUser(data.session.user) : null;
  } catch (error) {
    throw new AuthServiceError(toAppError(error));
  }
}

export function subscribeToAuthChanges(
  onUserChange: (user: AuthUser | null) => void,
): () => void {
  const { data } = getSupabaseClient().auth.onAuthStateChange(
    (_event, session) => {
      onUserChange(session?.user ? toAuthUser(session.user) : null);
    },
  );

  return () => {
    data.subscription.unsubscribe();
  };
}

export async function signInWithEmail(input: SignInInput): Promise<AuthUser> {
  try {
    const { data, error } =
      await getSupabaseClient().auth.signInWithPassword({
        email: input.email,
        password: input.password,
      });

    if (error || !data.user) {
      throw new AuthServiceError(mapErrorToVietnamese(error));
    }

    return toAuthUser(data.user);
  } catch (error) {
    throw new AuthServiceError(toAppError(error));
  }
}

export async function signUpWithEmail(
  input: SignUpInput,
): Promise<SignUpOutcome> {
  try {
    const { data, error } = await getSupabaseClient().auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: {
          nickname: input.nickname,
        },
      },
    });

    if (error || !data.user) {
      throw new AuthServiceError(mapErrorToVietnamese(error));
    }

    if (data.session) {
      return {
        kind: 'signed_in',
        user: toAuthUser(data.user),
      };
    }

    return {
      kind: 'confirmation_required',
      email: input.email,
    };
  } catch (error) {
    throw new AuthServiceError(toAppError(error));
  }
}

export async function signOutCurrentUser(): Promise<void> {
  try {
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) {
      throw new AuthServiceError(mapErrorToVietnamese(error));
    }
  } catch (error) {
    throw new AuthServiceError(toAppError(error));
  }
}
