import { type FormEvent, useState } from 'react';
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
import { IconButton } from '@astryxdesign/core/IconButton';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import { PlusIcon, TrashIcon } from '../../components/icons.tsx';
import type { AppError } from '../../lib/errors.ts';
import { countCodePoints, stripLoneSurrogates } from '../../lib/text.ts';
import {
  MAX_SLOTS_PER_ROOM,
  SLOT_LABEL_MAX,
  validateSlotLabel,
} from './schemas.ts';
import type { VoteSlot } from './types.ts';
import { computeSlotPercentage, summarizeSlots } from './voteProgress.ts';

export interface VotePanelProps {
  readonly slots: readonly VoteSlot[];
  readonly isLoading: boolean;
  readonly error: AppError | null;
  readonly mutationError: AppError | null;
  readonly isHost: boolean;
  readonly onlineCount: number;
  readonly isAddingSlot: boolean;
  readonly mutatingSlotIds: ReadonlySet<string>;
  readonly deletingSlotId: string | null;
  readonly onRetry: () => void;
  readonly onClearMutationError: () => void;
  readonly onAddSlot: (label: string) => Promise<boolean>;
  readonly onToggleVote: (slotId: string) => Promise<void>;
  readonly onDeleteSlot: (slotId: string) => Promise<boolean>;
}

interface AddSlotFormProps {
  readonly slotCount: number;
  readonly isAddingSlot: boolean;
  readonly onAddSlot: (label: string) => Promise<boolean>;
}

function AddSlotForm({ slotCount, isAddingSlot, onAddSlot }: AddSlotFormProps) {
  const [labelInput, setLabelInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);

  const isAtLimit = slotCount >= MAX_SLOTS_PER_ROOM;
  const trimmedLength = countCodePoints(
    stripLoneSurrogates(labelInput).trim(),
  );
  const isOverLength = trimmedLength > SLOT_LABEL_MAX;

  const handleLabelChange = (nextValue: string) => {
    setLabelInput(nextValue);
    if (inputError) {
      setInputError(null);
    }
  };

  const handleLabelBlur = () => {
    if (labelInput.trim().length === 0) {
      return;
    }
    const validation = validateSlotLabel(labelInput, slotCount);
    setInputError(validation.ok ? null : validation.message);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isAddingSlot || isAtLimit) {
      return;
    }

    const validation = validateSlotLabel(labelInput, slotCount);
    if (!validation.ok) {
      setInputError(validation.message);
      return;
    }

    setInputError(null);
    const added = await onAddSlot(validation.label);
    if (added) {
      setLabelInput('');
      setInputError(null);
    }
  };

  const fieldStatus = inputError
    ? { type: 'error' as const, message: inputError }
    : isOverLength
      ? {
          type: 'error' as const,
          message: `Khung giờ tối đa ${SLOT_LABEL_MAX} ký tự.`,
        }
      : undefined;

  return (
    <VStack gap={3}>
      {isAtLimit ? (
        <Banner
          status="warning"
          title="Đã đạt giới hạn khung giờ"
          description={`Đã đạt tối đa ${MAX_SLOTS_PER_ROOM} khung giờ cho phòng này.`}
          container="card"
          role="status"
        />
      ) : null}

      <form onSubmit={handleSubmit} noValidate>
        <FormLayout direction="vertical">
          <TextInput
            label="Thêm khung giờ mới"
            value={labelInput}
            onChange={handleLabelChange}
            onBlur={handleLabelBlur}
            htmlName="slotLabel"
            placeholder="VD: Tối thứ 6 - 20:00"
            description={`${trimmedLength}/${SLOT_LABEL_MAX} ký tự · Tối đa ${MAX_SLOTS_PER_ROOM} khung giờ (${slotCount}/${MAX_SLOTS_PER_ROOM})`}
            enterKeyHint="done"
            isRequired
            hasClear
            size="lg"
            width="100%"
            isDisabled={isAtLimit || isAddingSlot}
            disabledMessage={
              isAtLimit
                ? `Đã đạt tối đa ${MAX_SLOTS_PER_ROOM} khung giờ cho phòng này.`
                : undefined
            }
            status={fieldStatus}
          />
          <Button
            type="submit"
            variant="primary"
            size="lg"
            width="100%"
            icon={<Icon icon={PlusIcon} />}
            label="Thêm khung giờ"
            isLoading={isAddingSlot}
            isDisabled={isAtLimit || isOverLength}
          />
        </FormLayout>
      </form>
    </VStack>
  );
}

interface VoteSlotCardProps {
  readonly slot: VoteSlot;
  readonly maxVotes: number;
  readonly progressMax: number;
  readonly onlineCount: number;
  readonly isHost: boolean;
  readonly isMutating: boolean;
  readonly isDeleting: boolean;
  readonly onToggleVote: (slotId: string) => Promise<void>;
  readonly onRequestDelete: (slot: VoteSlot) => void;
}

function VoteSlotCard({
  slot,
  maxVotes,
  progressMax,
  onlineCount,
  isHost,
  isMutating,
  isDeleting,
  onToggleVote,
  onRequestDelete,
}: VoteSlotCardProps) {
  const isLeading = maxVotes > 0 && slot.n === maxVotes;
  const barVariant = isLeading
    ? 'success'
    : slot.votedByMe
      ? 'accent'
      : 'neutral';

  return (
    <li>
      <Card padding={4} width="100%">
        <VStack gap={3}>
          <HStack gap={2} hAlign="between" vAlign="start" wrap="wrap">
            <VStack gap={1}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Text type="large" weight="semibold" color="primary" as="span">
                  {slot.label}
                </Text>
                {slot.votedByMe ? (
                  <Badge variant="blue" label="Đã chọn" />
                ) : null}
                {isLeading ? (
                  <Badge variant="success" label="Nhiều phiếu nhất" />
                ) : null}
              </HStack>
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {slot.n} phiếu
              </Text>
            </VStack>

            {isHost ? (
              <IconButton
                variant="destructive"
                size="md"
                icon={<Icon icon={TrashIcon} />}
                label={`Xóa khung giờ ${slot.label}`}
                tooltip="Xóa khung giờ"
                isLoading={isDeleting}
                isDisabled={isDeleting}
                onClick={() => onRequestDelete(slot)}
              />
            ) : null}
          </HStack>

          <ProgressBar
            label={`Số phiếu cho khung giờ ${slot.label}`}
            isLabelHidden
            value={slot.n}
            max={progressMax}
            hasValueLabel
            formatValueLabel={(value) =>
              `${value} phiếu (${computeSlotPercentage(value, maxVotes, onlineCount)}%)`
            }
            variant={barVariant}
          />

          <HStack gap={2} hAlign="start" wrap="wrap">
            <Button
              type="button"
              variant={slot.votedByMe ? 'primary' : 'secondary'}
              size="md"
              aria-pressed={slot.votedByMe}
              icon={slot.votedByMe ? <Icon icon="check" /> : undefined}
              label={slot.votedByMe ? 'Đã vote (bấm để bỏ)' : 'Vote'}
              isLoading={isMutating}
              isDisabled={isMutating}
              onClick={() => {
                void onToggleVote(slot.id);
              }}
            />
          </HStack>
        </VStack>
      </Card>
    </li>
  );
}

export function VotePanel({
  slots,
  isLoading,
  error,
  mutationError,
  isHost,
  onlineCount,
  isAddingSlot,
  mutatingSlotIds,
  deletingSlotId,
  onRetry,
  onClearMutationError,
  onAddSlot,
  onToggleVote,
  onDeleteSlot,
}: VotePanelProps) {
  const deleteAlert = useImperativeAlertDialog();

  const summary = summarizeSlots(slots);
  const progressMax = Math.max(onlineCount, summary.maxVotes, 1);

  const handleRequestDelete = (slot: VoteSlot) => {
    deleteAlert.show({
      title: 'Xóa khung giờ?',
      description: `Khung giờ "${slot.label}" và toàn bộ phiếu bầu của khung giờ này sẽ bị xóa vĩnh viễn.`,
      actionLabel: 'Xóa khung giờ',
      cancelLabel: 'Hủy',
      actionVariant: 'destructive',
      onAction: async () => {
        try {
          await onDeleteSlot(slot.id);
        } finally {
          deleteAlert.hide();
        }
      },
    });
  };

  return (
    <VStack gap={4} width="100%">
      {deleteAlert.element}

      <Heading level={2}>Vote lịch chơi</Heading>

      <Banner
        status="info"
        title="Vote ẩn danh"
        description="Vote ẩn danh: mọi người chỉ thấy tổng số phiếu, không ai biết bạn đã chọn khung giờ nào."
        container="card"
        role="status"
      />

      <AddSlotForm
        slotCount={slots.length}
        isAddingSlot={isAddingSlot}
        onAddSlot={onAddSlot}
      />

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

      {isLoading && slots.length === 0 ? (
        <VStack
          gap={3}
          aria-busy="true"
          aria-label="Đang tải danh sách khung giờ"
        >
          {[0, 1, 2].map((index) => (
            <Card key={index} padding={4} width="100%">
              <VStack gap={3}>
                <Skeleton width="55%" height={20} index={index} />
                <Skeleton width="100%" height={8} index={index + 1} />
                <Skeleton width={140} height={36} index={index + 2} />
              </VStack>
            </Card>
          ))}
        </VStack>
      ) : error && slots.length === 0 ? (
        <Banner
          status="error"
          title={error.title}
          description={`${error.message} ${error.actionHint}`}
          container="card"
          role="alert"
          endContent={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              label="Thử lại"
              onClick={onRetry}
            />
          }
        />
      ) : (
        <VStack gap={3}>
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
                  variant="secondary"
                  size="sm"
                  label="Thử lại"
                  onClick={onRetry}
                />
              }
            />
          ) : null}

          {slots.length === 0 ? (
            <EmptyState
              title="Chưa có khung giờ nào"
              description="Hãy thêm khung giờ đầu tiên ở biểu mẫu phía trên để cả nhóm bắt đầu bình chọn."
              icon={<Icon icon="clock" />}
              isCompact
              headingLevel={3}
            />
          ) : (
            <VStack as="ul" gap={3}>
              {slots.map((slot) => (
                <VoteSlotCard
                  key={slot.id}
                  slot={slot}
                  maxVotes={summary.maxVotes}
                  progressMax={progressMax}
                  onlineCount={onlineCount}
                  isHost={isHost}
                  isMutating={mutatingSlotIds.has(slot.id)}
                  isDeleting={deletingSlotId === slot.id}
                  onToggleVote={onToggleVote}
                  onRequestDelete={handleRequestDelete}
                />
              ))}
            </VStack>
          )}
        </VStack>
      )}
    </VStack>
  );
}
