import { type FormEvent, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Heading } from '@astryxdesign/core/Heading';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import type { AppError } from '../../lib/errors.ts';
import { toAppError } from './authService.ts';
import {
  emailSchema,
  nicknameSchema,
  passwordSchema,
  signInSchema,
  signUpSchema,
  type SignInInput,
  type SignUpInput,
} from './schemas.ts';
import type { AuthMode, AuthUser, SignUpOutcome } from './types.ts';

type AuthFieldName = 'nickname' | 'email' | 'password';
type FieldErrors = Partial<Record<AuthFieldName, string>>;

export interface AuthScreenProps {
  readonly pendingRoomCode: string | null;
  readonly onSignIn: (input: SignInInput) => Promise<AuthUser>;
  readonly onSignUp: (input: SignUpInput) => Promise<SignUpOutcome>;
}

function validateSingleField(
  field: AuthFieldName,
  value: string,
): string | undefined {
  const schema =
    field === 'nickname'
      ? nicknameSchema
      : field === 'email'
        ? emailSchema
        : passwordSchema;
  const result = schema.safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

function mapZodIssuesToFieldErrors(
  issues: ReadonlyArray<{
    readonly path: readonly PropertyKey[];
    readonly message: string;
  }>,
): FieldErrors {
  const nextErrors: FieldErrors = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (
      (key === 'nickname' || key === 'email' || key === 'password') &&
      !nextErrors[key]
    ) {
      nextErrors[key] = issue.message;
    }
  }
  return nextErrors;
}

export function AuthScreen({
  pendingRoomCode,
  onSignIn,
  onSignUp,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<AppError | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleModeChange = (nextValue: string) => {
    const nextMode: AuthMode = nextValue === 'signup' ? 'signup' : 'signin';
    setMode(nextMode);
    setFieldErrors({});
    setSubmitError(null);
    setConfirmationEmail(null);
  };

  const handleFieldChange = (field: AuthFieldName, nextValue: string) => {
    if (field === 'nickname') {
      setNickname(nextValue);
    } else if (field === 'email') {
      setEmail(nextValue);
    } else {
      setPassword(nextValue);
    }

    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleFieldBlur = (field: AuthFieldName) => {
    const value =
      field === 'nickname'
        ? nickname
        : field === 'email'
          ? email
          : password;
    const errorMessage = validateSingleField(field, value);
    setFieldErrors((prev) => ({ ...prev, [field]: errorMessage }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setSubmitError(null);
    setConfirmationEmail(null);

    if (mode === 'signin') {
      const parsed = signInSchema.safeParse({ email, password });
      if (!parsed.success) {
        setFieldErrors(mapZodIssuesToFieldErrors(parsed.error.issues));
        return;
      }

      setIsSubmitting(true);
      try {
        await onSignIn(parsed.data);
      } catch (error) {
        setSubmitError(toAppError(error));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const parsed = signUpSchema.safeParse({ nickname, email, password });
    if (!parsed.success) {
      setFieldErrors(mapZodIssuesToFieldErrors(parsed.error.issues));
      return;
    }

    setIsSubmitting(true);
    try {
      const outcome = await onSignUp(parsed.data);
      if (outcome.kind === 'confirmation_required') {
        setConfirmationEmail(outcome.email);
        setPassword('');
      }
    } catch (error) {
      setSubmitError(toAppError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const fieldStatus = (field: AuthFieldName) => {
    const message = fieldErrors[field];
    return message ? { type: 'error' as const, message } : undefined;
  };

  return (
    <VStack
      as="main"
      minHeight="100dvh"
      padding={4}
      hAlign="center"
      vAlign="center"
    >
      <VStack width="100%" maxWidth={440} gap={4}>
        <VStack gap={1} hAlign="center">
          <Heading level={1}>Phòng vote &amp; bốc thăm</Heading>
          <Text type="supporting" color="secondary" as="p" justify="center">
            Đăng nhập hoặc tạo tài khoản để tham gia phòng cùng bạn bè
          </Text>
        </VStack>

        {pendingRoomCode ? (
          <Banner
            status="info"
            title={`Bạn đang mở lời mời vào phòng ${pendingRoomCode}`}
            description="Đăng nhập hoặc đăng ký tài khoản xong hệ thống sẽ tự động đưa bạn vào phòng."
            container="card"
          />
        ) : null}

        <Card padding={6} width="100%">
          <VStack gap={5}>
            <SegmentedControl
              value={mode}
              onChange={handleModeChange}
              label="Chọn chế độ đăng nhập hoặc đăng ký"
              layout="fill"
              size="md"
            >
              <SegmentedControlItem value="signin" label="Đăng nhập" />
              <SegmentedControlItem value="signup" label="Đăng ký" />
            </SegmentedControl>

            {submitError ? (
              <Banner
                status="error"
                title={submitError.title}
                description={`${submitError.message} ${submitError.actionHint}`}
                container="card"
                role="alert"
              />
            ) : null}

            {confirmationEmail ? (
              <Banner
                status="success"
                title="Đăng ký thành công — cần xác nhận email"
                description={`Chúng tôi đã gửi liên kết xác nhận tới ${confirmationEmail}. Hãy mở hộp thư (kể cả mục Spam), bấm xác nhận rồi đăng nhập lại.`}
                container="card"
                role="status"
              />
            ) : null}

            <form onSubmit={handleSubmit} noValidate>
              <FormLayout direction="vertical">
                {mode === 'signup' ? (
                  <TextInput
                    label="Biệt danh"
                    value={nickname}
                    onChange={(value) => handleFieldChange('nickname', value)}
                    onBlur={() => handleFieldBlur('nickname')}
                    htmlName="nickname"
                    autoComplete="nickname"
                    placeholder="VD: MinhGà"
                    description="Tên hiển thị của bạn trong phòng (2–30 ký tự)."
                    isRequired
                    size="lg"
                    width="100%"
                    status={fieldStatus('nickname')}
                  />
                ) : null}

                <TextInput
                  type="email"
                  label="Email"
                  value={email}
                  onChange={(value) => handleFieldChange('email', value)}
                  onBlur={() => handleFieldBlur('email')}
                  htmlName="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="ban@example.com"
                  isRequired
                  size="lg"
                  width="100%"
                  status={fieldStatus('email')}
                />

                <TextInput
                  type="password"
                  label="Mật khẩu"
                  value={password}
                  onChange={(value) => handleFieldChange('password', value)}
                  onBlur={() => handleFieldBlur('password')}
                  htmlName="password"
                  autoComplete={
                    mode === 'signin' ? 'current-password' : 'new-password'
                  }
                  placeholder="Ít nhất 6 ký tự"
                  isRequired
                  size="lg"
                  width="100%"
                  status={fieldStatus('password')}
                />

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  width="100%"
                  isLoading={isSubmitting}
                  label={mode === 'signin' ? 'Đăng nhập' : 'Tạo tài khoản'}
                />
              </FormLayout>
            </form>
          </VStack>
        </Card>
      </VStack>
    </VStack>
  );
}
