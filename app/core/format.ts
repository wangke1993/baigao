import { API_BASE } from '@/core/env'

/** 分 → 元，固定两位小数 */
export function formatMoney(fen: number | string | null | undefined): string {
  const value = Number(fen)
  if (!Number.isFinite(value)) {
    return '0.00'
  }
  return (value / 100).toFixed(2)
}

function pad(value: number): string {
  return value < 10 ? '0' + value : String(value)
}

/** 兼容后端日期字符串 / 时间戳 / Date */
export function formatDate(
  value: string | number | Date | null | undefined,
  template: string = 'YYYY-MM-DD HH:mm'
): string {
  if (!value) {
    return '-'
  }
  const date = value instanceof Date ? value : new Date(value)
  const time = date.getTime()
  if (!Number.isFinite(time)) {
    return '-'
  }
  return template
    .replace('YYYY', String(date.getFullYear()))
    .replace('MM', pad(date.getMonth() + 1))
    .replace('DD', pad(date.getDate()))
    .replace('HH', pad(date.getHours()))
    .replace('mm', pad(date.getMinutes()))
    .replace('ss', pad(date.getSeconds()))
}

/** 相对路径补全为可访问地址；空值回退默认头像 */
export function assetUrl(path?: string | null): string {
  if (!path) {
    return '/static/background/default-user.png'
  }
  if (path.indexOf('http://') === 0 || path.indexOf('https://') === 0 || path.indexOf('data:') === 0) {
    return path
  }
  if (path.indexOf('/static/') === 0) {
    return path
  }
  if (path.charAt(0) !== '/') {
    return API_BASE + '/' + path
  }
  return API_BASE + path
}
