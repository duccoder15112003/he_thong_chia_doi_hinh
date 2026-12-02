export const SAFE_ROOM_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_REGEX = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/;
export const PENDING_REDIRECT_KEY = 'pvb_pending_redirect';

const NAVIGATE_EVENT = 'pvb:navigate';

export type AppRoute =
  | { readonly kind: 'home' }
  | { readonly kind: 'room'; readonly code: string }
  | { readonly kind: 'invalid_room'; readonly rawCode: string }
  | { readonly kind: 'not_found'; readonly pathname: string };

export function normalizeRoomCode(rawCode: string): string {
  return rawCode.trim().toUpperCase();
}

export function isValidRoomCode(rawCode: string): boolean {
  return ROOM_CODE_REGEX.test(normalizeRoomCode(rawCode));
}

export function buildRoomPath(rawCode: string): string {
  return `/r/${normalizeRoomCode(rawCode)}`;
}

function stripTrailingSlashes(pathname: string): string {
  if (pathname.length <= 1) {
    return pathname || '/';
  }
  return pathname.replace(/\/+$/, '') || '/';
}

export function parseRoute(rawPathname: string): AppRoute {
  const normalizedPath = stripTrailingSlashes(rawPathname.trim());

  if (normalizedPath === '/' || normalizedPath === '/index.html') {
    return { kind: 'home' };
  }

  if (normalizedPath === '/r') {
    return { kind: 'invalid_room', rawCode: '' };
  }

  if (normalizedPath.startsWith('/r/')) {
    const rest = normalizedPath.slice('/r/'.length);
    if (rest.includes('/')) {
      return { kind: 'not_found', pathname: normalizedPath };
    }

    const normalizedCode = normalizeRoomCode(rest);
    if (ROOM_CODE_REGEX.test(normalizedCode)) {
      return { kind: 'room', code: normalizedCode };
    }

    return { kind: 'invalid_room', rawCode: rest };
  }

  return { kind: 'not_found', pathname: normalizedPath };
}

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function sanitizeInternalRoomPath(
  candidatePath: string | null | undefined,
): string | null {
  if (!candidatePath || hasControlCharacters(candidatePath)) {
    return null;
  }

  const trimmed = candidatePath.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\')
  ) {
    return null;
  }

  if (trimmed.includes('://') || trimmed.includes('?') || trimmed.includes('#')) {
    return null;
  }

  const parsed = parseRoute(trimmed);
  return parsed.kind === 'room' ? buildRoomPath(parsed.code) : null;
}

export function sanitizeNavigationPath(
  rawTo: string,
  currentOrigin?: string,
): string {
  if (!rawTo || hasControlCharacters(rawTo)) {
    return '/';
  }

  const trimmed = rawTo.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\')
  ) {
    return '/';
  }

  const baseOrigin =
    currentOrigin && currentOrigin !== 'null'
      ? currentOrigin
      : 'http://localhost';

  try {
    const parsed = new URL(trimmed, baseOrigin);
    if (parsed.origin !== baseOrigin || parsed.pathname.startsWith('//')) {
      return '/';
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}

export function getCurrentRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return { kind: 'home' };
  }
  return parseRoute(window.location.pathname);
}

export function navigate(to: string, options?: { replace?: boolean }): void {
  if (typeof window === 'undefined') {
    return;
  }

  const target = sanitizeNavigationPath(to, window.location.origin);
  if (window.location.pathname === target) {
    return;
  }

  if (options?.replace) {
    window.history.replaceState(null, '', target);
  } else {
    window.history.pushState(null, '', target);
  }

  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

export function subscribeRouteChange(
  listener: (route: AppRoute) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleChange = () => {
    listener(getCurrentRoute());
  };

  window.addEventListener('popstate', handleChange);
  window.addEventListener(NAVIGATE_EVENT, handleChange);

  return () => {
    window.removeEventListener('popstate', handleChange);
    window.removeEventListener(NAVIGATE_EVENT, handleChange);
  };
}

export function savePendingRoomRedirect(rawCode: string): void {
  if (typeof window === 'undefined' || !isValidRoomCode(rawCode)) {
    return;
  }

  try {
    window.sessionStorage.setItem(PENDING_REDIRECT_KEY, buildRoomPath(rawCode));
  } catch {
    // Ignore storage errors in restricted/private browser contexts
  }
}

export function peekPendingRoomRedirect(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const rawPath = window.sessionStorage.getItem(PENDING_REDIRECT_KEY);
    return sanitizeInternalRoomPath(rawPath);
  } catch {
    return null;
  }
}

export function consumePendingRoomRedirect(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const rawPath = window.sessionStorage.getItem(PENDING_REDIRECT_KEY);
    window.sessionStorage.removeItem(PENDING_REDIRECT_KEY);
    return sanitizeInternalRoomPath(rawPath);
  } catch {
    return null;
  }
}
