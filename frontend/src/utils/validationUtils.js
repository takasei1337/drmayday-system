/**
 * Live Input Validation Utilities (Trạng thái nhập liệu theo điều kiện)
 * Evaluates password constraints & Vietnamese phone format in real time so UI controls
 * can visually transition states as conditions are satisfied.
 */

export const PASSWORD_RULES = [
  {
    key: 'minLength',
    label: 'Ít nhất 8 ký tự',
    required: true,
    test: (val) => String(val || '').length >= 8,
  },
  {
    key: 'hasUpper',
    label: 'Có ít nhất 1 chữ hoa (A-Z)',
    required: true,
    test: (val) => /[A-Z]/.test(String(val || '')),
  },
  {
    key: 'hasLower',
    label: 'Có ít nhất 1 chữ thường (a-z)',
    required: true,
    test: (val) => /[a-z]/.test(String(val || '')),
  },
  {
    key: 'hasNumber',
    label: 'Có ít nhất 1 chữ số (0-9)',
    required: true,
    test: (val) => /[0-9]/.test(String(val || '')),
  },
  {
    key: 'hasSpecial',
    label: 'Có ký tự đặc biệt (@, #, $, !...) — khuyến nghị',
    required: false,
    test: (val) => /[^A-Za-z0-9]/.test(String(val || '')),
  },
];

/**
 * Evaluate live password rule progress and confirm-password state.
 */
export function evaluatePasswordRules(password = '', confirmPassword = undefined) {
  const pwd = String(password || '');
  const results = PASSWORD_RULES.map((rule) => ({
    key: rule.key,
    label: rule.label,
    required: rule.required,
    passed: rule.test(pwd),
  }));

  const requiredPassed = results.filter((r) => r.required && r.passed).length;
  const requiredTotal = results.filter((r) => r.required).length;
  const totalPassed = results.filter((r) => r.passed).length;

  let strength = 'empty';
  let strengthLabel = 'Chưa nhập mật khẩu';
  if (pwd.length > 0) {
    if (totalPassed <= 1) {
      strength = 'weak';
      strengthLabel = 'Yếu';
    } else if (totalPassed === 2 || !results[0].passed) {
      strength = 'fair';
      strengthLabel = 'Trung bình';
    } else if (requiredPassed === requiredTotal && totalPassed === 4) {
      strength = 'good';
      strengthLabel = 'Đạt chuẩn';
    } else if (requiredPassed === requiredTotal && totalPassed === 5) {
      strength = 'strong';
      strengthLabel = 'Rất mạnh';
    } else {
      strength = 'fair';
      strengthLabel = 'Chưa đủ điều kiện';
    }
  }

  const hasConfirm = confirmPassword !== undefined;
  const confirmVal = hasConfirm ? String(confirmPassword || '') : '';
  const confirmChecked = hasConfirm && confirmVal.length > 0;
  const confirmMatches = hasConfirm && pwd.length > 0 && confirmVal === pwd;

  return {
    rules: results,
    requiredPassed,
    requiredTotal,
    totalPassed,
    score: totalPassed,
    strength,
    strengthLabel,
    isValid: requiredPassed === requiredTotal,
    confirmChecked,
    confirmMatches,
  };
}

/**
 * Validate Vietnamese 10-digit phone number (03, 05, 07, 08, 09).
 * Prevents premature error feedback while the user is still typing valid digits.
 */
export function validateVietnamesePhone(rawPhone = '') {
  const normalized = String(rawPhone || '').replace(/\s+/g, '').trim();
  if (!normalized) {
    return {
      normalized,
      isValid: false,
      state: 'empty',
      message: 'Vui lòng nhập số điện thoại.',
    };
  }
  if (!/^\d+$/.test(normalized)) {
    return {
      normalized,
      isValid: false,
      state: 'invalid',
      message: 'Số điện thoại không hợp lệ.',
    };
  }
  if (normalized.length < 10) {
    return {
      normalized,
      isValid: false,
      state: 'incomplete',
      message: 'Số điện thoại không hợp lệ.',
    };
  }
  if (!/^(03|05|07|08|09)\d{8}$/.test(normalized)) {
    return {
      normalized,
      isValid: false,
      state: 'invalid',
      message: 'Số điện thoại không hợp lệ.',
    };
  }
  return {
    normalized,
    isValid: true,
    state: 'valid',
    message: '',
  };
}
