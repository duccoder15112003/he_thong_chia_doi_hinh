import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Center } from '@astryxdesign/core/Center';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';

export interface ErrorStateProps {
  readonly title: string;
  readonly description: string;
  readonly actionHint?: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
}

export function ErrorState({
  title,
  description,
  actionHint,
  actionLabel,
  onAction,
}: ErrorStateProps) {
  return (
    <Center axis="both" padding={4} minHeight="60dvh">
      <Card maxWidth={480} width="100%" padding={6}>
        <VStack gap={4} hAlign="stretch">
          <Banner
            status="error"
            title={title}
            description={description}
            container="card"
            role="alert"
          />
          {actionHint ? (
            <Text type="supporting" color="secondary" as="p">
              {actionHint}
            </Text>
          ) : null}
          {actionLabel && onAction ? (
            <Button
              label={actionLabel}
              variant="primary"
              width="100%"
              onClick={onAction}
            />
          ) : null}
        </VStack>
      </Card>
    </Center>
  );
}
