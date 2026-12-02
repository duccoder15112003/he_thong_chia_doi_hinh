import { useMemo, useState } from 'react';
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
import { Pagination } from '@astryxdesign/core/Pagination';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Selector, type SelectorOptionData } from '@astryxdesign/core/Selector';
import { Switch } from '@astryxdesign/core/Switch';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';
import { VStack } from '@astryxdesign/core/VStack';
import { DiceIcon, TrashIcon } from '../../components/icons.tsx';
import type { AppError } from '../../lib/errors.ts';
import { formatAnnouncementTime } from '../../lib/text.ts';
import {
  GAME_OPTIONS,
  getGameLabel,
  isSupportedGameId,
} from '../room/games.ts';
import type { SupportedGameId } from '../room/types.ts';
import { getGameCatalog } from './data/index.ts';
import {
  DEFAULT_CATALOG_PAGE_SIZE,
  filterCharacters,
  filterItems,
  filterMaps,
  getCharacterRoles,
  getDefaultRandomItemCount,
  getItemCategories,
  paginateItems,
} from './gameDataEngine.ts';
import {
  buildFilterSelectorOptions,
  getGameRandomLiveAnnouncement,
} from './gameDataUi.ts';
import { GAME_RANDOM_MAX_ITEMS, GAME_RANDOM_MIN_ITEMS } from './schemas.ts';
import type {
  GameCharacter,
  GameItem,
  GameMap,
  GameRandomMode,
  GameRandomResult,
  ParsedRoomGameRandomResult,
  RandomizeGameRequest,
} from './types.ts';

export interface GameDataPanelProps {
  readonly roomGame: string;
  readonly isHost: boolean;
  readonly parsedRoomRandom: ParsedRoomGameRandomResult;
  readonly localRandom: GameRandomResult | null;
  readonly isSaving: boolean;
  readonly mutationError: AppError | null;
  readonly onRandomizeRoom: (request: RandomizeGameRequest) => Promise<boolean>;
  readonly onRandomizeLocal: (request: RandomizeGameRequest) => boolean;
  readonly onClearRoomRandom: () => Promise<boolean>;
  readonly onClearLocalRandom: () => void;
  readonly onClearMutationError: () => void;
}

type CatalogViewTab = 'characters' | 'items' | 'maps';

const GAME_SELECTOR_OPTIONS: SelectorOptionData[] = GAME_OPTIONS.map(
  (option) => ({
    value: option.id,
    label: `${option.label} — ${option.description}`,
  }),
);

const ITEM_COUNT_OPTIONS: SelectorOptionData[] = Array.from(
  { length: GAME_RANDOM_MAX_ITEMS - GAME_RANDOM_MIN_ITEMS + 1 },
  (_, index) => {
    const count = GAME_RANDOM_MIN_ITEMS + index;
    return {
      value: String(count),
      label: `${count} mục`,
    };
  },
);

function formatCharacterDescription(character: GameCharacter): string | undefined {
  const parts: string[] = [];
  if (character.secondaryRoles && character.secondaryRoles.length > 0) {
    parts.push(`Kiêm: ${character.secondaryRoles.join(', ')}`);
  }
  if (character.note) {
    parts.push(character.note);
  }
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function formatItemDescription(item: GameItem): string | undefined {
  const parts: string[] = [];
  if (typeof item.cost === 'number') {
    parts.push(item.cost === 0 ? 'Miễn phí' : `${item.cost.toLocaleString('vi-VN')} Creds`);
  }
  if (item.side) {
    parts.push(`Phe: ${item.side}`);
  }
  if (item.note) {
    parts.push(item.note);
  }
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function formatMapDescription(map: GameMap): string {
  return map.note ? `${map.pool} · ${map.note}` : map.pool;
}

function GameRandomResultCard({
  result,
  scope,
  canClear,
  isSaving,
  onClear,
}: {
  readonly result: GameRandomResult;
  readonly scope: 'room' | 'local';
  readonly canClear: boolean;
  readonly isSaving: boolean;
  readonly onClear: () => void;
}) {
  const catalog = getGameCatalog(result.gameId);
  const updatedTime = formatAnnouncementTime(result.createdAt);
  const isRoom = scope === 'room';

  return (
    <Card variant={isRoom ? 'blue' : 'muted'} padding={4} width="100%">
      <VStack gap={3} width="100%">
        <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Heading level={3}>
              {isRoom ? 'Kết quả từ chủ phòng' : 'Kết quả cục bộ'}
            </Heading>
            <Badge
              variant={isRoom ? 'blue' : 'neutral'}
              label={isRoom ? 'Cả phòng thấy' : 'Chỉ bạn thấy'}
            />
            <Badge variant="purple" label={getGameLabel(result.gameId)} />
          </HStack>

          {canClear ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={<Icon icon={TrashIcon} />}
              label={isRoom ? 'Xóa kết quả phòng' : 'Ẩn kết quả cục bộ'}
              isDisabled={isSaving}
              onClick={onClear}
            />
          ) : null}
        </HStack>

        {updatedTime ? (
          <Text type="supporting" color="secondary" hasTabularNumbers>
            Cập nhật lúc {updatedTime}
          </Text>
        ) : null}

        {result.character ? (
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text type="label" color="secondary">
              {catalog.characterTerm}:
            </Text>
            <Text type="body" weight="bold" color="primary">
              {result.character.name}
            </Text>
            <Badge variant="teal" label={result.character.role} />
            {result.character.side && result.character.side !== result.character.role ? (
              <Badge variant="neutral" label={result.character.side} />
            ) : null}
          </HStack>
        ) : null}

        {result.mapName ? (
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text type="label" color="secondary">
              Bản đồ:
            </Text>
            <Text type="body" weight="bold" color="primary">
              {result.mapName}
            </Text>
          </HStack>
        ) : null}

        {result.items.length > 0 ? (
          <VStack gap={2} width="100%">
            <Text type="label" color="secondary">
              {catalog.itemTerm} ({result.items.length}):
            </Text>
            <List density="compact" hasDividers edge="flush">
              {result.items.map((item) => (
                <ListItem
                  key={item.id}
                  itemKey={item.id}
                  label={item.name}
                  description={item.side ? `Phe: ${item.side}` : undefined}
                  endContent={<Badge variant="neutral" label={item.category} />}
                />
              ))}
            </List>
          </VStack>
        ) : null}
      </VStack>
    </Card>
  );
}

export function GameDataPanel({
  roomGame,
  isHost,
  parsedRoomRandom,
  localRandom,
  isSaving,
  mutationError,
  onRandomizeRoom,
  onRandomizeLocal,
  onClearRoomRandom,
  onClearLocalRandom,
  onClearMutationError,
}: GameDataPanelProps) {
  const initialGame: SupportedGameId = isSupportedGameId(roomGame)
    ? roomGame
    : 'lien-quan';

  const [selectedGame, setSelectedGame] = useState<SupportedGameId>(initialGame);
  const [randomMode, setRandomMode] = useState<GameRandomMode>('both');
  const [itemCount, setItemCount] = useState<number>(() =>
    getDefaultRandomItemCount(initialGame),
  );
  const [includeMap, setIncludeMap] = useState(true);
  const [catalogView, setCatalogView] = useState<CatalogViewTab>('characters');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const clearAlert = useImperativeAlertDialog();

  const catalog = getGameCatalog(selectedGame);

  const roles = useMemo(
    () => getCharacterRoles(catalog.characters),
    [catalog.characters],
  );
  const categories = useMemo(
    () => getItemCategories(catalog.items),
    [catalog.items],
  );

  const roleOptions = useMemo(
    () => buildFilterSelectorOptions(roles, 'Tất cả vai trò'),
    [roles],
  );
  const categoryOptions = useMemo(
    () => buildFilterSelectorOptions(categories, 'Tất cả loại'),
    [categories],
  );

  const filteredCharacters = useMemo(
    () =>
      filterCharacters(catalog.characters, {
        query: searchQuery,
        role: roleFilter,
      }),
    [catalog.characters, roleFilter, searchQuery],
  );

  const filteredItems = useMemo(
    () =>
      filterItems(catalog.items, {
        query: searchQuery,
        category: categoryFilter,
      }),
    [catalog.items, categoryFilter, searchQuery],
  );

  const filteredMaps = useMemo(
    () => filterMaps(catalog.maps ?? [], searchQuery),
    [catalog.maps, searchQuery],
  );

  const activeListLength =
    catalogView === 'characters'
      ? filteredCharacters.length
      : catalogView === 'items'
        ? filteredItems.length
        : filteredMaps.length;

  const pagedCharacters = useMemo(
    () => paginateItems(filteredCharacters, page, DEFAULT_CATALOG_PAGE_SIZE),
    [filteredCharacters, page],
  );
  const pagedItems = useMemo(
    () => paginateItems(filteredItems, page, DEFAULT_CATALOG_PAGE_SIZE),
    [filteredItems, page],
  );
  const pagedMaps = useMemo(
    () => paginateItems(filteredMaps, page, DEFAULT_CATALOG_PAGE_SIZE),
    [filteredMaps, page],
  );

  const canRandomizeCharacters =
    randomMode === 'items' || filteredCharacters.length > 0;
  const canRandomizeItems =
    randomMode === 'character' || filteredItems.length > 0;
  const canRandomize = canRandomizeCharacters && canRandomizeItems;

  const currentRequest: RandomizeGameRequest = {
    gameId: selectedGame,
    mode: randomMode,
    roleFilter,
    categoryFilter,
    searchQuery,
    itemCount,
    includeMap: Boolean(catalog.maps && catalog.maps.length > 0 && includeMap),
  };

  const handleGameChange = (nextValue: string) => {
    if (!isSupportedGameId(nextValue)) {
      return;
    }
    const nextCatalog = getGameCatalog(nextValue);
    setSelectedGame(nextValue);
    setItemCount(getDefaultRandomItemCount(nextValue));
    setSearchQuery('');
    setRoleFilter('all');
    setCategoryFilter('all');
    setPage(1);
    if (catalogView === 'maps' && (!nextCatalog.maps || nextCatalog.maps.length === 0)) {
      setCatalogView('characters');
    }
  };

  const handleRandomModeChange = (nextValue: string) => {
    if (
      nextValue === 'both' ||
      nextValue === 'character' ||
      nextValue === 'items'
    ) {
      setRandomMode(nextValue);
    }
  };

  const handleCatalogViewChange = (nextValue: string) => {
    if (
      nextValue === 'characters' ||
      nextValue === 'items' ||
      nextValue === 'maps'
    ) {
      setCatalogView(nextValue);
      setPage(1);
    }
  };

  const handleSearchChange = (nextValue: string) => {
    setSearchQuery(nextValue);
    setPage(1);
  };

  const handleRoleFilterChange = (nextValue: string) => {
    setRoleFilter(nextValue);
    setPage(1);
  };

  const handleCategoryFilterChange = (nextValue: string) => {
    setCategoryFilter(nextValue);
    setPage(1);
  };

  const handleItemCountChange = (nextValue: string) => {
    const parsed = Number.parseInt(nextValue, 10);
    if (
      Number.isInteger(parsed) &&
      parsed >= GAME_RANDOM_MIN_ITEMS &&
      parsed <= GAME_RANDOM_MAX_ITEMS
    ) {
      setItemCount(parsed);
    }
  };

  const handleRandomizeRoomClick = async () => {
    if (!isHost || isSaving || !canRandomize) {
      return;
    }
    await onRandomizeRoom(currentRequest);
  };

  const handleRandomizeLocalClick = () => {
    if (!canRandomize) {
      return;
    }
    onRandomizeLocal(currentRequest);
  };

  const handleRequestClearRoom = () => {
    clearAlert.show({
      title: 'Xóa kết quả random của phòng?',
      description:
        'Kết quả random hiện tại từ chủ phòng sẽ bị xóa đối với mọi thành viên trong phòng.',
      actionLabel: 'Xóa kết quả',
      cancelLabel: 'Hủy',
      actionVariant: 'destructive',
      onAction: async () => {
        try {
          await onClearRoomRandom();
        } finally {
          clearAlert.hide();
        }
      },
    });
  };

  const liveAnnouncement = getGameRandomLiveAnnouncement(
    parsedRoomRandom,
    localRandom,
  );

  const hasRoomResult = parsedRoomRandom.status === 'ok';
  const hasAnyResult = hasRoomResult || localRandom !== null;

  return (
    <VStack gap={4} width="100%">
      {clearAlert.element}

      <VisuallyHidden as="div" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </VisuallyHidden>

      <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
        <Heading level={2}>Tướng &amp; Đồ theo game</Heading>
        <Badge
          variant="neutral"
          label={`${catalog.characters.length} ${catalog.characterTerm.toLowerCase()} · ${catalog.items.length} ${catalog.itemTerm.toLowerCase()}`}
        />
      </HStack>

      <Card padding={4} width="100%">
        <FormLayout direction="vertical">
          <Selector
            label="Chọn game tra cứu &amp; random"
            options={GAME_SELECTOR_OPTIONS}
            value={selectedGame}
            onChange={handleGameChange}
            presentation="adaptive"
            width="100%"
            size="lg"
            isDisabled={isSaving}
            description={`Mặc định theo game của phòng (${getGameLabel(roomGame)}). Chuyển game để xem dữ liệu mà không làm thay đổi cài đặt phòng.`}
          />

          <VStack gap={2} width="100%">
            <Text type="label" color="primary">
              Chế độ Random
            </Text>
            <SegmentedControl
              label="Chế độ Random"
              value={randomMode}
              onChange={handleRandomModeChange}
              layout="fill"
              size="md"
              isDisabled={isSaving}
            >
              <SegmentedControlItem
                value="both"
                label={`${catalog.characterTerm} & Đồ`}
              />
              <SegmentedControlItem
                value="character"
                label={`Chỉ ${catalog.characterTerm}`}
              />
              <SegmentedControlItem
                value="items"
                label={`Chỉ ${catalog.itemTerm}`}
              />
            </SegmentedControl>
          </VStack>

          <HStack gap={3} wrap="wrap" width="100%">
            <Selector
              label={`Lọc ${catalog.characterTerm.toLowerCase()}`}
              options={roleOptions}
              value={roleFilter}
              onChange={handleRoleFilterChange}
              presentation="adaptive"
              width="100%"
              size="md"
              isDisabled={isSaving}
            />
            <Selector
              label={`Lọc ${catalog.itemTerm.toLowerCase()}`}
              options={categoryOptions}
              value={categoryFilter}
              onChange={handleCategoryFilterChange}
              presentation="adaptive"
              width="100%"
              size="md"
              isDisabled={isSaving}
            />
            {randomMode !== 'character' ? (
              <Selector
                label={`Số lượng ${catalog.itemTerm.toLowerCase()} khi random`}
                options={ITEM_COUNT_OPTIONS}
                value={String(itemCount)}
                onChange={handleItemCountChange}
                presentation="adaptive"
                width="100%"
                size="md"
                isDisabled={isSaving}
              />
            ) : null}
          </HStack>

          {catalog.maps && catalog.maps.length > 0 ? (
            <Switch
              label="Kèm random bản đồ thi đấu CS2"
              value={includeMap}
              onChange={setIncludeMap}
              isDisabled={isSaving}
              description={`Chọn ngẫu nhiên 1 trong ${catalog.maps.length} bản đồ Active Duty / Reserve.`}
            />
          ) : null}

          {!canRandomize ? (
            <Banner
              status="warning"
              title="Bộ lọc hiện tại không có mục phù hợp để random"
              description="Hãy xóa bớt từ khóa tìm kiếm hoặc chọn lại Tất cả vai trò / loại để tiếp tục random."
              container="card"
              role="status"
            />
          ) : null}

          <HStack gap={2} wrap="wrap">
            {isHost ? (
              <>
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  icon={<Icon icon={DiceIcon} />}
                  label="Random cho cả phòng"
                  isLoading={isSaving}
                  isDisabled={isSaving || !canRandomize}
                  onClick={handleRandomizeRoomClick}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  icon={<Icon icon={DiceIcon} />}
                  label="Random cục bộ"
                  isDisabled={isSaving || !canRandomize}
                  onClick={handleRandomizeLocalClick}
                />
              </>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="lg"
                icon={<Icon icon={DiceIcon} />}
                label="Random cục bộ"
                isDisabled={!canRandomize}
                onClick={handleRandomizeLocalClick}
              />
            )}
          </HStack>

          {!isHost ? (
            <Text type="supporting" color="secondary">
              Chỉ chủ phòng mới có quyền công bố kết quả cho cả phòng. Nút Random cục bộ chỉ hiển thị kết quả cho riêng bạn.
            </Text>
          ) : null}
        </FormLayout>
      </Card>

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

      {parsedRoomRandom.status === 'malformed' ? (
        <Banner
          status="error"
          title="Dữ liệu random của phòng không hợp lệ"
          description={
            isHost
              ? 'Kết quả random lưu trên phòng bị sai định dạng. Hãy random lại hoặc xóa kết quả cũ.'
              : 'Kết quả random lưu trên phòng bị sai định dạng. Hãy nhờ chủ phòng random lại.'
          }
          container="card"
          role="alert"
          endContent={
            isHost ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                label="Xóa kết quả"
                isDisabled={isSaving}
                onClick={handleRequestClearRoom}
              />
            ) : undefined
          }
        />
      ) : null}

      {hasRoomResult ? (
        <GameRandomResultCard
          result={parsedRoomRandom.data}
          scope="room"
          canClear={isHost}
          isSaving={isSaving}
          onClear={handleRequestClearRoom}
        />
      ) : null}

      {localRandom ? (
        <GameRandomResultCard
          result={localRandom}
          scope="local"
          canClear
          isSaving={false}
          onClear={onClearLocalRandom}
        />
      ) : null}

      {!hasAnyResult && parsedRoomRandom.status !== 'malformed' ? (
        <EmptyState
          title="Chưa có kết quả random"
          description={
            isHost
              ? 'Bấm "Random cho cả phòng" để công bố kết quả cho mọi người, hoặc "Random cục bộ" để tự thử.'
              : 'Chủ phòng chưa công bố kết quả random. Bạn có thể bấm "Random cục bộ" để tự chọn nhanh cho mình.'
          }
          icon={<Icon icon={DiceIcon} />}
          isCompact
          headingLevel={3}
        />
      ) : null}

      <Card padding={4} width="100%">
        <VStack gap={3} width="100%">
          <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
            <Heading level={3}>Danh sách {catalog.gameName}</Heading>
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {activeListLength} mục phù hợp
            </Text>
          </HStack>

          <TextInput
            type="search"
            enterKeyHint="search"
            label={`Tìm ${catalog.characterTerm.toLowerCase()} hoặc ${catalog.itemTerm.toLowerCase()}`}
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder={`Nhập tên ${catalog.characterTerm.toLowerCase()} hoặc ${catalog.itemTerm.toLowerCase()}...`}
            startIcon={<Icon icon="search" />}
            hasClear
            width="100%"
          />

          <SegmentedControl
            label="Chọn danh mục dữ liệu"
            value={catalogView}
            onChange={handleCatalogViewChange}
            layout="fill"
            size="md"
          >
            <SegmentedControlItem
              value="characters"
              label={`${catalog.characterTerm} (${filteredCharacters.length})`}
            />
            <SegmentedControlItem
              value="items"
              label={`${catalog.itemTerm} (${filteredItems.length})`}
            />
            {catalog.maps && catalog.maps.length > 0 ? (
              <SegmentedControlItem
                value="maps"
                label={`Bản đồ (${filteredMaps.length})`}
              />
            ) : null}
          </SegmentedControl>

          {catalogView === 'characters' ? (
            pagedCharacters.items.length === 0 ? (
              <EmptyState
                title={`Không tìm thấy ${catalog.characterTerm.toLowerCase()}`}
                description="Thử thay đổi từ khóa tìm kiếm hoặc chọn Tất cả vai trò."
                isCompact
                headingLevel={4}
              />
            ) : (
              <VStack gap={3} width="100%">
                <List density="compact" hasDividers edge="flush">
                  {pagedCharacters.items.map((character) => (
                    <ListItem
                      key={character.id}
                      itemKey={character.id}
                      label={character.name}
                      description={formatCharacterDescription(character)}
                      endContent={<Badge variant="teal" label={character.role} />}
                    />
                  ))}
                </List>
                {pagedCharacters.totalPages > 1 ? (
                  <Pagination
                    page={pagedCharacters.page}
                    onChange={setPage}
                    totalItems={pagedCharacters.totalItems}
                    pageSize={pagedCharacters.pageSize}
                    variant="compact"
                    size="sm"
                    label={`Phân trang ${catalog.characterTerm.toLowerCase()}`}
                  />
                ) : null}
              </VStack>
            )
          ) : catalogView === 'items' ? (
            pagedItems.items.length === 0 ? (
              <EmptyState
                title={`Không tìm thấy ${catalog.itemTerm.toLowerCase()}`}
                description="Thử thay đổi từ khóa tìm kiếm hoặc chọn Tất cả loại."
                isCompact
                headingLevel={4}
              />
            ) : (
              <VStack gap={3} width="100%">
                <List density="compact" hasDividers edge="flush">
                  {pagedItems.items.map((item) => (
                    <ListItem
                      key={item.id}
                      itemKey={item.id}
                      label={item.name}
                      description={formatItemDescription(item)}
                      endContent={
                        <Badge variant="neutral" label={item.category} />
                      }
                    />
                  ))}
                </List>
                {pagedItems.totalPages > 1 ? (
                  <Pagination
                    page={pagedItems.page}
                    onChange={setPage}
                    totalItems={pagedItems.totalItems}
                    pageSize={pagedItems.pageSize}
                    variant="compact"
                    size="sm"
                    label={`Phân trang ${catalog.itemTerm.toLowerCase()}`}
                  />
                ) : null}
              </VStack>
            )
          ) : pagedMaps.items.length === 0 ? (
            <EmptyState
              title="Không tìm thấy bản đồ"
              description="Thử xóa bớt từ khóa tìm kiếm để xem tất cả bản đồ CS2."
              isCompact
              headingLevel={4}
            />
          ) : (
            <VStack gap={3} width="100%">
              <List density="compact" hasDividers edge="flush">
                {pagedMaps.items.map((map) => (
                  <ListItem
                    key={map.id}
                    itemKey={map.id}
                    label={map.name}
                    description={formatMapDescription(map)}
                    endContent={
                      <Badge
                        variant={map.pool === 'Active Duty' ? 'blue' : 'neutral'}
                        label={map.pool}
                      />
                    }
                  />
                ))}
              </List>
              {pagedMaps.totalPages > 1 ? (
                <Pagination
                  page={pagedMaps.page}
                  onChange={setPage}
                  totalItems={pagedMaps.totalItems}
                  pageSize={pagedMaps.pageSize}
                  variant="compact"
                  size="sm"
                  label="Phân trang bản đồ"
                />
              ) : null}
            </VStack>
          )}
        </VStack>
      </Card>
    </VStack>
  );
}
