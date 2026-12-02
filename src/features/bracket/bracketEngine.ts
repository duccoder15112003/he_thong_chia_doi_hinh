import { type RandomOptions, shuffleArray } from '../../lib/random.ts';
import { sliceCodePoints } from '../../lib/text.ts';
import type { OnlineUser } from '../room/types.ts';
import type { ParsedTeamsStateResult, TeamsState } from '../teams/types.ts';
import {
  BRACKET_ID_MAX_LENGTH,
  BRACKET_LABEL_MAX_LENGTH,
  MAX_BRACKET_PARTICIPANTS,
  MIN_BRACKET_PARTICIPANTS,
  sanitizeBracketText,
} from './schemas.ts';
import type {
  BracketMatch,
  BracketMode,
  BracketOperationResult,
  BracketParticipant,
  BracketRound,
  BracketState,
} from './types.ts';

export interface GenerateBracketParams extends RandomOptions {
  readonly mode: BracketMode;
  readonly participants: readonly BracketParticipant[];
  readonly now?: () => string;
}

export interface UpdateWinnerOptions {
  readonly now?: () => string;
}

/**
 * Returns the smallest power of 2 >= max(2, count).
 */
export function nextPowerOfTwo(count: number): number {
  const safeCount = Math.max(2, Math.floor(count));
  let power = 2;
  while (power < safeCount) {
    power *= 2;
  }
  return power;
}

/**
 * Generates standard tournament seeding order for `bracketSize` (power of 2 >= 2),
 * e.g. 4 -> [1, 4, 2, 3], 8 -> [1, 8, 4, 5, 2, 7, 3, 6].
 * Pairing adjacent entries `(s, bracketSize + 1 - s)` guarantees:
 * 1) No bye-vs-bye match for any N >= 2.
 * 2) Bye counts across any halves/quarters/power-of-2 subtrees differ by at most 1.
 */
export function generateSeedOrder(bracketSize: number): number[] {
  if (
    !Number.isInteger(bracketSize) ||
    bracketSize < 2 ||
    (bracketSize & (bracketSize - 1)) !== 0
  ) {
    throw new RangeError(
      `Kích thước bảng đấu (${String(bracketSize)}) phải là lũy thừa của 2 >= 2.`,
    );
  }

  let seeds = [1, 2];
  while (seeds.length < bracketSize) {
    const nextSum = seeds.length * 2 + 1;
    const expanded: number[] = [];
    for (const seed of seeds) {
      expanded.push(seed, nextSum - seed);
    }
    seeds = expanded;
  }
  return seeds;
}

export function getRoundName(roundIndex: number, totalRounds: number): string {
  const remainingRounds = totalRounds - 1 - roundIndex;
  if (remainingRounds === 0) {
    return 'Chung kết';
  }
  if (remainingRounds === 1) {
    return 'Bán kết';
  }
  if (remainingRounds === 2) {
    return 'Tứ kết';
  }
  return `Vòng ${roundIndex + 1}`;
}

export function getMatchWinnerParticipant(
  match: BracketMatch,
): BracketParticipant | null {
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

/**
 * Sanitizes participant IDs and labels (`stripLoneSurrogates` + control-char stripping +
 * `sliceCodePoints`), skips blank entries, and deduplicates by `id` while preserving
 * distinct IDs that share identical labels.
 */
export function normalizeBracketParticipants(
  participants: readonly BracketParticipant[],
): BracketParticipant[] {
  const seenIds = new Set<string>();
  const normalized: BracketParticipant[] = [];

  for (const item of participants) {
    const id = sliceCodePoints(
      sanitizeBracketText(item.id),
      BRACKET_ID_MAX_LENGTH,
    ).trim();
    const label = sliceCodePoints(
      sanitizeBracketText(item.label),
      BRACKET_LABEL_MAX_LENGTH,
    ).trim();

    if (!id || !label || seenIds.has(id)) {
      continue;
    }

    seenIds.add(id);
    normalized.push({ id, label });
  }

  return normalized;
}

export function toTeamBracketParticipants(
  teamsStateOrParsed: TeamsState | ParsedTeamsStateResult,
): BracketParticipant[] {
  const teams =
    'status' in teamsStateOrParsed
      ? teamsStateOrParsed.status === 'ok'
        ? teamsStateOrParsed.data.teams
        : []
      : teamsStateOrParsed.teams;

  return normalizeBracketParticipants(
    teams.map((team) => ({
      id: team.id,
      label: team.name,
    })),
  );
}

export function toOnlineBracketParticipants(
  users: readonly Pick<OnlineUser, 'userId' | 'nickname'>[],
): BracketParticipant[] {
  return normalizeBracketParticipants(
    users.map((user) => ({
      id: user.userId,
      label: user.nickname,
    })),
  );
}

export function generateKnockoutBracket(
  params: GenerateBracketParams,
): BracketOperationResult {
  const normalized = normalizeBracketParticipants(params.participants);

  if (normalized.length < MIN_BRACKET_PARTICIPANTS) {
    return {
      ok: false,
      message: `Cần tối thiểu ${MIN_BRACKET_PARTICIPANTS} đội/người hợp lệ để tạo bảng đấu.`,
    };
  }

  if (normalized.length > MAX_BRACKET_PARTICIPANTS) {
    return {
      ok: false,
      message: `Bảng đấu hỗ trợ tối đa ${MAX_BRACKET_PARTICIPANTS} đội/người tham gia.`,
    };
  }

  const shuffled = shuffleArray(normalized, {
    randomInt: params.randomInt,
    getRandomValues: params.getRandomValues,
  });

  const participantCount = shuffled.length;
  const bracketSize = nextPowerOfTwo(participantCount);
  const byeCount = bracketSize - participantCount;
  const totalRounds = Math.log2(bracketSize);
  const seedOrder = generateSeedOrder(bracketSize);

  const rounds: BracketRound[] = [];

  const round0Matches: BracketMatch[] = [];
  const round0Count = bracketSize / 2;

  for (let m = 0; m < round0Count; m += 1) {
    const seedA = seedOrder[2 * m];
    const seedB = seedOrder[2 * m + 1];

    const participantA =
      seedA !== undefined && seedA <= participantCount
        ? (shuffled[seedA - 1] ?? null)
        : null;
    const participantB =
      seedB !== undefined && seedB <= participantCount
        ? (shuffled[seedB - 1] ?? null)
        : null;

    if (!participantA && !participantB) {
      return {
        ok: false,
        message: 'Không thể tạo cặp đấu vì phát sinh cặp miễn đấu không hợp lệ.',
      };
    }

    const isBye = participantA === null || participantB === null;
    const advancingParticipant = participantA ?? participantB;

    round0Matches.push({
      id: `r1-m${m + 1}`,
      roundIndex: 0,
      matchIndex: m,
      participantA,
      participantB,
      isBye,
      winnerId: isBye && advancingParticipant ? advancingParticipant.id : null,
    });
  }

  rounds.push({
    roundIndex: 0,
    name: getRoundName(0, totalRounds),
    matches: round0Matches,
  });

  for (let r = 1; r < totalRounds; r += 1) {
    const prevRound = rounds[r - 1];
    const matchCount = bracketSize / 2 ** (r + 1);
    const matches: BracketMatch[] = [];

    for (let m = 0; m < matchCount; m += 1) {
      const leftParent = prevRound?.matches[2 * m];
      const rightParent = prevRound?.matches[2 * m + 1];

      const participantA = leftParent
        ? getMatchWinnerParticipant(leftParent)
        : null;
      const participantB = rightParent
        ? getMatchWinnerParticipant(rightParent)
        : null;

      matches.push({
        id: `r${r + 1}-m${m + 1}`,
        roundIndex: r,
        matchIndex: m,
        participantA,
        participantB,
        isBye: false,
        winnerId: null,
      });
    }

    rounds.push({
      roundIndex: r,
      name: getRoundName(r, totalRounds),
      matches,
    });
  }

  const finalRound = rounds[rounds.length - 1];
  const finalMatch = finalRound?.matches[0];
  const champion = finalMatch ? getMatchWinnerParticipant(finalMatch) : null;
  const timestamp = params.now ? params.now() : new Date().toISOString();

  return {
    ok: true,
    data: {
      version: 1,
      mode: params.mode,
      bracketSize,
      participantCount,
      byeCount,
      rounds,
      champion,
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  };
}

function findMatchLocation(
  bracket: BracketState,
  matchId: string,
): { readonly roundIndex: number; readonly matchIndex: number } | null {
  for (let r = 0; r < bracket.rounds.length; r += 1) {
    const round = bracket.rounds[r];
    if (!round) {
      continue;
    }
    for (let m = 0; m < round.matches.length; m += 1) {
      const match = round.matches[m];
      if (match && match.id === matchId) {
        return { roundIndex: r, matchIndex: m };
      }
    }
  }
  return null;
}

function applyMatchWinnerUpdate(
  bracket: BracketState,
  matchId: string,
  nextWinnerId: string | null,
  options?: UpdateWinnerOptions,
): BracketOperationResult {
  const location = findMatchLocation(bracket, matchId);
  if (!location) {
    return {
      ok: false,
      message: 'Không tìm thấy trận đấu trong bảng đấu.',
    };
  }

  const targetRound = bracket.rounds[location.roundIndex];
  const targetMatch = targetRound?.matches[location.matchIndex];
  if (!targetRound || !targetMatch) {
    return {
      ok: false,
      message: 'Không tìm thấy trận đấu trong bảng đấu.',
    };
  }

  if (targetMatch.isBye) {
    return {
      ok: false,
      message: 'Trận miễn đấu (Bye) tự động đi tiếp, không thể thay đổi kết quả.',
    };
  }

  if (nextWinnerId !== null) {
    if (!targetMatch.participantA || !targetMatch.participantB) {
      return {
        ok: false,
        message: 'Trận đấu chưa đủ hai bên để chọn người thắng.',
      };
    }

    if (
      nextWinnerId !== targetMatch.participantA.id &&
      nextWinnerId !== targetMatch.participantB.id
    ) {
      return {
        ok: false,
        message: 'Người thắng được chọn không thuộc trận đấu này.',
      };
    }
  }

  if (targetMatch.winnerId === nextWinnerId) {
    return {
      ok: true,
      data: bracket,
    };
  }

  const nextRounds = bracket.rounds.map((round) => ({
    ...round,
    matches: [...round.matches],
  }));

  const updatedMatch: BracketMatch = {
    ...targetMatch,
    winnerId: nextWinnerId,
  };
  const firstModifiedRound = nextRounds[location.roundIndex];
  if (firstModifiedRound) {
    firstModifiedRound.matches[location.matchIndex] = updatedMatch;
  }

  let incoming = getMatchWinnerParticipant(updatedMatch);
  let currRoundIdx = location.roundIndex;
  let currMatchIdx = location.matchIndex;

  while (currRoundIdx + 1 < nextRounds.length) {
    const nextRoundIdx = currRoundIdx + 1;
    const nextMatchIdx = Math.floor(currMatchIdx / 2);
    const side = currMatchIdx % 2 === 0 ? 'A' : 'B';

    const nextRound = nextRounds[nextRoundIdx];
    const nextMatch = nextRound?.matches[nextMatchIdx];
    if (!nextRound || !nextMatch) {
      break;
    }

    const prevSlot =
      side === 'A' ? nextMatch.participantA : nextMatch.participantB;
    const slotChanged =
      prevSlot?.id !== incoming?.id || prevSlot?.label !== incoming?.label;

    const updatedNextMatch: BracketMatch = {
      ...nextMatch,
      participantA: side === 'A' ? incoming : nextMatch.participantA,
      participantB: side === 'B' ? incoming : nextMatch.participantB,
      // Clearing winnerId whenever an incoming slot changes guarantees downstream
      // recalculation whether the old winner had won or lost in this match.
      winnerId: slotChanged ? null : nextMatch.winnerId,
    };

    nextRound.matches[nextMatchIdx] = updatedNextMatch;
    incoming = getMatchWinnerParticipant(updatedNextMatch);
    currRoundIdx = nextRoundIdx;
    currMatchIdx = nextMatchIdx;
  }

  const finalRound = nextRounds[nextRounds.length - 1];
  const finalMatch = finalRound?.matches[0];
  const champion = finalMatch ? getMatchWinnerParticipant(finalMatch) : null;
  const updatedAt = options?.now ? options.now() : new Date().toISOString();

  return {
    ok: true,
    data: {
      ...bracket,
      rounds: nextRounds,
      champion,
      updatedAt,
    },
  };
}

export function setMatchWinner(
  bracket: BracketState,
  matchId: string,
  winnerId: string,
  options?: UpdateWinnerOptions,
): BracketOperationResult {
  return applyMatchWinnerUpdate(bracket, matchId, winnerId, options);
}

export function clearMatchWinner(
  bracket: BracketState,
  matchId: string,
  options?: UpdateWinnerOptions,
): BracketOperationResult {
  return applyMatchWinnerUpdate(bracket, matchId, null, options);
}

export function toggleMatchWinner(
  bracket: BracketState,
  matchId: string,
  participantId: string,
  options?: UpdateWinnerOptions,
): BracketOperationResult {
  const location = findMatchLocation(bracket, matchId);
  if (!location) {
    return {
      ok: false,
      message: 'Không tìm thấy trận đấu trong bảng đấu.',
    };
  }

  const match = bracket.rounds[location.roundIndex]?.matches[location.matchIndex];
  if (!match) {
    return {
      ok: false,
      message: 'Không tìm thấy trận đấu trong bảng đấu.',
    };
  }

  if (match.isBye) {
    return {
      ok: false,
      message: 'Trận miễn đấu (Bye) tự động đi tiếp, không thể thay đổi kết quả.',
    };
  }

  if (match.winnerId === participantId) {
    return clearMatchWinner(bracket, matchId, options);
  }

  return setMatchWinner(bracket, matchId, participantId, options);
}
