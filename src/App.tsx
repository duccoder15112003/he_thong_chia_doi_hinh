import {
  type ComponentProps,
  type MouseEvent,
  useEffect,
  useState,
} from 'react';
import { AppShell } from '@astryxdesign/core/AppShell';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Center } from '@astryxdesign/core/Center';
import { HStack } from '@astryxdesign/core/HStack';
import { LinkProvider } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { TopNav, TopNavHeading } from '@astryxdesign/core/TopNav';
import { VStack } from '@astryxdesign/core/VStack';
import { EmptyStateView } from './components/EmptyStateView.tsx';
import { EnvErrorScreen } from './components/EnvErrorScreen.tsx';
import { ErrorState } from './components/ErrorState.tsx';
import { LoadingState } from './components/LoadingState.tsx';
import { AuthScreen } from './features/auth/AuthScreen.tsx';
import { toAppError } from './features/auth/authService.ts';
import type { AuthUser } from './features/auth/types.ts';
import { useAuth } from './features/auth/useAuth.ts';
import { HomeScreen } from './features/room/HomeScreen.tsx';
import { RoomScreen } from './features/room/RoomScreen.tsx';
import { createRoom } from './features/room/roomService.ts';
import { useRoom } from './features/room/useRoom.ts';
import { useBracket } from './features/bracket/useBracket.ts';
import { useDraw } from './features/draw/useDraw.ts';
import { useGameData } from './features/gamedata/useGameData.ts';
import { useTeams } from './features/teams/useTeams.ts';
import { useVote } from './features/vote/useVote.ts';
import { envResult } from './lib/env.ts';
import type { AppError } from './lib/errors.ts';
import {
  type AppRoute,
  buildRoomPath,
  consumePendingRoomRedirect,
  getCurrentRoute,
  navigate,
  savePendingRoomRedirect,
  subscribeRouteChange,
} from './lib/router.ts';

type SpaLinkProps = Omit<ComponentProps<'a'>, 'href'> & {
  readonly href?: string;
  readonly to?: string;
};

function SpaLink({
  href,
  to: _to,
  onClick,
  target,
  ...rest
}: SpaLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      (target && target !== '_self')
    ) {
      return;
    }

    if (
      href &&
      href.startsWith('/') &&
      !href.startsWith('//') &&
      !href.startsWith('/\\')
    ) {
      event.preventDefault();
      navigate(href);
    }
  };

  return <a href={href} target={target} onClick={handleClick} {...rest} />;
}

function RoomRouteView({
  code,
  user,
}: {
  readonly code: string;
  readonly user: AuthUser;
}) {
  const {
    room,
    isLoading,
    error,
    onlineUsers,
    connectionStatus,
    refreshRevision,
    broadcastRefresh,
    refreshRoom,
  } = useRoom(code, user);

  const vote = useVote({
    roomCode: code,
    refreshRevision,
    onMutated: broadcastRefresh,
  });

  const isHost = room?.host === user.id;

  const teams = useTeams({
    room,
    isHost,
    onlineUsers,
    onMutated: broadcastRefresh,
    onRefreshRoom: refreshRoom,
  });

  const draw = useDraw({
    room,
    isHost,
    onlineUsers,
    onMutated: broadcastRefresh,
    onRefreshRoom: refreshRoom,
  });

  const bracket = useBracket({
    room,
    isHost,
    onlineUsers,
    parsedTeams: teams.parsedTeams,
    onMutated: broadcastRefresh,
    onRefreshRoom: refreshRoom,
  });

  const gameData = useGameData({
    room,
    isHost,
    onMutated: broadcastRefresh,
    onRefreshRoom: refreshRoom,
  });

  return (
    <RoomScreen
      code={code}
      currentUserId={user.id}
      room={room}
      isLoading={isLoading}
      error={error}
      onlineUsers={onlineUsers}
      connectionStatus={connectionStatus}
      vote={vote}
      teams={teams}
      draw={draw}
      bracket={bracket}
      gameData={gameData}
      onRetry={() => {
        void refreshRoom();
      }}
      onLeave={() => navigate('/')}
    />
  );
}

function AuthenticatedContent({
  route,
  user,
}: {
  readonly route: AppRoute;
  readonly user: AuthUser;
}) {
  if (route.kind === 'home') {
    return (
      <HomeScreen
        nickname={user.nickname}
        onCreateRoom={(game) => createRoom(game, user.id)}
        onJoinRoom={(code) => navigate(buildRoomPath(code))}
      />
    );
  }

  if (route.kind === 'room') {
    return <RoomRouteView key={route.code} code={route.code} user={user} />;
  }

  if (route.kind === 'invalid_room') {
    return (
      <Center axis="horizontal" padding={4}>
        <EmptyStateView
          title="Mã phòng không hợp lệ"
          description="Mã phòng gồm đúng 6 ký tự chữ và số (không bao gồm 0, O, 1, I, L)."
          actionLabel="Về trang chủ"
          onAction={() => navigate('/')}
        />
      </Center>
    );
  }

  return (
    <Center axis="horizontal" padding={4}>
      <EmptyStateView
        title="Không tìm thấy trang"
        description="Đường dẫn bạn vừa mở không tồn tại trong ứng dụng."
        actionLabel="Về trang chủ"
        onAction={() => navigate('/')}
      />
    </Center>
  );
}

function AppContent() {
  const [route, setRoute] = useState<AppRoute>(() => getCurrentRoute());
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<AppError | null>(null);
  const { authState, signIn, signUp, signOut, retryInit } = useAuth();

  useEffect(() => {
    return subscribeRouteChange(setRoute);
  }, []);

  useEffect(() => {
    if (authState.status === 'unauthenticated' && route.kind === 'room') {
      savePendingRoomRedirect(route.code);
    }
  }, [authState.status, route]);

  useEffect(() => {
    if (authState.status !== 'authenticated') {
      return;
    }

    const pendingPath = consumePendingRoomRedirect();
    if (pendingPath && route.kind !== 'room') {
      navigate(pendingPath, { replace: true });
    }
  }, [authState.status, route.kind]);

  if (authState.status === 'loading') {
    return <LoadingState label="Đang kiểm tra phiên đăng nhập..." />;
  }

  if (authState.status === 'error') {
    return (
      <ErrorState
        title={authState.error.title}
        description={authState.error.message}
        actionHint={authState.error.actionHint}
        actionLabel="Thử lại"
        onAction={retryInit}
      />
    );
  }

  if (authState.status === 'unauthenticated') {
    if (route.kind === 'invalid_room') {
      return (
        <ErrorState
          title="Mã phòng không hợp lệ"
          description="Mã phòng gồm đúng 6 ký tự chữ và số (không bao gồm 0, O, 1, I, L)."
          actionHint="Kiểm tra lại đường dẫn lời mời hoặc quay về trang đăng nhập."
          actionLabel="Về trang đăng nhập"
          onAction={() => navigate('/')}
        />
      );
    }

    if (route.kind === 'not_found') {
      return (
        <ErrorState
          title="Không tìm thấy trang"
          description="Đường dẫn bạn mở không tồn tại."
          actionHint="Quay về màn hình đăng nhập để tiếp tục."
          actionLabel="Về trang đăng nhập"
          onAction={() => navigate('/')}
        />
      );
    }

    return (
      <AuthScreen
        pendingRoomCode={route.kind === 'room' ? route.code : null}
        onSignIn={signIn}
        onSignUp={signUp}
      />
    );
  }

  const handleSignOut = async () => {
    if (isSigningOut) {
      return;
    }
    setSignOutError(null);
    setIsSigningOut(true);
    try {
      await signOut();
    } catch (error) {
      setSignOutError(toAppError(error));
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <AppShell
      contentPadding={4}
      height="auto"
      topNav={
        <TopNav
          label="Điều hướng chính"
          heading={
            <TopNavHeading heading="Phòng vote & bốc thăm" headingHref="/" />
          }
          endContent={
            <HStack gap={3} vAlign="center">
              <Text type="label" color="primary">
                {authState.user.nickname}
              </Text>
              <Button
                label="Đăng xuất"
                variant="ghost"
                size="sm"
                isLoading={isSigningOut}
                onClick={handleSignOut}
              />
            </HStack>
          }
        />
      }
    >
      <VStack gap={4}>
        {signOutError ? (
          <Center axis="horizontal" paddingInline={2}>
            <Banner
              status="error"
              title={signOutError.title}
              description={`${signOutError.message} ${signOutError.actionHint}`}
              container="card"
              isDismissable
              onDismiss={() => setSignOutError(null)}
              role="alert"
            />
          </Center>
        ) : null}
        <AuthenticatedContent route={route} user={authState.user} />
      </VStack>
    </AppShell>
  );
}

export function App() {
  if (!envResult.ok) {
    return <EnvErrorScreen issues={envResult.issues} />;
  }

  return (
    <LinkProvider component={SpaLink}>
      <AppContent />
    </LinkProvider>
  );
}

export default App;
