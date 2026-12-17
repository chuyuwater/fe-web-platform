/** 11 位大陆手机号格式 */
export const PHONE_PATTERN = /^1[3-9]\d{9}$/

/**
 * 手机号脱敏：保留前 3 位与后 4 位，如 182****5470。
 * 非 11 位纯数字（如后端已返回脱敏串）原样返回，避免二次处理。
 */
export function maskPhone(phone?: string | null): string {
  const raw = (phone || '').trim()
  if (!raw)
    return ''
  if (!/^\d{11}$/.test(raw))
    return raw
  return `${raw.slice(0, 3)}****${raw.slice(-4)}`
}
