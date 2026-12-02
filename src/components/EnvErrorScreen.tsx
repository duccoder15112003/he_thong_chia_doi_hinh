import { Banner } from '@astryxdesign/core/Banner';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import type { EnvIssue } from '../lib/env.ts';

export interface EnvErrorScreenProps {
  readonly issues: readonly EnvIssue[];
}

export function EnvErrorScreen({ issues }: EnvErrorScreenProps) {
  return (
    <VStack
      as="main"
      minHeight="100dvh"
      padding={4}
      hAlign="center"
      vAlign="center"
    >
      <Card maxWidth={560} width="100%" padding={6}>
        <VStack gap={4} hAlign="stretch">
          <Heading level={1}>Chưa cấu hình môi trường Supabase</Heading>
          <Banner
            status="error"
            title="Ứng dụng chưa thể khởi động"
            description="Hãy sao chép tệp .env.example thành .env.local ở thư mục gốc và điền thông tin Supabase hợp lệ."
            container="card"
            role="alert"
          />
          <VStack gap={2}>
            {issues.map((issue) => (
              <Text key={issue.field} type="supporting" color="primary" as="p">
                • {issue.field}: {issue.message}
              </Text>
            ))}
          </VStack>
          <VStack gap={1}>
            <Text type="supporting" color="secondary" as="p">
              Ví dụ trong tệp .env.local:
            </Text>
            <Text type="code" as="p">
              VITE_SUPABASE_URL=http://localhost:8000
            </Text>
            <Text type="code" as="p">
              VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
            </Text>
          </VStack>
        </VStack>
      </Card>
    </VStack>
  );
}
