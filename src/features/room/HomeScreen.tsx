import { type FormEvent, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Center } from '@astryxdesign/core/Center';
import { Divider } from '@astryxdesign/core/Divider';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Grid } from '@astryxdesign/core/Grid';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { RadioList, RadioListItem } from '@astryxdesign/core/RadioList';
import { Section } from '@astryxdesign/core/Section';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import type { AppError } from '../../lib/errors.ts';
import { GAME_OPTIONS, isSupportedGameId } from './games.ts';
import { toRoomAppError } from './roomService.ts';
import { validateJoinRoomCode } from './schemas.ts';
import type { Room, SupportedGameId } from './types.ts';

export interface HomeScreenProps {
  readonly nickname: string;
  readonly onCreateRoom: (game: SupportedGameId) => Promise<Room>;
  readonly onJoinRoom: (code: string) => void;
}

export function HomeScreen({
  nickname,
  onCreateRoom,
  onJoinRoom,
}: HomeScreenProps) {
  const [selectedGame, setSelectedGame] =
    useState<SupportedGameId>('lien-quan');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<AppError | null>(null);

  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const handleGameChange = (nextValue: string) => {
    if (isSupportedGameId(nextValue)) {
      setSelectedGame(nextValue);
      setCreateError(null);
    }
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isCreating) {
      return;
    }

    setCreateError(null);
    setIsCreating(true);
    try {
      const createdRoom = await onCreateRoom(selectedGame);
      onJoinRoom(createdRoom.code);
    } catch (error) {
      setCreateError(toRoomAppError(error));
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinCodeChange = (nextValue: string) => {
    setJoinCode(nextValue.toUpperCase());
    if (joinError) {
      setJoinError(null);
    }
  };

  const handleJoinCodeBlur = () => {
    if (joinCode.trim().length === 0) {
      return;
    }
    const validation = validateJoinRoomCode(joinCode);
    setJoinError(validation.ok ? null : validation.message);
  };

  const handleJoinSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateJoinRoomCode(joinCode);
    if (!validation.ok) {
      setJoinError(validation.message);
      return;
    }

    setJoinError(null);
    onJoinRoom(validation.code);
  };

  return (
    <Center axis="horizontal" padding={2}>
      <Section maxWidth={960} width="100%" padding={2} variant="transparent">
        <VStack gap={5} width="100%">
          <VStack gap={1} hAlign="start">
            <Heading level={1}>Xin chào, {nickname}</Heading>
            <Text type="supporting" color="secondary" as="p">
              Tạo phòng mới cho nhóm bạn hoặc nhập mã 6 ký tự để tham gia ngay.
            </Text>
          </VStack>

          <Grid
            columns={{ minWidth: 280, max: 2, repeat: 'fit' }}
            gap={4}
            width="100%"
            align="start"
          >
            <Card padding={5} width="100%">
              <VStack as="section" aria-labelledby="create-room-heading" gap={4}>
                <Heading level={2} id="create-room-heading">
                  Tạo phòng mới
                </Heading>

                {createError ? (
                  <Banner
                    status="error"
                    title={createError.title}
                    description={`${createError.message} ${createError.actionHint}`}
                    container="card"
                    role="alert"
                    isDismissable
                    onDismiss={() => setCreateError(null)}
                  />
                ) : null}

                <form onSubmit={handleCreateSubmit} noValidate>
                  <FormLayout direction="vertical">
                    <RadioList
                      label="Chọn game"
                      description="Game được chọn sẽ dùng cho danh sách tướng và trang bị trong phòng."
                      value={selectedGame}
                      onChange={handleGameChange}
                      orientation="vertical"
                      isRequired
                      width="100%"
                      isDisabled={isCreating}
                    >
                      {GAME_OPTIONS.map((option) => (
                        <RadioListItem
                          key={option.id}
                          value={option.id}
                          label={option.label}
                          description={option.description}
                        />
                      ))}
                    </RadioList>

                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      width="100%"
                      label="Tạo phòng"
                      isLoading={isCreating}
                    />
                  </FormLayout>
                </form>
              </VStack>
            </Card>

            <Card padding={5} width="100%">
              <VStack as="section" aria-labelledby="join-room-heading" gap={4}>
                <Heading level={2} id="join-room-heading">
                  Vào phòng bằng mã
                </Heading>

                <form onSubmit={handleJoinSubmit} noValidate>
                  <FormLayout direction="vertical">
                    <TextInput
                      label="Mã phòng"
                      value={joinCode}
                      onChange={handleJoinCodeChange}
                      onBlur={handleJoinCodeBlur}
                      htmlName="roomCode"
                      placeholder="VD: GAME24"
                      description="Gồm 6 ký tự chữ và số (không dùng 0, O, 1, I, L)."
                      autoCapitalize="characters"
                      autoComplete="off"
                      hasSpellCheck={false}
                      enterKeyHint="go"
                      isRequired
                      hasClear
                      size="lg"
                      width="100%"
                      status={
                        joinError
                          ? { type: 'error', message: joinError }
                          : undefined
                      }
                    />

                    <Button
                      type="submit"
                      variant="secondary"
                      size="lg"
                      width="100%"
                      label="Vào phòng"
                    />
                  </FormLayout>
                </form>

                <Divider />

                <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
                  <Text type="supporting" color="secondary">
                    Thử nhanh với phòng mẫu (local seed):
                  </Text>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    label="Mở phòng GAME24"
                    onClick={() => onJoinRoom('GAME24')}
                  />
                </HStack>
              </VStack>
            </Card>
          </Grid>
        </VStack>
      </Section>
    </Center>
  );
}
