import { type ReactNode } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';

export interface EmptyStateViewProps {
  readonly title: string;
  readonly description?: string;
  readonly icon?: ReactNode;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  readonly isCompact?: boolean;
}

export function EmptyStateView({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  headingLevel = 2,
  isCompact = false,
}: EmptyStateViewProps) {
  const actions =
    actionLabel && onAction ? (
      <Button label={actionLabel} variant="primary" onClick={onAction} />
    ) : undefined;

  return (
    <Card maxWidth={560} width="100%" padding={6}>
      <EmptyState
        title={title}
        description={description}
        icon={icon}
        actions={actions}
        headingLevel={headingLevel}
        isCompact={isCompact}
      />
    </Card>
  );
}
