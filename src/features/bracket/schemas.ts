import { z } from 'zod';
import type { Json } from '../../lib/database.types.ts';
import { stripLoneSurrogates } from '../../lib/text.ts';
import type {
  BracketMatch,
  BracketParticipant,
  BracketState,
  ParsedBracketStateResult,
} from './types.ts';

export const MIN_BRACKET_PARTICIPANTS = 2;
export const MAX_BRACKET_PARTICIPANTS = 64;
export const MAX_BRACKET_SIZE = 64;
export const BRACKET_ID_MAX_LENGTH = 128;
export const BRACKET_LABEL_MAX_LENGTH = 60;

/**
 * Strips unpaired UTF-16 surrogates and ASCII control characters (0x00..0x1F, 0x7F),
 * then trims outer whitespace. Plain text characters like `<`, `>`, `&` are preserved
 * because React JSX escapes text nodes.
 */
export function sanitizeBracketText(raw: string): string {
  let cleaned = '';
  for (const ch of stripLoneSurrogates(raw)) {
    const code = ch.codePointAt(0);
    if (code !== undefined && code >= 0x20 && code !== 0x7f) {
      cleaned += ch;
    }
  }
  return cleaned.trim();
}

export const bracketModeSchema = z.enum(['teams', 'online']);

export const bracketParticipantSchema = z.object({
  id: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(BRACKET_ID_MAX_LENGTH)),
  label: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(BRACKET_LABEL_MAX_LENGTH)),
});

export const bracketMatchSchema = z.object({
  id: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(32)),
  roundIndex: z.number().int().min(0).max(10),
  matchIndex: z
    .number()
    .int()
    .min(0)
    .max(MAX_BRACKET_SIZE / 2 - 1),
  participantA: bracketParticipantSchema.nullable(),
  participantB: bracketParticipantSchema.nullable(),
  isBye: z.boolean(),
  winnerId: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(BRACKET_ID_MAX_LENGTH))
    .nullable(),
});

export const bracketRoundSchema = z.object({
  roundIndex: z.number().int().min(0).max(10),
  name: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(40)),
  matches: z
    .array(bracketMatchSchema)
    .min(1)
    .max(MAX_BRACKET_SIZE / 2),
});

function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value >= 2 && (value & (value - 1)) === 0;
}

function resolveMatchWinner(match: BracketMatch): BracketParticipant | null {
  if (match.winnerId === null) {
    return null;
  }
  if (match.participantA && match.participantA.id === match.winnerId) {
    return match.participantA;
  }
  if (match.participantB && match.participantB.id === match.winnerId) {
    return match.participantB;
  }
  return null;
}

function areParticipantsEqual(
  a: BracketParticipant | null,
  b: BracketParticipant | null,
): boolean {
  if (a === null && b === null) {
    return true;
  }
  if (a === null || b === null) {
    return false;
  }
  return a.id === b.id && a.label === b.label;
}

export const bracketStateSchema = z
  .object({
    version: z.literal(1).default(1),
    mode: bracketModeSchema,
    bracketSize: z
      .number()
      .int()
      .min(MIN_BRACKET_PARTICIPANTS)
      .max(MAX_BRACKET_SIZE),
    participantCount: z
      .number()
      .int()
      .min(MIN_BRACKET_PARTICIPANTS)
      .max(MAX_BRACKET_PARTICIPANTS),
    byeCount: z
      .number()
      .int()
      .min(0)
      .max(MAX_BRACKET_SIZE / 2 - 1),
    rounds: z.array(bracketRoundSchema).min(1).max(10),
    champion: bracketParticipantSchema.nullable(),
    createdAt: z
      .string()
      .transform(stripLoneSurrogates)
      .pipe(z.string().trim().min(1)),
    updatedAt: z
      .string()
      .transform(stripLoneSurrogates)
      .pipe(z.string().trim().min(1)),
  })
  .superRefine((data, ctx) => {
    if (!isPowerOfTwo(data.bracketSize)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Kích thước bảng đấu phải là lũy thừa của 2.',
        path: ['bracketSize'],
      });
      return;
    }

    if (
      data.participantCount <= data.bracketSize / 2 ||
      data.participantCount > data.bracketSize
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Số lượng thí sinh không khớp với kích thước bảng đấu.',
        path: ['participantCount'],
      });
    }

    if (data.byeCount !== data.bracketSize - data.participantCount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Số lượt miễn đấu (bye) không khớp với bảng đấu.',
        path: ['byeCount'],
      });
    }

    const expectedRounds = Math.log2(data.bracketSize);
    if (data.rounds.length !== expectedRounds) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Số vòng đấu không khớp với kích thước bảng đấu.',
        path: ['rounds'],
      });
      return;
    }

    const seenMatchIds = new Set<string>();
    const seenRound0ParticipantIds = new Set<string>();
    let round0ParticipantTotal = 0;
    let round0ByeTotal = 0;

    for (let r = 0; r < data.rounds.length; r += 1) {
      const round = data.rounds[r];
      if (!round) {
        continue;
      }

      if (round.roundIndex !== r) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Chỉ số vòng đấu không tuần tự.',
          path: ['rounds', r, 'roundIndex'],
        });
      }

      const expectedMatches = data.bracketSize / 2 ** (r + 1);
      if (round.matches.length !== expectedMatches) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Số trận trong vòng đấu không hợp lệ.',
          path: ['rounds', r, 'matches'],
        });
        return;
      }

      for (let m = 0; m < round.matches.length; m += 1) {
        const match = round.matches[m];
        if (!match) {
          continue;
        }

        if (seenMatchIds.has(match.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Mã trận đấu bị trùng lặp.',
            path: ['rounds', r, 'matches', m, 'id'],
          });
        }
        seenMatchIds.add(match.id);

        if (match.roundIndex !== r) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Chỉ số vòng của trận đấu không khớp.',
            path: ['rounds', r, 'matches', m, 'roundIndex'],
          });
        }

        if (match.matchIndex !== m) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Chỉ số trận đấu không tuần tự.',
            path: ['rounds', r, 'matches', m, 'matchIndex'],
          });
        }

        if (r === 0) {
          if (match.participantA === null && match.participantB === null) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Không được phép có cặp đấu bye gặp bye.',
              path: ['rounds', 0, 'matches', m],
            });
          }

          const shouldBeBye =
            match.participantA === null || match.participantB === null;
          if (match.isBye !== shouldBeBye) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Trạng thái miễn đấu (isBye) không nhất quán.',
              path: ['rounds', 0, 'matches', m, 'isBye'],
            });
          }

          if (shouldBeBye) {
            round0ByeTotal += 1;
            const singleParticipant = match.participantA ?? match.participantB;
            if (!singleParticipant || match.winnerId !== singleParticipant.id) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'Trận miễn đấu phải tự động chọn đội đi tiếp.',
                path: ['rounds', 0, 'matches', m, 'winnerId'],
              });
            }
          }

          for (const slot of [match.participantA, match.participantB]) {
            if (slot) {
              round0ParticipantTotal += 1;
              if (seenRound0ParticipantIds.has(slot.id)) {
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  message: 'ID thí sinh bị trùng trong vòng đầu tiên.',
                  path: ['rounds', 0, 'matches', m],
                });
              }
              seenRound0ParticipantIds.add(slot.id);
            }
          }
        } else {
          if (match.isBye) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Các vòng sau vòng 1 không có trận miễn đấu.',
              path: ['rounds', r, 'matches', m, 'isBye'],
            });
          }

          const prevRound = data.rounds[r - 1];
          const leftParent = prevRound?.matches[2 * m];
          const rightParent = prevRound?.matches[2 * m + 1];

          const expectedA = leftParent ? resolveMatchWinner(leftParent) : null;
          const expectedB = rightParent
            ? resolveMatchWinner(rightParent)
            : null;

          if (!areParticipantsEqual(match.participantA, expectedA)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Thí sinh nhánh A không khớp với kết quả vòng trước.',
              path: ['rounds', r, 'matches', m, 'participantA'],
            });
          }

          if (!areParticipantsEqual(match.participantB, expectedB)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Thí sinh nhánh B không khớp với kết quả vòng trước.',
              path: ['rounds', r, 'matches', m, 'participantB'],
            });
          }
        }

        if (match.winnerId !== null) {
          if (!match.isBye && (!match.participantA || !match.participantB)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Trận đấu chưa đủ hai bên không thể có người thắng.',
              path: ['rounds', r, 'matches', m, 'winnerId'],
            });
          } else if (
            match.winnerId !== match.participantA?.id &&
            match.winnerId !== match.participantB?.id
          ) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Người thắng không thuộc trận đấu này.',
              path: ['rounds', r, 'matches', m, 'winnerId'],
            });
          }
        }
      }
    }

    if (round0ParticipantTotal !== data.participantCount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Tổng số thí sinh ở vòng 1 không khớp.',
        path: ['participantCount'],
      });
    }

    if (round0ByeTotal !== data.byeCount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Tổng số lượt miễn đấu ở vòng 1 không khớp.',
        path: ['byeCount'],
      });
    }

    const finalRound = data.rounds[data.rounds.length - 1];
    const finalMatch = finalRound?.matches[0];
    const expectedChampion = finalMatch ? resolveMatchWinner(finalMatch) : null;
    if (!areParticipantsEqual(data.champion, expectedChampion)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Nhà vô địch không khớp với kết quả trận chung kết.',
        path: ['champion'],
      });
    }
  });

export function parseBracketState(raw: unknown): ParsedBracketStateResult {
  if (raw === null || raw === undefined) {
    return { status: 'empty', data: null };
  }

  const parsed = bracketStateSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 'malformed', data: null };
  }

  return { status: 'ok', data: parsed.data };
}

function serializeParticipant(
  participant: BracketParticipant | null,
): Json | null {
  if (!participant) {
    return null;
  }
  return {
    id: participant.id,
    label: participant.label,
  };
}

export function toBracketJson(state: BracketState): Json {
  return {
    version: state.version,
    mode: state.mode,
    bracketSize: state.bracketSize,
    participantCount: state.participantCount,
    byeCount: state.byeCount,
    rounds: state.rounds.map((round) => ({
      roundIndex: round.roundIndex,
      name: round.name,
      matches: round.matches.map((match) => ({
        id: match.id,
        roundIndex: match.roundIndex,
        matchIndex: match.matchIndex,
        participantA: serializeParticipant(match.participantA),
        participantB: serializeParticipant(match.participantB),
        isBye: match.isBye,
        winnerId: match.winnerId,
      })),
    })),
    champion: serializeParticipant(state.champion),
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  };
}
