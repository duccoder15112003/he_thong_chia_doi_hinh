import { describe, expect, it } from 'vitest';
import {
  DRAW_ITEM_MAX_LENGTH,
  DRAW_MAX_ITEMS,
  parseCustomDrawList,
} from './schemas.ts';
import { deriveCustomDrawValidation, getDrawAnnouncementText } from './drawUi.ts';
import type { DrawOneResult, DrawOrderResult } from './types.ts';

describe('getDrawAnnouncementText', () => {
  it('returns empty string for non-ok draw states', () => {
    expect(getDrawAnnouncementText({ status: 'empty', data: null })).toBe('');
    expect(
      getDrawAnnouncementText({ status: 'other_feature', data: null }),
    ).toBe('');
    expect(getDrawAnnouncementText({ status: 'malformed', data: null })).toBe(
      '',
    );
  });

  it('formats draw_one and draw_order announcements with HH:mm:ss timestamps', () => {
    const drawOneA: DrawOneResult = {
      version: 1,
      kind: 'draw_one',
      source: 'room',
      winner: { id: 'u1', label: 'Minh' },
      candidateCount: 4,
      createdAt: '2026-11-26T09:10:11.000Z',
    };
    const drawOneB: DrawOneResult = {
      ...drawOneA,
      createdAt: '2026-11-26T09:10:15.000Z',
    };

    const textA = getDrawAnnouncementText(
      { status: 'ok', data: drawOneA },
      'UTC',
    );
    const textB = getDrawAnnouncementText(
      { status: 'ok', data: drawOneB },
      'UTC',
    );
    expect(textA).toBe('Kết quả bốc 1: Minh lúc 09:10:11.');
    expect(textB).toBe('Kết quả bốc 1: Minh lúc 09:10:15.');
    expect(textA).not.toBe(textB);

    const drawOrder: DrawOrderResult = {
      version: 1,
      kind: 'draw_order',
      source: 'custom',
      items: [
        { id: 'c1', label: 'A' },
        { id: 'c2', label: 'B' },
      ],
      createdAt: '2026-11-26T12:34:56.000Z',
    };
    expect(
      getDrawAnnouncementText({ status: 'ok', data: drawOrder }, 'UTC'),
    ).toBe('Đã xáo thứ tự 2 mục lúc 12:34:56.');
  });

  it('omits time suffix when createdAt is invalid', () => {
    expect(
      getDrawAnnouncementText({
        status: 'ok',
        data: {
          version: 1,
          kind: 'draw_one',
          source: 'room',
          winner: { id: 'u1', label: 'Minh' },
          candidateCount: 1,
          createdAt: 'bad-date',
        },
      }),
    ).toBe('Kết quả bốc 1: Minh.');
  });
});

describe('deriveCustomDrawValidation', () => {
  it('keeps empty input non-erroring before submit even after blur', () => {
    const customText = '   \n ';
    const parsedCustom = parseCustomDrawList(customText);

    const beforeSubmit = deriveCustomDrawValidation({
      mode: 'draw_one',
      customText,
      parsedCustom,
      hasBlurredCustom: true,
      hasAttemptedCustomSubmit: false,
    });
    expect(beforeSubmit.errorMessage).toBeUndefined();
    expect(beforeSubmit.description).toContain('Hiện nhận diện 0 mục hợp lệ.');

    const afterSubmit = deriveCustomDrawValidation({
      mode: 'draw_one',
      customText,
      parsedCustom,
      hasBlurredCustom: true,
      hasAttemptedCustomSubmit: true,
    });
    expect(afterSubmit.errorMessage).toBe(
      'Vui lòng nhập ít nhất 1 mục (mỗi dòng 1 mục).',
    );
  });

  it('surfaces hard-limit errors immediately without waiting for onBlur and updates description', () => {
    const oversizedLine = 'a'.repeat(DRAW_ITEM_MAX_LENGTH + 1);
    const parsedLineError = parseCustomDrawList(oversizedLine);
    const lineResult = deriveCustomDrawValidation({
      mode: 'draw_one',
      customText: oversizedLine,
      parsedCustom: parsedLineError,
      hasBlurredCustom: false,
      hasAttemptedCustomSubmit: false,
    });
    expect(lineResult.errorMessage).toContain(`tối đa ${DRAW_ITEM_MAX_LENGTH}`);
    expect(lineResult.description).toContain('Danh sách hiện có lỗi bên dưới.');
    expect(lineResult.description).not.toContain('0 mục hợp lệ');

    const tooManyItemsText = Array.from(
      { length: DRAW_MAX_ITEMS + 1 },
      (_, i) => `Mục ${i + 1}`,
    ).join('\n');
    const tooManyResult = deriveCustomDrawValidation({
      mode: 'shuffle_order',
      customText: tooManyItemsText,
      parsedCustom: parseCustomDrawList(tooManyItemsText),
      hasBlurredCustom: false,
      hasAttemptedCustomSubmit: false,
    });
    expect(tooManyResult.errorMessage).toContain(`tối đa ${DRAW_MAX_ITEMS}`);
    expect(tooManyResult.description).toContain(
      'Danh sách hiện có lỗi bên dưới.',
    );

    const controlOnlyText = '\u0000\u0007';
    const controlOnlyResult = deriveCustomDrawValidation({
      mode: 'draw_one',
      customText: controlOnlyText,
      parsedCustom: parseCustomDrawList(controlOnlyText),
      hasBlurredCustom: false,
      hasAttemptedCustomSubmit: false,
    });
    expect(controlOnlyResult.errorMessage).toBe(
      'Vui lòng nhập ít nhất 1 mục (mỗi dòng 1 mục).',
    );
  });

  it('gates shuffle_order < 2 items error behind blur or submit and clears cleanly when fixed or mode changes', () => {
    const singleItemText = 'Minh';
    const parsedSingle = parseCustomDrawList(singleItemText);

    const whileTyping = deriveCustomDrawValidation({
      mode: 'shuffle_order',
      customText: singleItemText,
      parsedCustom: parsedSingle,
      hasBlurredCustom: false,
      hasAttemptedCustomSubmit: false,
    });
    expect(whileTyping.errorMessage).toBeUndefined();
    expect(whileTyping.description).toContain('tối thiểu 2 mục');
    expect(whileTyping.description).toContain('Hiện nhận diện 1 mục hợp lệ.');

    const afterBlur = deriveCustomDrawValidation({
      mode: 'shuffle_order',
      customText: singleItemText,
      parsedCustom: parsedSingle,
      hasBlurredCustom: true,
      hasAttemptedCustomSubmit: false,
    });
    expect(afterBlur.errorMessage).toBe('Cần ít nhất 2 mục để xáo thứ tự.');

    const switchedToDrawOne = deriveCustomDrawValidation({
      mode: 'draw_one',
      customText: singleItemText,
      parsedCustom: parsedSingle,
      hasBlurredCustom: true,
      hasAttemptedCustomSubmit: false,
    });
    expect(switchedToDrawOne.errorMessage).toBeUndefined();

    // Toggling deduplicate resolves >100 items error immediately
    const dupText = Array.from({ length: DRAW_MAX_ITEMS + 2 }, () => 'Minh').join(
      '\n',
    );
    const dedupedOk = deriveCustomDrawValidation({
      mode: 'draw_one',
      customText: dupText,
      parsedCustom: parseCustomDrawList(dupText, { deduplicate: true }),
      hasBlurredCustom: true,
      hasAttemptedCustomSubmit: false,
    });
    expect(dedupedOk.errorMessage).toBeUndefined();
    expect(dedupedOk.description).toContain('Hiện nhận diện 1 mục hợp lệ.');
  });
});
