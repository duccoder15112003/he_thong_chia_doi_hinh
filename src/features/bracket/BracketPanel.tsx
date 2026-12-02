import { useMemo, useState } from 'react';
import { useImperativeAlertDialog } from '@astryxdesign/core/AlertDialog';
import { Badge, type BadgeVariant } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Icon } from '@astryxdesign/core/Icon';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Text } from '@astryxdesign/core/Text';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';
import { VStack } from '@astryxdesign/core/VStack';
import { TrashIcon, TrophyIcon } from '../../components/icons.tsx';
import type { AppError } from '../../lib/errors.ts';
import { formatAnnouncementTime } from '../../lib/text.ts';
import type { OnlineUser } from '../room/types.ts';
import type { ParsedTeamsStateResult } from '../teams/types.ts';
import {
  toOnlineBracketParticipants,
  toTeamBracketParticipants,
} from './bracketEngine.ts';
import {
  getBracketAnnouncementText,
  getBracketMatchStatus,
  getBracketSlotLabel,
} from './bracketUi.ts';
import {
  MAX_BRACKET_PARTICIPANTS,
  MIN_BRACKET_PARTICIPANTS,
} from './schemas.ts';
import type {
  BracketMatch,
  BracketMatchStatus,
  BracketMode,
  BracketParticipant,
  BracketState,
  MatchSlotSide,
  ParsedBracketStateResult,
} from './types.ts';

export interface BracketPanelProps {
  readonly parsedBracket: ParsedBracketStateResult;
  readonly parsedTeams: ParsedTeamsStateResult;
  readonly onlineUsers: readonly OnlineUser[];
  readonly isHost: boolean;
  readonly isSaving: boolean;
  readonly mutationError: AppError | null;
  readonly onGenerateBracket: (mode: BracketMode) => Promise<boolean>;
  readonly onToggleWinner: (
    matchId: string,
    participantId: string,
  ) => Promise<boolean>;
  readonly onClearBracket: () => Promise<boolean>;
  readonly onClearMutationError: () => void;
}

const MATCH_STATUS_META: Readonly<
  Record<
    BracketMatchStatus,
    { readonly variant: BadgeVariant; readonly label: string }
  >
> = {
  bye: { variant: 'info', label: 'Miễn đấu' },
  completed: { variant: 'success', label: 'Đã chọn thắng' },
  ready: { variant: 'blue', label: 'Sẵn sàng' },
  pending: { variant: 'neutral', label: 'Chờ vòng trước' },
};

function getModeLabel(mode: BracketMode): string {
  return mode === 'teams' ? 'Theo team' : 'Theo người online';
}

function MatchSlotRow({
  match,
  side,
  participant,
  isHost,
  isSaving,
  onToggleWinner,
}: {
  readonly match: BracketMatch;
  readonly side: MatchSlotSide;
  readonly participant: BracketParticipant | null;
  readonly isHost: boolean;
  readonly isSaving: boolean;
  readonly onToggleWinner: (
    matchId: string,
    participantId: string,
  ) => Promise<boolean>;
}) {
  const canPickWinner =
    isHost &&
    !match.isBye &&
    match.participantA !== null &&
    match.participantB !== null &&
    participant !== null;

  const isWinner =
    participant !== null &&
    match.winnerId !== null &&
    match.winnerId === participant.id;

  if (canPickWinner && participant) {
    return (
      <Button
        type="button"
        width="100%"
        size="lg"
        variant={isWinner ? 'primary' : 'secondary'}
        aria-pressed={isWinner}
        isDisabled={isSaving}
        icon={isWinner ? <Icon icon="check" /> : undefined}
        label={participant.label}
        endContent={
          isWinner ? <Badge variant="success" label="Thắng" /> : undefined
        }
        onClick={() => {
          void onToggleWinner(match.id, participant.id);
        }}
      />
    );
  }

  const slotLabel = getBracketSlotLabel(participant, match, side);

  return (
    <Card variant={isWinner ? 'teal' : 'muted'} padding={2} width="100%">
      <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
        <Text
          type={participant ? 'body' : 'supporting'}
          color={participant ? 'primary' : 'secondary'}
        >
          {slotLabel}
        </Text>
        {isWinner ? (
          <Badge
            variant={match.isBye ? 'info' : 'success'}
            label={match.isBye ? 'Miễn đấu' : 'Thắng'}
          />
        ) : null}
      </HStack>
    </Card>
  );
}

function BracketTreeView({
  bracket,
  isHost,
  isSaving,
  onToggleWinner,
}: {
  readonly bracket: BracketState;
  readonly isHost: boolean;
  readonly isSaving: boolean;
  readonly onToggleWinner: (
    matchId: string,
    participantId: string,
  ) => Promise<boolean>;
}) {
  const updatedTime = formatAnnouncementTime(bracket.updatedAt);

  return (
    <VStack gap={4} width="100%">
      <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Badge variant="blue" label={getModeLabel(bracket.mode)} />
          <Text type="supporting" color="secondary" hasTabularNumbers>
            {bracket.participantCount} đội/người · {bracket.rounds.length} vòng
            {bracket.byeCount > 0
              ? ` · ${bracket.byeCount} lượt miễn đấu`
              : ''}
          </Text>
        </HStack>
        {updatedTime ? (
          <Text type="supporting" color="secondary" hasTabularNumbers>
            Cập nhật lúc {updatedTime}
          </Text>
        ) : null}
      </HStack>

      {bracket.champion ? (
        <Card variant="teal" padding={4} width="100%">
          <VStack gap={2} width="100%">
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Icon icon={TrophyIcon} />
              <Badge variant="success" label="Nhà vô địch" />
            </HStack>
            <Heading level={3}>{bracket.champion.label}</Heading>
          </VStack>
        </Card>
      ) : null}

      <VStack gap={4} width="100%">
        {bracket.rounds.map((round) => {
          const roundHeadingId = `bracket-round-${round.roundIndex}`;
          return (
            <VStack
              key={round.roundIndex}
              as="section"
              aria-labelledby={roundHeadingId}
              gap={3}
              width="100%"
            >
              <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                <Heading level={3} id={roundHeadingId}>
                  {round.name}
                </Heading>
                <Badge
                  variant="neutral"
                  label={`${round.matches.length} trận`}
                />
              </HStack>

              <Grid
                columns={{ minWidth: 280, max: 2, repeat: 'fit' }}
                gap={3}
                width="100%"
              >
                {round.matches.map((match) => {
                  const status = getBracketMatchStatus(match);
                  const statusMeta = MATCH_STATUS_META[status];
                  const matchTitle =
                    round.matches.length === 1
                      ? 'Chung kết'
                      : `Trận ${match.matchIndex + 1}`;

                  return (
                    <Card key={match.id} padding={3} width="100%">
                      <VStack gap={3} width="100%">
                        <HStack
                          gap={2}
                          hAlign="between"
                          vAlign="center"
                          wrap="wrap"
                        >
                          <Text type="label" color="primary">
                            {matchTitle}
                          </Text>
                          <Badge
                            variant={statusMeta.variant}
                            label={statusMeta.label}
                          />
                        </HStack>

                        <VStack gap={2} width="100%">
                          <MatchSlotRow
                            match={match}
                            side="A"
                            participant={match.participantA}
                            isHost={isHost}
                            isSaving={isSaving}
                            onToggleWinner={onToggleWinner}
                          />
                          <MatchSlotRow
                            match={match}
                            side="B"
                            participant={match.participantB}
                            isHost={isHost}
                            isSaving={isSaving}
                            onToggleWinner={onToggleWinner}
                          />
                        </VStack>
                      </VStack>
                    </Card>
                  );
                })}
              </Grid>
            </VStack>
          );
        })}
      </VStack>
    </VStack>
  );
}

export function BracketPanel({
  parsedBracket,
  parsedTeams,
  onlineUsers,
  isHost,
  isSaving,
  mutationError,
  onGenerateBracket,
  onToggleWinner,
  onClearBracket,
  onClearMutationError,
}: BracketPanelProps) {
  const [mode, setMode] = useState<BracketMode>('teams');
  const confirmAlert = useImperativeAlertDialog();

  const teamParticipants = useMemo(
    () => toTeamBracketParticipants(parsedTeams),
    [parsedTeams],
  );
  const onlineParticipants = useMemo(
    () => toOnlineBracketParticipants(onlineUsers),
    [onlineUsers],
  );

  const canGenerate =
    mode === 'teams'
      ? parsedTeams.status === 'ok' &&
        teamParticipants.length >= MIN_BRACKET_PARTICIPANTS &&
        teamParticipants.length <= MAX_BRACKET_PARTICIPANTS
      : onlineParticipants.length >= MIN_BRACKET_PARTICIPANTS &&
        onlineParticipants.length <= MAX_BRACKET_PARTICIPANTS;

  const hasSavedBracket = parsedBracket.status === 'ok';
  const announcement = getBracketAnnouncementText(parsedBracket);

  const handleModeChange = (nextValue: string) => {
    if (nextValue === 'teams' || nextValue === 'online') {
      setMode(nextValue);
    }
  };

  const handleRequestGenerate = () => {
    if (!isHost || isSaving || !canGenerate) {
      return;
    }

    if (!hasSavedBracket) {
      void onGenerateBracket(mode);
      return;
    }

    confirmAlert.show({
      title: 'Tạo lại bảng đấu?',
      description:
        'Bảng đấu và toàn bộ kết quả các trận hiện tại sẽ bị thay thế bằng lượt bốc thăm mới.',
      actionLabel: 'Tạo lại bảng đấu',
      cancelLabel: 'Hủy',
      actionVariant: 'destructive',
      onAction: async () => {
        try {
          await onGenerateBracket(mode);
        } finally {
          confirmAlert.hide();
        }
      },
    });
  };

  const handleRequestClear = () => {
    confirmAlert.show({
      title: 'Xóa bảng đấu hiện tại?',
      description:
        'Toàn bộ nhánh đấu và kết quả của phòng sẽ bị xóa cho mọi thành viên.',
      actionLabel: 'Xóa bảng đấu',
      cancelLabel: 'Hủy',
      actionVariant: 'destructive',
      onAction: async () => {
        try {
          await onClearBracket();
        } finally {
          confirmAlert.hide();
        }
      },
    });
  };

  return (
    <VStack gap={4} width="100%">
      {confirmAlert.element}

      <VisuallyHidden as="div" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </VisuallyHidden>

      <Heading level={2}>Bảng đấu loại trực tiếp</Heading>

      {isHost ? (
        <Card padding={4} width="100%">
          <FormLayout direction="vertical">
            <VStack gap={2} width="100%">
              <Text type="label" color="primary">
                Nguồn thí sinh
              </Text>
              <SegmentedControl
                label="Nguồn thí sinh"
                value={mode}
                onChange={handleModeChange}
                layout="fill"
                size="md"
                isDisabled={isSaving}
              >
                <SegmentedControlItem value="teams" label="Theo team" />
                <SegmentedControlItem
                  value="online"
                  label="Người đang online"
                />
              </SegmentedControl>
            </VStack>

            {mode === 'teams' ? (
              parsedTeams.status === 'empty' ? (
                <Banner
                  status="warning"
                  title="Chưa có danh sách team"
                  description="Hãy vào tab Chia team để chia và lưu team trước, hoặc chọn nguồn Người đang online."
                  container="card"
                  role="status"
                />
              ) : parsedTeams.status === 'malformed' ? (
                <Banner
                  status="error"
                  title="Dữ liệu team không hợp lệ"
                  description="Danh sách team lưu trên phòng bị lỗi định dạng. Hãy vào tab Chia team để chia lại hoặc chuyển sang nguồn Người đang online."
                  container="card"
                  role="alert"
                />
              ) : teamParticipants.length < MIN_BRACKET_PARTICIPANTS ? (
                <Banner
                  status="warning"
                  title="Chưa đủ team để tạo bảng đấu"
                  description={`Cần tối thiểu ${MIN_BRACKET_PARTICIPANTS} team hợp lệ để tạo bảng đấu.`}
                  container="card"
                  role="status"
                />
              ) : (
                <Text type="supporting" color="secondary">
                  Sẽ bốc thăm cặp đấu từ {teamParticipants.length} team đã lưu.
                </Text>
              )
            ) : onlineParticipants.length < MIN_BRACKET_PARTICIPANTS ? (
              <Banner
                status="warning"
                title="Chưa đủ người online"
                description={`Cần tối thiểu ${MIN_BRACKET_PARTICIPANTS} người đang online để tạo bảng đấu (hiện có ${onlineParticipants.length} người).`}
                container="card"
                role="status"
              />
            ) : onlineParticipants.length > MAX_BRACKET_PARTICIPANTS ? (
              <Banner
                status="warning"
                title="Vượt quá giới hạn người chơi"
                description={`Bảng đấu hỗ trợ tối đa ${MAX_BRACKET_PARTICIPANTS} người tham gia (hiện có ${onlineParticipants.length} người).`}
                container="card"
                role="status"
              />
            ) : (
              <Text type="supporting" color="secondary">
                Sẽ bốc thăm cặp đấu từ {onlineParticipants.length} người đang
                online.
              </Text>
            )}

            <HStack gap={2} wrap="wrap">
              <Button
                type="button"
                variant="primary"
                size="lg"
                icon={<Icon icon={TrophyIcon} />}
                label={hasSavedBracket ? 'Tạo lại bảng đấu' : 'Tạo bảng đấu'}
                isLoading={isSaving}
                isDisabled={isSaving || !canGenerate}
                onClick={handleRequestGenerate}
              />
              {hasSavedBracket ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  icon={<Icon icon={TrashIcon} />}
                  label="Xóa bảng đấu"
                  isDisabled={isSaving}
                  onClick={handleRequestClear}
                />
              ) : null}
            </HStack>
          </FormLayout>
        </Card>
      ) : (
        <Banner
          status="info"
          title="Chế độ xem"
          description="Chỉ chủ phòng mới có quyền tạo bảng đấu và chọn bên thắng. Kết quả được đồng bộ tự động cho cả phòng."
          container="card"
          role="status"
        />
      )}

      {mutationError ? (
        <Banner
          status="error"
          title={mutationError.title}
          description={`${mutationError.message} ${mutationError.actionHint}`}
          container="card"
          role="alert"
          isDismissable
          onDismiss={onClearMutationError}
        />
      ) : null}

      {parsedBracket.status === 'malformed' ? (
        <Banner
          status="error"
          title="Dữ liệu bảng đấu không hợp lệ"
          description={
            isHost
              ? 'Dữ liệu bảng đấu lưu trên phòng bị sai định dạng. Hãy bấm Tạo bảng đấu hoặc Xóa bảng đấu để tạo mới.'
              : 'Dữ liệu bảng đấu lưu trên phòng bị sai định dạng. Hãy nhờ chủ phòng tạo lại bảng đấu.'
          }
          container="card"
          role="alert"
        />
      ) : parsedBracket.status === 'empty' ? (
        <EmptyState
          title="Chưa có bảng đấu loại trực tiếp"
          description={
            isHost
              ? 'Chọn nguồn Theo team hoặc Người đang online rồi bấm "Tạo bảng đấu" để bốc thăm cặp đấu cho cả phòng.'
              : 'Chủ phòng chưa tạo bảng đấu. Nhánh đấu và kết quả từng vòng sẽ tự động hiện tại đây.'
          }
          icon={<Icon icon={TrophyIcon} />}
          isCompact
          headingLevel={3}
        />
      ) : (
        <BracketTreeView
          bracket={parsedBracket.data}
          isHost={isHost}
          isSaving={isSaving}
          onToggleWinner={onToggleWinner}
        />
      )}
    </VStack>
  );
}
