export interface AppError {
  readonly title: string;
  readonly message: string;
  readonly actionHint: string;
}

interface ExtractedErrorDetails {
  readonly code: string;
  readonly message: string;
  readonly status: number | null;
}

const FALLBACK_ERROR: AppError = {
  title: 'Đã xảy ra lỗi',
  message: 'Hệ thống gặp sự cố ngoài ý muốn khi xử lý yêu cầu.',
  actionHint: 'Vui lòng thử lại sau ít phút.',
};

const NETWORK_ERROR: AppError = {
  title: 'Mất kết nối máy chủ',
  message: 'Không thể kết nối tới máy chủ Supabase.',
  actionHint:
    'Kiểm tra kết nối mạng hoặc chắc chắn dịch vụ Supabase đang chạy rồi thử lại.',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readStringField(record: Record<string, unknown>, key: string): string {
  const fieldValue = record[key];
  return typeof fieldValue === 'string' ? fieldValue : '';
}

function readStatusField(record: Record<string, unknown>): number | null {
  const statusValue = record['status'];
  return typeof statusValue === 'number' && Number.isFinite(statusValue)
    ? statusValue
    : null;
}

function extractErrorDetails(error: unknown): ExtractedErrorDetails {
  if (error instanceof Error) {
    const record: Record<string, unknown> = isRecord(error) ? error : {};
    return {
      code: readStringField(record, 'code').trim().toLowerCase(),
      message: error.message.trim().toLowerCase(),
      status: readStatusField(record),
    };
  }

  if (isRecord(error)) {
    return {
      code: readStringField(error, 'code').trim().toLowerCase(),
      message: readStringField(error, 'message').trim().toLowerCase(),
      status: readStatusField(error),
    };
  }

  if (typeof error === 'string') {
    return {
      code: '',
      message: error.trim().toLowerCase(),
      status: null,
    };
  }

  return { code: '', message: '', status: null };
}

function isNetworkError(details: ExtractedErrorDetails): boolean {
  const networkMarkers = [
    'failed to fetch',
    'networkerror',
    'load failed',
    'fetch failed',
    'network request failed',
    'econnrefused',
    'err_connection_refused',
  ];

  return networkMarkers.some((marker) => details.message.includes(marker));
}

function mapAuthError(details: ExtractedErrorDetails): AppError | null {
  if (
    details.code === 'invalid_credentials' ||
    details.message.includes('invalid login credentials')
  ) {
    return {
      title: 'Đăng nhập thất bại',
      message: 'Email hoặc mật khẩu chưa chính xác.',
      actionHint:
        'Kiểm tra lại thông tin đăng nhập hoặc chuyển sang tab Đăng ký nếu bạn chưa có tài khoản.',
    };
  }

  if (
    details.code === 'email_not_confirmed' ||
    details.message.includes('email not confirmed')
  ) {
    return {
      title: 'Email chưa được xác nhận',
      message: 'Tài khoản cần xác nhận email trước khi đăng nhập.',
      actionHint:
        'Mở hộp thư đến (hoặc mục Spam) và bấm vào liên kết xác nhận từ Supabase.',
    };
  }

  if (
    details.code === 'user_already_exists' ||
    details.code === 'email_exists' ||
    details.message.includes('user already registered')
  ) {
    return {
      title: 'Email đã được đăng ký',
      message: 'Địa chỉ email này đã có tài khoản trong hệ thống.',
      actionHint: 'Hãy chuyển sang tab Đăng nhập để vào ứng dụng.',
    };
  }

  if (
    details.code === 'weak_password' ||
    details.message.includes('password should be at least')
  ) {
    return {
      title: 'Mật khẩu chưa đủ mạnh',
      message: 'Mật khẩu cần tối thiểu 6 ký tự và đáp ứng yêu cầu bảo mật.',
      actionHint: 'Vui lòng nhập mật khẩu dài hơn rồi thử lại.',
    };
  }

  if (
    details.code === 'invalid_email' ||
    details.message.includes('unable to validate email address')
  ) {
    return {
      title: 'Email không hợp lệ',
      message: 'Địa chỉ email không đúng định dạng được hỗ trợ.',
      actionHint: 'Kiểm tra lại chính tả email rồi thử lại.',
    };
  }

  if (
    details.code === 'over_request_rate_limit' ||
    details.code === 'over_email_send_rate_limit' ||
    details.status === 429 ||
    details.message.includes('rate limit')
  ) {
    return {
      title: 'Thao tác quá nhanh',
      message: 'Hệ thống đang tạm giới hạn số lần gửi yêu cầu.',
      actionHint: 'Vui lòng đợi khoảng 1 phút rồi thử lại.',
    };
  }

  if (
    details.code === 'user_not_found' ||
    details.message.includes('user not found')
  ) {
    return {
      title: 'Không tìm thấy tài khoản',
      message: 'Không có tài khoản nào khớp với email đã nhập.',
      actionHint: 'Kiểm tra lại email hoặc chuyển sang tab Đăng ký.',
    };
  }

  if (
    details.code === 'session_not_found' ||
    details.code === 'refresh_token_not_found' ||
    details.message.includes('jwt expired')
  ) {
    return {
      title: 'Phiên đăng nhập hết hạn',
      message: 'Phiên làm việc hiện tại đã hết hạn hoặc không còn hợp lệ.',
      actionHint: 'Vui lòng đăng nhập lại để tiếp tục.',
    };
  }

  if (
    details.code === 'signup_disabled' ||
    details.message.includes('signups not allowed')
  ) {
    return {
      title: 'Tạm khóa đăng ký',
      message: 'Máy chủ hiện chưa mở tính năng tạo tài khoản mới.',
      actionHint:
        'Liên hệ quản trị viên hoặc bật đăng ký Email trong cấu hình Supabase Auth.',
    };
  }

  return null;
}

function mapDatabaseError(details: ExtractedErrorDetails): AppError | null {
  switch (details.code) {
    case '42501':
      return {
        title: 'Không có quyền thao tác',
        message: 'Bạn không có quyền thực hiện hành động này.',
        actionHint: 'Chỉ chủ phòng (host) hoặc chủ sở hữu dữ liệu mới được phép sửa.',
      };
    case '23505':
      return {
        title: 'Dữ liệu đã tồn tại',
        message: 'Bản ghi bạn vừa gửi bị trùng với dữ liệu hiện có.',
        actionHint: 'Thử lại với giá trị khác hoặc tải lại trạng thái phòng.',
      };
    case '23514':
      return {
        title: 'Dữ liệu vượt quá quy định',
        message: 'Giá trị nhập vào không đáp ứng ràng buộc hợp lệ của hệ thống.',
        actionHint: 'Kiểm tra lại độ dài văn bản hoặc dữ liệu rồi thử lại.',
      };
    case '23503':
      return {
        title: 'Dữ liệu liên quan không còn tồn tại',
        message: 'Phòng hoặc lựa chọn bạn đang thao tác đã bị xóa.',
        actionHint: 'Tải lại trang hoặc quay về màn hình chính.',
      };
    case 'pgrst116':
      return {
        title: 'Không tìm thấy dữ liệu',
        message: 'Không tìm thấy phòng hoặc bản ghi được yêu cầu.',
        actionHint: 'Kiểm tra lại mã phòng gồm 6 ký tự và thử lại.',
      };
    default:
      return null;
  }
}

export function mapErrorToVietnamese(error: unknown): AppError {
  const details = extractErrorDetails(error);

  if (isNetworkError(details)) {
    return NETWORK_ERROR;
  }

  return mapAuthError(details) ?? mapDatabaseError(details) ?? FALLBACK_ERROR;
}
