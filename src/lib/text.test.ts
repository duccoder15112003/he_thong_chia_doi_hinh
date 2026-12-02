import { describe, expect, it } from 'vitest';
import {
  countCodePoints,
  formatAnnouncementTime,
  sliceCodePoints,
  stripLoneSurrogates,
} from './text.ts';

describe('text Unicode helpers', () => {
  it('stripLoneSurrogates preserves ASCII, Vietnamese, astral emojis, and ZWJ sequences', () => {
    expect(stripLoneSurrogates('Hello World 123')).toBe('Hello World 123');
    expect(stripLoneSurrogates('Minh Gà - Tối thứ 6')).toBe(
      'Minh Gà - Tối thứ 6',
    );
    expect(stripLoneSurrogates('😀🎉🇻🇳')).toBe('😀🎉🇻🇳');
    expect(stripLoneSurrogates('👨‍👩‍👧‍👦')).toBe('👨‍👩‍👧‍👦');
  });

  it('stripLoneSurrogates strips lone high, lone low, reversed pairs, and lone before valid pair', () => {
    expect(stripLoneSurrogates('\uD83D')).toBe('');
    expect(stripLoneSurrogates('\uDC00')).toBe('');
    expect(stripLoneSurrogates('\uDC00\uD83D')).toBe('');
    expect(stripLoneSurrogates('\uD83D\uD83D\uDE00')).toBe('😀');
    expect(stripLoneSurrogates('An\uD83DBình\uDC00')).toBe('AnBình');
  });

  it('countCodePoints counts Unicode code points accurately for ASCII, emojis, and ZWJ', () => {
    expect(countCodePoints('')).toBe(0);
    expect(countCodePoints('abc')).toBe(3);
    expect(countCodePoints('😀')).toBe(1);
    expect(countCodePoints('😀🎉🇻🇳')).toBe(4);
    expect(countCodePoints('👨‍👩‍👧‍👦')).toBe(7);
    expect(countCodePoints('a'.repeat(59) + '😀')).toBe(60);
    expect(countCodePoints('😀'.repeat(80))).toBe(80);
  });

  it('sliceCodePoints truncates by code points without splitting surrogate pairs', () => {
    expect(sliceCodePoints('a'.repeat(59) + '😀', 60)).toBe(
      'a'.repeat(59) + '😀',
    );
    expect(sliceCodePoints('a'.repeat(59) + '😀b', 60)).toBe(
      'a'.repeat(59) + '😀',
    );
    expect(sliceCodePoints('a'.repeat(58) + '😀b', 59)).toBe(
      'a'.repeat(58) + '😀',
    );
    expect(sliceCodePoints('a'.repeat(79) + '😀', 80)).toBe(
      'a'.repeat(79) + '😀',
    );
    expect(sliceCodePoints('a'.repeat(29) + '😀', 30)).toBe(
      'a'.repeat(29) + '😀',
    );
    expect(sliceCodePoints('a'.repeat(59) + '\uD83D', 60)).toBe('a'.repeat(59));
    expect(sliceCodePoints('😀🎉🇻🇳', 2)).toBe('😀🎉');
  });

  it('sliceCodePoints returns empty string for non-positive or non-finite maxCodePoints', () => {
    expect(sliceCodePoints('abc', 0)).toBe('');
    expect(sliceCodePoints('abc', -5)).toBe('');
    expect(sliceCodePoints('abc', Number.NaN)).toBe('');
    expect(sliceCodePoints('abc', Number.POSITIVE_INFINITY)).toBe('');
  });

  it('formatAnnouncementTime formats valid ISO dates as HH:mm:ss and returns empty string on invalid dates', () => {
    expect(formatAnnouncementTime('2026-11-26T08:05:09.000Z', 'UTC')).toBe(
      '08:05:09',
    );
    expect(formatAnnouncementTime('2026-11-26T15:40:12.000Z', 'UTC')).toBe(
      '15:40:12',
    );
    expect(formatAnnouncementTime('')).toBe('');
    expect(formatAnnouncementTime('not-a-date')).toBe('');
  });
});
