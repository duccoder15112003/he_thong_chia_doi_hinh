import { type FormEvent, useMemo, useState } from 'react';
import { useImperativeAlertDialog } from '@astryxdesign/core/AlertDialog';
import { Avatar } from '@astryxdesign/core/Avatar';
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
import { List, ListItem } from '@astryxdesign/core/List';
import { Selector, type SelectorOptionData } from '@astryxdesign/core/Selector';
import { Text } from '@astryxdesign/core/Text';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';
import { VStack } from '@astryxdesign/core/VStack';
import { TrashIcon, UsersIcon } from '../../components/icons.tsx';
import type { AppError } from '../../lib/errors.ts';
import { formatAnnouncementTime } from '../../lib/text.ts';
import type { OnlineUser } from '../room/types.ts';
import { MAX_TEAM_COUNT, MIN_TEAM_COUNT } from './schemas.ts';
import { getTeamsAnnouncementText } from './teamsUi.ts';
import type { ParsedTeamsStateResult, TeamsState } from './types.ts';

export interface TeamsPanelProps {
  readonly parsedTeams: ParsedTeamsStateResult;
  readonly onlineUsers: readonly OnlineUser[];
  readonly roomHostId: string;
  readonly isHost: boolean;
  readonly isSaving: boolean;
  readonly mutationError: AppError | null;
  readonly onSplitTeams: (teamCount: number) => Promise<boolean>;
  readonly onClearTeams: () => Promise<boolean>;
  readonly onClearMutationError: () => void;
}

const TEAM_COUNT_OPTIONS: SelectorOptionData[] = Array.from(
  { length: MAX_TEAM_COUNT - MIN_TEAM_COUNT + 1 },
  (_, index) => {
    const count = MIN_TEAM_COUNT + index;
    return {
      value: String(count),
      label: `${count} team`,
    };
  },
);

const TEAM_BADGE_VARIANTS: readonly BadgeVariant[] = [
  'blue',
  'teal',
  'purple',
  'orange',
  'green',
  'cyan',
  'pink',
  'yellow',
];

function getTeamBadgeVariant(teamIndex: number): BadgeVariant {
  return (
    TEAM_BADGE_VARIANTS[teamIndex % TEAM_BADGE_VARIANTS.length] ?? 'neutral'
  );
}

function TeamsGrid({
  teamsState,
  roomHostId,
  onlineUsers,
}: {
  readonly teamsState: TeamsState;
  readonly roomHostId: string;
  readonly onlineUsers: readonly OnlineUser[];
}) {
  const hostUserIds = useMemo(() => {
    const ids = new Set<string>([roomHostId]);
    for (const user of onlineUsers) {
      if (user.isHost) {
        ids.add(user.userId);
      }
    }
    return ids;
  }, [onlineUsers, roomHostId]);

  const totalMembers = teamsState.teams.reduce(
    (sum, team) => sum + team.members.length,
    0,
  );
  const updatedTime = formatAnnouncementTime(teamsState.createdAt);

  return (
    <VStack gap={3} width="100%">
      <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
        <Text type="supporting" color="secondary" hasTabularNumbers>
          Đã chia {totalMembers} thành viên vào {teamsState.teamCount} team
        </Text>
        {updatedTime ? (
          <Text type="supporting" color="secondary" hasTabularNumbers>
            Cập nhật lúc {updatedTime}
          </Text>
        ) : null}
      </HStack>

      <Grid
        columns={{ minWidth: 240, max: 4, repeat: 'fit' }}
        gap={3}
        width="100%"
      >
        {teamsState.teams.map((team, teamIndex) => (
          <Card key={team.id} padding={4} width="100%">
            <VStack gap={3} width="100%">
              <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                <Heading level={3}>{team.name}</Heading>
                <Badge
                  variant={getTeamBadgeVariant(teamIndex)}
                  label={`${team.members.length} thành viên`}
                />
              </HStack>

              <List density="compact" hasDividers edge="flush">
                {team.members.map((member) => {
                  const isMemberHost = hostUserIds.has(member.userId);
                  return (
                    <ListItem
                      key={member.userId}
                      itemKey={member.userId}
                      startContent={
                        <Avatar
                          name={member.nickname}
                          size="sm"
                          tooltip={false}
                        />
                      }
                      label={member.nickname}
                      endContent={
                        isMemberHost ? (
                          <Badge variant="blue" label="Chủ phòng" />
                        ) : undefined
                      }
                    />
                  );
                })}
              </List>
            </VStack>
          </Card>
        ))}
      </Grid>
    </VStack>
  );
}

export function TeamsPanel({
  parsedTeams,
  onlineUsers,
  roomHostId,
  isHost,
  isSaving,
  mutationError,
  onSplitTeams,
  onClearTeams,
  onClearMutationError,
}: TeamsPanelProps) {
  const [selectedTeamCount, setSelectedTeamCount] = useState<number>(2);
  const clearAlert = useImperativeAlertDialog();

  const hasEnoughUsers = onlineUsers.length >= selectedTeamCount;
  const hasSavedTeams = parsedTeams.status === 'ok';
  const announcement = getTeamsAnnouncementText(parsedTeams);

  const handleTeamCountChange = (nextValue: string) => {
    const parsed = Number.parseInt(nextValue, 10);
    if (
      Number.isInteger(parsed) &&
      parsed >= MIN_TEAM_COUNT &&
      parsed <= MAX_TEAM_COUNT
    ) {
      setSelectedTeamCount(parsed);
    }
  };

  const handleSplitSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isHost || isSaving || !hasEnoughUsers) {
      return;
    }
    await onSplitTeams(selectedTeamCount);
  };

  const handleRequestClear = () => {
    clearAlert.show({
      title: 'Xóa kết quả chia team?',
      description:
        'Kết quả chia team hiện tại của phòng sẽ bị xóa cho mọi thành viên.',
      actionLabel: 'Xóa kết quả',
      cancelLabel: 'Hủy',
      actionVariant: 'destructive',
      onAction: async () => {
        try {
          await onClearTeams();
        } finally {
          clearAlert.hide();
        }
      },
    });
  };

  return (
    <VStack gap={4} width="100%">
      {clearAlert.element}

      <VisuallyHidden as="div" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </VisuallyHidden>

      <Heading level={2}>Chia team ngẫu nhiên</Heading>

      {isHost ? (
        <Card padding={4} width="100%">
          <form onSubmit={handleSplitSubmit} noValidate>
            <FormLayout direction="vertical">
              <Selector
                label="Số lượng team"
                options={TEAM_COUNT_OPTIONS}
                value={String(selectedTeamCount)}
                onChange={handleTeamCountChange}
                presentation="adaptive"
                width="100%"
                size="lg"
                isDisabled={isSaving}
                description={`Đang có ${onlineUsers.length} người online trong phòng (hỗ trợ ${MIN_TEAM_COUNT}–${MAX_TEAM_COUNT} team).`}
              />

              {!hasEnoughUsers ? (
                <Banner
                  status="warning"
                  title="Chưa đủ người online để chia team"
                  description={`Cần tối thiểu ${selectedTeamCount} người đang online để chia thành ${selectedTeamCount} team (hiện có ${onlineUsers.length} người).`}
                  container="card"
                  role="status"
                />
              ) : null}

              <HStack gap={2} wrap="wrap">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  icon={<Icon icon={UsersIcon} />}
                  label={hasSavedTeams ? 'Chia lại team' : 'Chia team ngẫu nhiên'}
                  isLoading={isSaving}
                  isDisabled={isSaving || !hasEnoughUsers}
                />
                {hasSavedTeams ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    icon={<Icon icon={TrashIcon} />}
                    label="Xóa kết quả"
                    isDisabled={isSaving}
                    onClick={handleRequestClear}
                  />
                ) : null}
              </HStack>
            </FormLayout>
          </form>
        </Card>
      ) : (
        <Banner
          status="info"
          title="Chế độ xem"
          description="Chỉ chủ phòng mới có quyền chia team. Kết quả chia team sẽ hiển thị tự động cho cả phòng."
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

      {parsedTeams.status === 'malformed' ? (
        <Banner
          status="error"
          title="Dữ liệu chia team không hợp lệ"
          description={
            isHost
              ? 'Dữ liệu team lưu trên phòng bị sai định dạng. Hãy bấm Chia team ngẫu nhiên hoặc Xóa kết quả để tạo mới.'
              : 'Dữ liệu team lưu trên phòng bị sai định dạng. Hãy nhờ chủ phòng chia lại team.'
          }
          container="card"
          role="alert"
        />
      ) : parsedTeams.status === 'empty' ? (
        <EmptyState
          title="Chưa có kết quả chia team"
          description={
            isHost
              ? 'Chọn số lượng team (2–8) và bấm "Chia team ngẫu nhiên" để phân chia người đang online.'
              : 'Chủ phòng chưa chia team. Kết quả sẽ tự động hiện ở đây ngay khi chủ phòng thực hiện.'
          }
          icon={<Icon icon={UsersIcon} />}
          isCompact
          headingLevel={3}
        />
      ) : (
        <TeamsGrid
          teamsState={parsedTeams.data}
          roomHostId={roomHostId}
          onlineUsers={onlineUsers}
        />
      )}
    </VStack>
  );
}
