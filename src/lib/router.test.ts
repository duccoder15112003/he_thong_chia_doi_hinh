import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildRoomPath,
  isValidRoomCode,
  navigate,
  normalizeRoomCode,
  parseRoute,
  ROOM_CODE_LENGTH,
  SAFE_ROOM_ALPHABET,
  sanitizeInternalRoomPath,
  sanitizeNavigationPath,
} from './router.ts';

describe('room code helpers', () => {
  it('excludes ambiguous characters 0, O, 1, I, L from SAFE_ROOM_ALPHABET', () => {
    expect(SAFE_ROOM_ALPHABET).toBe('23456789ABCDEFGHJKMNPQRSTUVWXYZ');
    expect(SAFE_ROOM_ALPHABET).toHaveLength(31);
    for (const forbidden of ['0', 'O', '1', 'I', 'L']) {
      expect(SAFE_ROOM_ALPHABET).not.toContain(forbidden);
    }
  });

  it('normalizes room codes by trimming and uppercasing', () => {
    expect(normalizeRoomCode('  ab23cd  ')).toBe('AB23CD');
  });

  it('validates 6-character codes from safe alphabet', () => {
    expect(isValidRoomCode('GAME24')).toBe(true);
    expect(isValidRoomCode('AB23CD')).toBe(true);
    expect(isValidRoomCode('ab23cd')).toBe(true);
    expect(isValidRoomCode('RST234')).toBe(true);
    expect(isValidRoomCode('XYZ987')).toBe(true);
    for (const forbidden of ['0', 'O', '1', 'I', 'L']) {
      expect(isValidRoomCode(`AB${forbidden}2CD`)).toBe(false);
    }
    expect(isValidRoomCode('O01ILX')).toBe(false);
    expect(isValidRoomCode('RLSTST')).toBe(false);
    expect(isValidRoomCode('AB23C')).toBe(false);
    expect(isValidRoomCode('AB23CD9')).toBe(false);
    expect(isValidRoomCode('AB23-D')).toBe(false);
    expect('AB23CD').toHaveLength(ROOM_CODE_LENGTH);
  });

  it('builds normalized room paths', () => {
    expect(buildRoomPath('ab23cd')).toBe('/r/AB23CD');
  });
});

describe('parseRoute', () => {
  it('parses root and index.html as home', () => {
    expect(parseRoute('/')).toEqual({ kind: 'home' });
    expect(parseRoute('/index.html')).toEqual({ kind: 'home' });
    expect(parseRoute('///')).toEqual({ kind: 'home' });
  });

  it('parses valid /r/:code routes and normalizes uppercase code', () => {
    expect(parseRoute('/r/ab23cd')).toEqual({ kind: 'room', code: 'AB23CD' });
    expect(parseRoute('/r/AB23CD/')).toEqual({ kind: 'room', code: 'AB23CD' });
    expect(parseRoute('/r/game24')).toEqual({ kind: 'room', code: 'GAME24' });
    expect(parseRoute('/r/RST234')).toEqual({ kind: 'room', code: 'RST234' });
  });

  it('returns invalid_room for ambiguous or wrong-length codes', () => {
    for (const forbidden of ['0', 'O', '1', 'I', 'L']) {
      const code = `AB${forbidden}2CD`;
      expect(parseRoute(`/r/${code}`)).toEqual({
        kind: 'invalid_room',
        rawCode: code,
      });
    }
    expect(parseRoute('/r/RLSTST')).toEqual({
      kind: 'invalid_room',
      rawCode: 'RLSTST',
    });
    expect(parseRoute('/r/O01ILX')).toEqual({
      kind: 'invalid_room',
      rawCode: 'O01ILX',
    });
    expect(parseRoute('/r/AB')).toEqual({
      kind: 'invalid_room',
      rawCode: 'AB',
    });
    expect(parseRoute('/r')).toEqual({
      kind: 'invalid_room',
      rawCode: '',
    });
    expect(parseRoute('/r/')).toEqual({
      kind: 'invalid_room',
      rawCode: '',
    });
  });

  it('returns not_found for unknown or nested paths', () => {
    expect(parseRoute('/unknown')).toEqual({
      kind: 'not_found',
      pathname: '/unknown',
    });
    expect(parseRoute('/r/AB23CD/settings')).toEqual({
      kind: 'not_found',
      pathname: '/r/AB23CD/settings',
    });
  });
});

describe('sanitizeInternalRoomPath', () => {
  it('accepts valid internal room paths and normalizes them', () => {
    expect(sanitizeInternalRoomPath('/r/ab23cd')).toBe('/r/AB23CD');
    expect(sanitizeInternalRoomPath(' /r/TEST24/ ')).toBe('/r/TEST24');
    expect(sanitizeInternalRoomPath('/r/game24')).toBe('/r/GAME24');
  });

  it('rejects external URLs, protocol-relative URLs, backslashes, and queries', () => {
    expect(sanitizeInternalRoomPath(null)).toBeNull();
    expect(sanitizeInternalRoomPath(undefined)).toBeNull();
    expect(sanitizeInternalRoomPath('')).toBeNull();
    expect(sanitizeInternalRoomPath('https://evil.com/r/AB23CD')).toBeNull();
    expect(sanitizeInternalRoomPath('//evil.com/r/AB23CD')).toBeNull();
    expect(sanitizeInternalRoomPath('/\\evil.com')).toBeNull();
    expect(sanitizeInternalRoomPath('/r/AB23CD?next=https://evil.com')).toBeNull();
    expect(sanitizeInternalRoomPath('/r/AB23CD#fragment')).toBeNull();
    expect(sanitizeInternalRoomPath('/r/O01ILX')).toBeNull();
    expect(sanitizeInternalRoomPath('/r/RLSTST')).toBeNull();
    expect(sanitizeInternalRoomPath('/other')).toBeNull();
    expect(sanitizeInternalRoomPath('/r/GAME24\u0000')).toBeNull();
    expect(sanitizeInternalRoomPath('/\t/evil.com')).toBeNull();
    expect(sanitizeInternalRoomPath('/r/GAME\u001F24')).toBeNull();
    expect(sanitizeInternalRoomPath('/r/GAME\\24')).toBeNull();
  });
});

describe('sanitizeNavigationPath', () => {
  it('accepts valid same-origin internal paths', () => {
    expect(sanitizeNavigationPath('/', 'https://app.example.com')).toBe('/');
    expect(
      sanitizeNavigationPath('/r/GAME24', 'https://app.example.com'),
    ).toBe('/r/GAME24');
    expect(
      sanitizeNavigationPath('  /r/GAME24  ', 'https://app.example.com'),
    ).toBe('/r/GAME24');
  });

  it('falls back to root for external URLs, control chars, and backslashes', () => {
    expect(sanitizeNavigationPath('', 'https://app.example.com')).toBe('/');
    expect(
      sanitizeNavigationPath('https://evil.com', 'https://app.example.com'),
    ).toBe('/');
    expect(
      sanitizeNavigationPath('//evil.com/r/GAME24', 'https://app.example.com'),
    ).toBe('/');
    expect(
      sanitizeNavigationPath('///evil.com', 'https://app.example.com'),
    ).toBe('/');
    expect(
      sanitizeNavigationPath('/foo/..//evil.com', 'https://app.example.com'),
    ).toBe('/');
    expect(
      sanitizeNavigationPath('/a/b/../..//evil.com', 'https://app.example.com'),
    ).toBe('/');
    expect(
      sanitizeNavigationPath('/\\evil.com', 'https://app.example.com'),
    ).toBe('/');
    expect(
      sanitizeNavigationPath('/foo\\bar', 'https://app.example.com'),
    ).toBe('/');
    expect(
      sanitizeNavigationPath('/\t/evil.com', 'https://app.example.com'),
    ).toBe('/');
    expect(
      sanitizeNavigationPath('/r/GAME24\u0000', 'https://app.example.com'),
    ).toBe('/');
    expect(
      sanitizeNavigationPath('/r/GAME24\u007F', 'https://app.example.com'),
    ).toBe('/');
  });
});

describe('navigate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function setupWindowStub(initialPathname = '/initial', origin?: string) {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {
      location: { pathname: initialPathname, origin },
      history: { pushState, replaceState },
      dispatchEvent,
    });
    return { pushState, replaceState, dispatchEvent };
  }

  it('pushes valid internal paths and falls back to root for external, backslash, or control-char paths', () => {
    const { pushState, dispatchEvent } = setupWindowStub(
      '/initial',
      'https://app.example.com',
    );

    navigate('/r/GAME24');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/r/GAME24');

    navigate('//evil.com/r/GAME24');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/');

    navigate('/\\evil.com/r/GAME24');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/');

    navigate('/foo\\bar');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/');

    navigate('/\t/evil.com');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/');

    navigate('/r/GAME24\u0000');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/');

    navigate('https://evil.com');
    expect(pushState).toHaveBeenLastCalledWith(null, '', '/');

    expect(dispatchEvent).toHaveBeenCalledTimes(7);
  });
});
