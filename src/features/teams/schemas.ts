import { z } from 'zod';
import type { Json } from '../../lib/database.types.ts';
import { stripLoneSurrogates } from '../../lib/text.ts';
import type { ParsedTeamsStateResult, TeamsState } from './types.ts';

export const MIN_TEAM_COUNT = 2;
export const MAX_TEAM_COUNT = 8;
export const TEAM_MEMBER_NICKNAME_MAX = 60;

export const teamCountSchema = z
  .number({ error: 'Số lượng team phải là số nguyên.' })
  .int('Số lượng team phải là số nguyên.')
  .min(MIN_TEAM_COUNT, `Cần chọn ít nhất ${MIN_TEAM_COUNT} team.`)
  .max(MAX_TEAM_COUNT, `Chỉ hỗ trợ tối đa ${MAX_TEAM_COUNT} team.`);

export const teamMemberSchema = z.object({
  userId: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(128)),
  nickname: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(TEAM_MEMBER_NICKNAME_MAX)),
});

export const teamSchema = z.object({
  id: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(32)),
  name: z
    .string()
    .transform(stripLoneSurrogates)
    .pipe(z.string().trim().min(1).max(40)),
  members: z.array(teamMemberSchema).min(1),
});

export const teamsStateSchema = z
  .object({
    version: z.literal(1).default(1),
    teamCount: teamCountSchema,
    createdAt: z
      .string()
      .transform(stripLoneSurrogates)
      .pipe(z.string().trim().min(1)),
    teams: z.array(teamSchema).min(MIN_TEAM_COUNT).max(MAX_TEAM_COUNT),
  })
  .refine((val) => val.teams.length === val.teamCount, {
    message: 'Số lượng team không khớp với danh sách team.',
    path: ['teams'],
  });

export function parseTeamsState(raw: unknown): ParsedTeamsStateResult {
  if (raw === null || raw === undefined) {
    return { status: 'empty', data: null };
  }

  const parsed = teamsStateSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: 'malformed', data: null };
  }

  return { status: 'ok', data: parsed.data };
}

export function toTeamsJson(state: TeamsState): Json {
  return {
    version: state.version,
    teamCount: state.teamCount,
    createdAt: state.createdAt,
    teams: state.teams.map((team) => ({
      id: team.id,
      name: team.name,
      members: team.members.map((member) => ({
        userId: member.userId,
        nickname: member.nickname,
      })),
    })),
  };
}
