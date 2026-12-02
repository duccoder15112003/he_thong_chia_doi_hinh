import { type FormEvent, useMemo, useState } from 'react';
import { useImperativeAlertDialog } from '@astryxdesign/core/AlertDialog';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { Icon } from '@astryxdesign/core/Icon';
import { List, ListItem } from '@astryxdesign/core/List';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Switch } from '@astryxdesign/core/Switch';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';
import { VStack } from '@astryxdesign/core/VStack';
import { ShuffleIcon, TrashIcon } from '../../components/icons.tsx';
import type { AppError } from '../../lib/errors.ts';
import { formatAnnouncementTime } from '../../lib/text.ts';
import type { OnlineUser } from '../room/types.ts';
import { toRoomDrawEntries } from './drawEngine.ts';
import {
  deriveCustomDrawValidation,
  getDrawAnnouncementText,
} from './drawUi.ts';
import {
  DRAW_MAX_ITEMS,
  DRAW_MIN_ITEMS_ORDER,
  parseCustomDrawList,
} from './schemas.ts';
import type {
  DrawMode,
  DrawResult,
  DrawSource,
  ParsedDrawLastResult,
  RunRoomDrawInput,
} from './types.ts';

export interface DrawPanelProps {
  readonly parsedLastDraw: ParsedDrawLastResult;
  readonly onlineUsers: readonly OnlineUser[];
  readonly isHost: boolean;
  readonly isSaving: boolean;
  readonly mutationError: AppError | null;
  readonly onRunDraw: (input: RunRoomDrawInput) => Promise<boolean>;
  readonly onClearDraw: () => Promise<boolean>;
  readonly onClearMutationError: () => void;
}

function getSourceLabel(source: DrawSource): string {
  return source === 'room' ? 'Người trong phòng' : 'Danh sách tự nhập';
}

function DrawResultView({ result }: { readonly result: DrawResult }) {
  const updatedTime = formatAnnouncementTime(result.createdAt);

  if (result.kind === 'draw_one') {
    return (
      <Card variant="teal" padding={4} width="100%">
        <VStack gap={2} width="100%">
          <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
            <Badge variant="success" label="Kết quả bốc 1" />
            <Text type="supporting" color="secondary" hasTabularNumbers>
              Nguồn: {getSourceLabel(result.source)} ({result.candidateCount}{' '}
              mục){updatedTime ? ` · Lúc ${updatedTime}` : ''}
            </Text>
          </HStack>
          <Heading level={3}>{result.winner.label}</Heading>
        </VStack>
      </Card>
    );
  }

  return (
    <Card padding={4} width="100%">
      <VStack gap={3} width="100%">
        <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
          <Heading level={3}>Thứ tự ngẫu nhiên</Heading>
          <Badge variant="blue" label={`${result.items.length} mục`} />
        </HStack>
        <Text type="supporting" color="secondary" hasTabularNumbers>
          Nguồn: {getSourceLabel(result.source)}
          {updatedTime ? ` · Cập nhật lúc ${updatedTime}` : ''}
        </Text>
        <List listStyle="decimal" density="compact" hasDividers edge="flush">
          {result.items.map((item) => (
            <ListItem key={item.id} itemKey={item.id} label={item.label} />
          ))}
        </List>
      </VStack>
    </Card>
  );
}

export function DrawPanel({
  parsedLastDraw,
  onlineUsers,
  isHost,
  isSaving,
  mutationError,
  onRunDraw,
  onClearDraw,
  onClearMutationError,
}: DrawPanelProps) {
  const [mode, setMode] = useState<DrawMode>('draw_one');
  const [source, setSource] = useState<DrawSource>('room');
  const [customText, setCustomText] = useState('');
  const [deduplicate, setDeduplicate] = useState(false);
  const [hasBlurredCustom, setHasBlurredCustom] = useState(false);
  const [hasAttemptedCustomSubmit, setHasAttemptedCustomSubmit] =
    useState(false);
  const clearAlert = useImperativeAlertDialog();

  const roomEntries = useMemo(
    () => toRoomDrawEntries(onlineUsers),
    [onlineUsers],
  );
  const parsedCustom = useMemo(
    () => parseCustomDrawList(customText, { deduplicate }),
    [customText, deduplicate],
  );

  const minRequired = mode === 'shuffle_order' ? DRAW_MIN_ITEMS_ORDER : 1;
  const hasEnoughCandidates =
    source === 'room'
      ? roomEntries.length >= minRequired && roomEntries.length <= DRAW_MAX_ITEMS
      : parsedCustom.ok && parsedCustom.items.length >= minRequired;

  const handleModeChange = (nextValue: string) => {
    if (nextValue === 'draw_one' || nextValue === 'shuffle_order') {
      setMode(nextValue);
      setHasAttemptedCustomSubmit(false);
    }
  };

  const handleSourceChange = (nextValue: string) => {
    if (nextValue === 'room' || nextValue === 'custom') {
      setSource(nextValue);
      setHasAttemptedCustomSubmit(false);
    }
  };

  const handleCustomChange = (nextValue: string) => {
    setCustomText(nextValue);
    setHasAttemptedCustomSubmit(false);
  };

  const handleDeduplicateChange = (nextValue: boolean) => {
    setDeduplicate(nextValue);
    setHasAttemptedCustomSubmit(false);
  };

  const handleCustomBlur = () => {
    setHasBlurredCustom(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isHost || isSaving) {
      return;
    }

    if (source === 'custom') {
      if (
        !parsedCustom.ok ||
        (mode === 'shuffle_order' &&
          parsedCustom.items.length < DRAW_MIN_ITEMS_ORDER)
      ) {
        setHasAttemptedCustomSubmit(true);
        return;
      }
      setHasAttemptedCustomSubmit(false);
    }

    await onRunDraw({
      mode,
      source,
      customText,
      deduplicate,
    });
  };

  const handleRequestClear = () => {
    clearAlert.show({
      title: 'Xóa kết quả bốc thăm?',
      description:
        'Kết quả bốc thăm hiện tại của phòng sẽ bị xóa cho mọi thành viên.',
      actionLabel: 'Xóa kết quả',
      cancelLabel: 'Hủy',
      actionVariant: 'destructive',
      onAction: async () => {
        try {
          await onClearDraw();
        } finally {
          clearAlert.hide();
        }
      },
    });
  };

  const customValidation = deriveCustomDrawValidation({
    mode,
    customText,
    parsedCustom,
    hasBlurredCustom,
    hasAttemptedCustomSubmit,
  });

  const customStatus = customValidation.errorMessage
    ? { type: 'error' as const, message: customValidation.errorMessage }
    : undefined;

  const hasSavedDraw = parsedLastDraw.status === 'ok';
  const announcement = getDrawAnnouncementText(parsedLastDraw);

  return (
    <VStack gap={4} width="100%">
      {clearAlert.element}

      <VisuallyHidden as="div" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </VisuallyHidden>

      <Heading level={2}>Bốc thăm ngẫu nhiên</Heading>

      {isHost ? (
        <Card padding={4} width="100%">
          <form onSubmit={handleSubmit} noValidate>
            <FormLayout direction="vertical">
              <VStack gap={2} width="100%">
                <Text type="label" color="primary">
                  Chế độ bốc thăm
                </Text>
                <SegmentedControl
                  label="Chế độ bốc thăm"
                  value={mode}
                  onChange={handleModeChange}
                  layout="fill"
                  size="md"
                  isDisabled={isSaving}
                >
                  <SegmentedControlItem value="draw_one" label="Bốc 1" />
                  <SegmentedControlItem
                    value="shuffle_order"
                    label="Xáo thứ tự"
                  />
                </SegmentedControl>
              </VStack>

              <VStack gap={2} width="100%">
                <Text type="label" color="primary">
                  Nguồn danh sách
                </Text>
                <SegmentedControl
                  label="Nguồn danh sách"
                  value={source}
                  onChange={handleSourceChange}
                  layout="fill"
                  size="md"
                  isDisabled={isSaving}
                >
                  <SegmentedControlItem
                    value="room"
                    label="Người trong phòng"
                  />
                  <SegmentedControlItem
                    value="custom"
                    label="Danh sách tự nhập"
                  />
                </SegmentedControl>
              </VStack>

              {source === 'room' ? (
                <VStack gap={2} width="100%">
                  <Text type="supporting" color="secondary">
                    Đang lấy từ danh sách người đang online ({roomEntries.length}{' '}
                    người).
                  </Text>
                  {roomEntries.length < minRequired ? (
                    <Banner
                      status="warning"
                      title="Chưa đủ người để bốc thăm"
                      description={
                        mode === 'shuffle_order'
                          ? `Cần tối thiểu ${DRAW_MIN_ITEMS_ORDER} người đang online để xáo thứ tự (hiện có ${roomEntries.length} người).`
                          : 'Cần tối thiểu 1 người đang online để bốc thăm.'
                      }
                      container="card"
                      role="status"
                    />
                  ) : roomEntries.length > DRAW_MAX_ITEMS ? (
                    <Banner
                      status="warning"
                      title="Vượt quá giới hạn người trong phòng"
                      description={`Bốc thăm từ phòng hỗ trợ tối đa ${DRAW_MAX_ITEMS} người đang online (hiện có ${roomEntries.length} người). Hãy chuyển sang Danh sách tự nhập.`}
                      container="card"
                      role="status"
                    />
                  ) : null}
                </VStack>
              ) : (
                <VStack gap={3} width="100%">
                  <TextArea
                    label="Danh sách tự nhập"
                    value={customText}
                    onChange={handleCustomChange}
                    onBlur={handleCustomBlur}
                    placeholder={'VD:\nMinh\nLan\nHuy'}
                    description={customValidation.description}
                    rows={5}
                    width="100%"
                    hasSpellCheck={false}
                    isDisabled={isSaving}
                    status={customStatus}
                  />
                  <Switch
                    label="Lọc mục trùng lặp"
                    value={deduplicate}
                    onChange={handleDeduplicateChange}
                    isDisabled={isSaving}
                    description={
                      parsedCustom.ok && parsedCustom.duplicateCount > 0
                        ? `Phát hiện ${parsedCustom.duplicateCount} dòng trùng nội dung.`
                        : 'Bật để chỉ giữ lại mỗi mục duy nhất một lần.'
                    }
                  />
                </VStack>
              )}

              <HStack gap={2} wrap="wrap">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  icon={<Icon icon={ShuffleIcon} />}
                  label={mode === 'draw_one' ? 'Bốc 1 ngẫu nhiên' : 'Xáo thứ tự'}
                  isLoading={isSaving}
                  isDisabled={isSaving || !hasEnoughCandidates}
                />
                {hasSavedDraw ? (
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
          description="Chỉ chủ phòng mới có quyền bốc thăm. Kết quả sẽ tự động đồng bộ cho cả phòng."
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

      {parsedLastDraw.status === 'malformed' ? (
        <Banner
          status="error"
          title="Dữ liệu bốc thăm không hợp lệ"
          description={
            isHost
              ? 'Kết quả bốc thăm lưu trên phòng bị sai định dạng. Hãy bốc thăm lại hoặc xóa kết quả cũ.'
              : 'Kết quả bốc thăm lưu trên phòng bị sai định dạng. Hãy nhờ chủ phòng bốc thăm lại.'
          }
          container="card"
          role="alert"
        />
      ) : parsedLastDraw.status === 'empty' ||
        parsedLastDraw.status === 'other_feature' ? (
        <EmptyState
          title="Chưa có kết quả bốc thăm"
          description={
            isHost
              ? 'Chọn chế độ Bốc 1 hoặc Xáo thứ tự rồi bấm nút thực hiện để công bố kết quả cho cả phòng.'
              : 'Chủ phòng chưa thực hiện lượt bốc thăm nào. Kết quả mới nhất sẽ tự động hiển thị tại đây.'
          }
          icon={<Icon icon={ShuffleIcon} />}
          isCompact
          headingLevel={3}
        />
      ) : (
        <DrawResultView result={parsedLastDraw.data} />
      )}
    </VStack>
  );
}
