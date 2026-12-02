import { describe, expect, it } from 'vitest';
import { mapErrorToVietnamese } from './errors.ts';

describe('mapErrorToVietnamese', () => {
  it('maps invalid login credentials to Vietnamese message without stack trace', () => {
    const mapped = mapErrorToVietnamese({
      code: 'invalid_credentials',
      message: 'Invalid login credentials',
      status: 400,
    });

    expect(mapped.title).toBe('Đăng nhập thất bại');
    expect(mapped.message).toContain('Email hoặc mật khẩu');
    expect(mapped.actionHint.length).toBeGreaterThan(0);
  });

  it('maps unconfirmed email error', () => {
    const mapped = mapErrorToVietnamese({
      code: 'email_not_confirmed',
      message: 'Email not confirmed',
    });

    expect(mapped.title).toBe('Email chưa được xác nhận');
    expect(mapped.actionHint).toContain('Spam');
  });

  it('maps already-registered user error', () => {
    const mapped = mapErrorToVietnamese({
      message: 'User already registered',
    });

    expect(mapped.title).toBe('Email đã được đăng ký');
    expect(mapped.actionHint).toContain('Đăng nhập');
  });

  it('maps rate limit error by code or status 429', () => {
    const byCode = mapErrorToVietnamese({ code: 'over_request_rate_limit' });
    const byStatus = mapErrorToVietnamese({ status: 429, message: 'Too many' });

    expect(byCode.title).toBe('Thao tác quá nhanh');
    expect(byStatus.title).toBe('Thao tác quá nhanh');
  });

  it('maps network errors from TypeError', () => {
    const mapped = mapErrorToVietnamese(new TypeError('Failed to fetch'));

    expect(mapped.title).toBe('Mất kết nối máy chủ');
    expect(mapped.actionHint).toContain('Supabase');
  });

  it('maps Postgres and PostgREST error codes', () => {
    expect(mapErrorToVietnamese({ code: '42501' }).title).toBe(
      'Không có quyền thao tác',
    );
    expect(mapErrorToVietnamese({ code: '23505' }).title).toBe(
      'Dữ liệu đã tồn tại',
    );
    expect(mapErrorToVietnamese({ code: '23514' }).title).toBe(
      'Dữ liệu vượt quá quy định',
    );
    expect(mapErrorToVietnamese({ code: 'PGRST116' }).title).toBe(
      'Không tìm thấy dữ liệu',
    );
  });

  it('returns safe Vietnamese fallback for unknown errors without leaking raw text', () => {
    const sensitiveRaw = 'Error: internal secret stack at db.ts:99';
    const mapped = mapErrorToVietnamese(new Error(sensitiveRaw));

    expect(mapped.title).toBe('Đã xảy ra lỗi');
    expect(mapped.message).not.toContain('internal secret');
    expect(mapped.actionHint.length).toBeGreaterThan(0);
  });
});
