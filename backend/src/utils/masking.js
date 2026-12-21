/**
 * Che thông tin nhạy cảm (SĐT, ngày sinh, BHYT), chỉ để lộ 3 ký tự cuối.
 */
function maskKeepLast3(value) {
  if (value === null || value === undefined || value === '') return value ?? null;
  const raw = value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  const str = raw.trim();
  if (!str) return null;
  if (str.length <= 3) return str;
  return '*'.repeat(str.length - 3) + str.slice(-3);
}

module.exports = {
  maskKeepLast3,
};
