import { Card } from '@astryxdesign/core/Card';
import { Center } from '@astryxdesign/core/Center';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Spinner } from '@astryxdesign/core/Spinner';
import { VStack } from '@astryxdesign/core/VStack';

export interface LoadingStateProps {
  readonly label?: string;
  readonly showSkeleton?: boolean;
}

export function LoadingState({
  label = 'Đang tải...',
  showSkeleton = false,
}: LoadingStateProps) {
  if (showSkeleton) {
    return (
      <Center axis="both" padding={4} minHeight="50dvh">
        <Card maxWidth={480} width="100%" padding={6}>
          <VStack gap={3} aria-busy="true" aria-label={label}>
            <Skeleton width="45%" height={24} index={0} />
            <Skeleton width="100%" height={16} index={1} />
            <Skeleton width="85%" height={16} index={2} />
            <Skeleton width="100%" height={36} index={3} />
          </VStack>
        </Card>
      </Center>
    );
  }

  return (
    <Center axis="both" padding={6} minHeight="60dvh">
      <VStack gap={3} hAlign="center">
        <Spinner size="lg" label={label} aria-label={label} />
      </VStack>
    </Center>
  );
}
