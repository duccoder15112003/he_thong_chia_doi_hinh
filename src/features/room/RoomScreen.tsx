import { useEffect, useRef, useState } from 'react';
import { Avatar, AvatarStatusDot } from '@astryxdesign/core/Avatar';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Center } from '@astryxdesign/core/Center';
import { Code } from '@astryxdesign/core/Code';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Icon } from '@astryxdesign/core/Icon';
import { List, ListItem } from '@astryxdesign/core/List';
import { Section } from '@astryxdesign/core/Section';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { StatusDot, type StatusDotVariant } from '@astryxdesign/core/StatusDot';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';
import { VStack } from '@astryxdesign/core/VStack';
import { EmptyStateView } from '../../components/EmptyStateView.tsx';
import { ErrorState } from '../../components/ErrorState.tsx';
import { ShuffleIcon, TrophyIcon, UsersIcon, DiceIcon } from '../../components/icons.tsx';
import { LoadingState } from '../../components/LoadingState.tsx';
import type { AppError } from '../../lib/errors.ts';
import { buildRoomPath } from '../../lib/router.ts';
import { BracketPanel } from '../bracket/BracketPanel.tsx';
import type { UseBracketResult } from '../bracket/types.ts';
import { DrawPanel } from '../draw/DrawPanel.tsx';
import type { UseDrawResult } from '../draw/types.ts';
import { GameDataPanel } from '../gamedata/GameDataPanel.tsx';
import type { UseGameDataResult } from '../gamedata/types.ts';
import { TeamsPanel } from '../teams/TeamsPanel.tsx';
import type { UseTeamsResult } from '../teams/types.ts';
import type { UseVoteResult } from '../vote/types.ts';
import { VotePanel } from '../vote/VotePanel.tsx';
import { getGameLabel } from './games.ts';
import { copyTextSafely } from './schemas.ts';
import type {
  OnlineUser,
  Room,
  RoomConnectionStatus,
} from './types.ts';

type RoomTabId = 'vote' | 'teams' | 'draw' | 'bracket' | 'gamedata';

interface RoomTabConfig {
  readonly id: RoomTabId;
  readonly label: string;
}

const ROOM_TABS: readonly RoomTabConfig[] = [
  { id: 'vote', label: 'Vote lịch chơi' },
  { id: 'teams', label: 'Chia team' },
  { id: 'draw', label: 'Bốc thăm' },
  { id: 'bracket', label: 'Bảng đấu' },
  { id: 'gamedata', label: 'Tướng & Đồ' },
];

const CONNECTION_STATUS_META: Readonly<
  Record<
    RoomConnectionStatus,
    {
      readonly variant: StatusDotVariant;
      readonly label: string;
      readonly text: string;
      readonly isPulsing: boolean;
    }
  >
> = {
  connected: {
    variant: 'success',
    label: 'Trực tuyến',
    text: 'Trực tuyến',
    isPulsing: true,
  },
  connecting: {
    variant: 'accent',
    label: 'Đang kết nối',
    text: 'Đang kết nối...',
    isPulsing: true,
  },
  reconnecting: {
    variant: 'warning',
    label: 'Đang kết nối lại',
    text: 'Đang kết nối lại...',
    isPulsing: true,
  },
  error: {
    variant: 'error',
    label: 'Lỗi kết nối',
    text: 'Mất kết nối',
    isPulsing: false,
  },
};

export interface RoomScreenProps {
  readonly code: string;
  readonly currentUserId: string;
  readonly room: Room | null;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  readonly onlineUsers: readonly OnlineUser[];
  readonly connectionStatus: RoomConnectionStatus;
  readonly vote: UseVoteResult;
  readonly teams: UseTeamsResult;
  readonly draw: UseDrawResult;
  readonly bracket: UseBracketResult;
  readonly gameData: UseGameDataResult;
  readonly onRetry: () => void;
  readonly onLeave: () => void;
}

function getInviteUrl(code: string): string {
  const path = buildRoomPath(code);
  if (typeof window === 'undefined') {
    return path;
  }
  return `${window.location.origin}${path}`;
}

export function RoomScreen({
  code,
  currentUserId,
  room,
  isLoading,
  error,
  onlineUsers,
  connectionStatus,
  vote,
  teams,
  draw,
  bracket,
  gameData,
  onRetry,
  onLeave,
}: RoomScreenProps) {
  const [activeTab, setActiveTab] = useState<RoomTabId>('vote');
  const [copied, setCopied] = useState(false);
  const [showManualCopy, setShowManualCopy] = useState(false);
  const copyResetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  if (isLoading && !room) {
    return <LoadingState showSkeleton label={`Đang tải phòng ${code}...`} />;
  }

  if (error && !room) {
    return (
      <ErrorState
        title={error.title}
        description={error.message}
        actionHint={error.actionHint}
        actionLabel="Thử lại"
        onAction={onRetry}
      />
    );
  }

  if (!room) {
    return (
      <Center axis="horizontal" padding={4}>
        <EmptyStateView
          title={`Không tìm thấy phòng ${code}`}
          description="Phòng không tồn tại hoặc mã mời đã bị thay đổi. Hãy kiểm tra lại mã 6 ký tự."
          actionLabel="Về trang chủ"
          onAction={onLeave}
          headingLevel={1}
        />
      </Center>
    );
  }

  const isHost = room.host === currentUserId;
  const inviteUrl = getInviteUrl(room.code);
  const statusMeta = CONNECTION_STATUS_META[connectionStatus];

  const handleCopyInviteLink = async () => {
    const ok = await copyTextSafely(inviteUrl);
    if (!ok) {
      setCopied(false);
      setShowManualCopy(true);
      return;
    }

    setShowManualCopy(false);
    setCopied(true);
    if (typeof window !== 'undefined') {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
      copyResetTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyResetTimerRef.current = null;
      }, 2500);
    }
  };

  const handleTabChange = (nextValue: string) => {
    const matched = ROOM_TABS.find((tab) => tab.id === nextValue);
    if (matched) {
      setActiveTab(matched.id);
    }
  };

  return (
    <Center axis="horizontal" padding={2}>
      <Section maxWidth={1040} width="100%" padding={2} variant="transparent">
        <VStack gap={4} width="100%">
          <Card padding={5} width="100%">
            <VStack gap={4}>
              <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
                <VStack gap={2} hAlign="start">
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <Heading level={1}>
                      Phòng <Code size="inherit">{room.code}</Code>
                    </Heading>
                    <Badge variant="purple" label={getGameLabel(room.game)} />
                    <Badge
                      variant={isHost ? 'blue' : 'neutral'}
                      label={isHost ? 'Chủ phòng' : 'Thành viên'}
                    />
                  </HStack>

                  <HStack
                    gap={2}
                    vAlign="center"
                    role="status"
                    aria-live="polite"
                  >
                    <StatusDot
                      variant={statusMeta.variant}
                      label={statusMeta.label}
                      isPulsing={statusMeta.isPulsing}
                    />
                    <Text type="supporting" color="secondary">
                      {statusMeta.text}
                    </Text>
                  </HStack>
                </VStack>

                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    icon={<Icon icon={copied ? 'checkDouble' : 'copy'} />}
                    label={copied ? 'Đã sao chép!' : 'Copy link mời'}
                    onClick={handleCopyInviteLink}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    icon={<Icon icon="chevronLeft" />}
                    label="Rời phòng"
                    onClick={onLeave}
                  />
                </HStack>
              </HStack>

              <VisuallyHidden role="status" aria-live="polite">
                {copied ? `Đã sao chép liên kết mời phòng ${room.code}.` : ''}
              </VisuallyHidden>

              {connectionStatus === 'reconnecting' ||
              connectionStatus === 'error' ? (
                <Banner
                  status="warning"
                  title="Kết nối thời gian thực tạm gián đoạn"
                  description="Hệ thống đang tự động kết nối lại và sẽ đồng bộ trạng thái mới nhất của phòng."
                  container="card"
                  role="status"
                />
              ) : null}

              {error ? (
                <Banner
                  status="error"
                  title={error.title}
                  description={`${error.message} ${error.actionHint}`}
                  container="card"
                  role="alert"
                  endContent={
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      label="Thử lại"
                      onClick={onRetry}
                    />
                  }
                />
              ) : null}

              {showManualCopy ? (
                <VStack gap={2}>
                  <Banner
                    status="warning"
                    title="Không thể tự động sao chép liên kết"
                    description="Trình duyệt đang chặn quyền clipboard. Hãy chọn và sao chép đường dẫn mời bên dưới."
                    container="card"
                    isDismissable
                    onDismiss={() => setShowManualCopy(false)}
                  />
                  <TextInput
                    label="Đường dẫn mời"
                    value={inviteUrl}
                    isReadOnly
                    hasAutoFocus
                    width="100%"
                  />
                </VStack>
              ) : null}
            </VStack>
          </Card>

          <Card padding={5} width="100%">
            <VStack as="section" aria-labelledby="online-users-heading" gap={3}>
              <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                <Heading level={2} id="online-users-heading">
                  Người đang online ({onlineUsers.length})
                </Heading>
                <Text type="supporting" color="secondary">
                  Cập nhật theo thời gian thực
                </Text>
              </HStack>

              {connectionStatus === 'connecting' &&
              onlineUsers.length === 0 ? (
                <VStack
                  gap={2}
                  aria-busy="true"
                  aria-label="Đang đồng bộ danh sách người đang online"
                >
                  <Skeleton width="60%" height={20} index={0} />
                  <Skeleton width="45%" height={20} index={1} />
                </VStack>
              ) : onlineUsers.length === 0 ? (
                <EmptyState
                  title="Chưa ghi nhận người chơi trực tuyến"
                  description="Đang đồng bộ danh sách Presence. Nếu mới mở phòng, trạng thái của bạn sẽ xuất hiện sau vài giây."
                  isCompact
                  headingLevel={3}
                />
              ) : (
                <List density="compact" hasDividers edge="flush">
                  {onlineUsers.map((member) => (
                    <ListItem
                      key={member.userId}
                      itemKey={member.userId}
                      startContent={
                        <Avatar
                          name={member.nickname}
                          size="sm"
                          tooltip={false}
                          status={
                            <AvatarStatusDot
                              variant="success"
                              label="Đang trực tuyến"
                            />
                          }
                        />
                      }
                      label={member.nickname}
                      endContent={
                        <HStack gap={1.5} vAlign="center">
                          {member.isHost ? (
                            <Badge variant="blue" label="Chủ phòng" />
                          ) : null}
                          {member.isSelf ? (
                            <Badge variant="teal" label="Bạn" />
                          ) : null}
                        </HStack>
                      }
                    />
                  ))}
                </List>
              )}
            </VStack>
          </Card>

          <Card padding={5} width="100%">
            <VStack gap={4}>
              <TabList
                value={activeTab}
                onChange={handleTabChange}
                role="tablist"
                aria-label="Chức năng phòng"
                hasDivider
                overflow="auto"
                size="lg"
              >
                {ROOM_TABS.map((tab) => {
                  const tabIcon =
                    tab.id === 'vote' ? (
                      <Icon icon="clock" />
                    ) : tab.id === 'teams' ? (
                      <Icon icon={UsersIcon} />
                    ) : tab.id === 'draw' ? (
                      <Icon icon={ShuffleIcon} />
                    ) : tab.id === 'bracket' ? (
                      <Icon icon={TrophyIcon} />
                    ) : tab.id === 'gamedata' ? (
                      <Icon icon={DiceIcon} />
                    ) : undefined;
                  return (
                    <Tab
                      key={tab.id}
                      id={`room-tab-${tab.id}`}
                      value={tab.id}
                      label={tab.label}
                      panelId={`room-panel-${tab.id}`}
                      icon={tabIcon}
                    />
                  );
                })}
              </TabList>

              {ROOM_TABS.map((tab) => {
                const isHidden = tab.id !== activeTab;
                return (
                  <section
                    key={tab.id}
                    role="tabpanel"
                    id={`room-panel-${tab.id}`}
                    aria-labelledby={`room-tab-${tab.id}`}
                    hidden={isHidden}
                  >
                    <VStack gap={3}>
                      {tab.id === 'vote' ? (
                        <VotePanel
                          slots={vote.slots}
                          isLoading={vote.isLoading}
                          error={vote.error}
                          mutationError={vote.mutationError}
                          isHost={isHost}
                          onlineCount={onlineUsers.length}
                          isAddingSlot={vote.isAddingSlot}
                          mutatingSlotIds={vote.mutatingSlotIds}
                          deletingSlotId={vote.deletingSlotId}
                          onRetry={() => {
                            void vote.retry();
                          }}
                          onClearMutationError={vote.clearMutationError}
                          onAddSlot={vote.addSlot}
                          onToggleVote={vote.toggleVote}
                          onDeleteSlot={vote.deleteSlot}
                        />
                      ) : tab.id === 'teams' ? (
                        <TeamsPanel
                          parsedTeams={teams.parsedTeams}
                          onlineUsers={onlineUsers}
                          roomHostId={room.host}
                          isHost={isHost}
                          isSaving={teams.isSaving}
                          mutationError={teams.mutationError}
                          onSplitTeams={teams.splitAndSaveTeams}
                          onClearTeams={teams.clearTeams}
                          onClearMutationError={teams.clearMutationError}
                        />
                      ) : tab.id === 'draw' ? (
                        <DrawPanel
                          parsedLastDraw={draw.parsedLastDraw}
                          onlineUsers={onlineUsers}
                          isHost={isHost}
                          isSaving={draw.isSaving}
                          mutationError={draw.mutationError}
                          onRunDraw={draw.runRoomDraw}
                          onClearDraw={draw.clearDraw}
                          onClearMutationError={draw.clearMutationError}
                        />
                      ) : tab.id === 'bracket' ? (
                        <BracketPanel
                          parsedBracket={bracket.parsedBracket}
                          parsedTeams={teams.parsedTeams}
                          onlineUsers={onlineUsers}
                          isHost={isHost}
                          isSaving={bracket.isSaving}
                          mutationError={bracket.mutationError}
                          onGenerateBracket={bracket.generateBracket}
                          onToggleWinner={bracket.toggleWinner}
                          onClearBracket={bracket.clearBracket}
                          onClearMutationError={bracket.clearMutationError}
                        />
                      ) : tab.id === 'gamedata' ? (
                        <GameDataPanel
                          roomGame={room.game}
                          isHost={isHost}
                          parsedRoomRandom={gameData.parsedRoomRandom}
                          localRandom={gameData.localRandom}
                          isSaving={gameData.isSaving}
                          mutationError={gameData.mutationError}
                          onRandomizeRoom={gameData.randomizeRoom}
                          onRandomizeLocal={gameData.randomizeLocal}
                          onClearRoomRandom={gameData.clearRoomRandom}
                          onClearLocalRandom={gameData.clearLocalRandom}
                          onClearMutationError={gameData.clearMutationError}
                        />
                      ) : null}
                    </VStack>
                  </section>
                );
              })}
            </VStack>
          </Card>
        </VStack>
      </Section>
    </Center>
  );
}
