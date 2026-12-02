import { useCallback, useEffect, useState } from 'react';
import {
  getInitialUser,
  signInWithEmail,
  signOutCurrentUser,
  signUpWithEmail,
  subscribeToAuthChanges,
  toAppError,
} from './authService.ts';
import type { SignInInput, SignUpInput } from './schemas.ts';
import type { AuthState, AuthUser, SignUpOutcome } from './types.ts';

export interface UseAuthResult {
  readonly authState: AuthState;
  readonly signIn: (input: SignInInput) => Promise<AuthUser>;
  readonly signUp: (input: SignUpInput) => Promise<SignUpOutcome>;
  readonly signOut: () => Promise<void>;
  readonly retryInit: () => void;
}

export function useAuth(): UseAuthResult {
  const [authState, setAuthState] = useState<AuthState>({ status: 'loading' });
  const [initAttempt, setInitAttempt] = useState(0);

  useEffect(() => {
    let isMounted = true;

    async function loadSession() {
      setAuthState({ status: 'loading' });
      try {
        const user = await getInitialUser();
        if (!isMounted) {
          return;
        }
        setAuthState(
          user
            ? { status: 'authenticated', user }
            : { status: 'unauthenticated' },
        );
      } catch (error) {
        if (!isMounted) {
          return;
        }
        setAuthState({ status: 'error', error: toAppError(error) });
      }
    }

    void loadSession();

    const unsubscribe = subscribeToAuthChanges((user) => {
      if (!isMounted) {
        return;
      }
      setAuthState(
        user
          ? { status: 'authenticated', user }
          : { status: 'unauthenticated' },
      );
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [initAttempt]);

  const signIn = useCallback(async (input: SignInInput): Promise<AuthUser> => {
    const user = await signInWithEmail(input);
    setAuthState({ status: 'authenticated', user });
    return user;
  }, []);

  const signUp = useCallback(
    async (input: SignUpInput): Promise<SignUpOutcome> => {
      const outcome = await signUpWithEmail(input);
      if (outcome.kind === 'signed_in') {
        setAuthState({ status: 'authenticated', user: outcome.user });
      }
      return outcome;
    },
    [],
  );

  const signOut = useCallback(async (): Promise<void> => {
    await signOutCurrentUser();
    setAuthState({ status: 'unauthenticated' });
  }, []);

  const retryInit = useCallback(() => {
    setInitAttempt((prev) => prev + 1);
  }, []);

  return {
    authState,
    signIn,
    signUp,
    signOut,
    retryInit,
  };
}
