import type { MemberInfo } from '@/types/models'

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function base64ToBytes(input: string): number[] {
  let text = input.replace(/-/g, '+').replace(/_/g, '/')
  while (text.length % 4 !== 0) {
    text += '='
  }
  const bytes: number[] = []
  let buffer = 0
  let bits = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i)
    if (ch === '=') {
      break
    }
    const index = BASE64_CHARS.indexOf(ch)
    if (index < 0) {
      continue
    }
    buffer = (buffer << 6) | index
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >> bits) & 0xff)
    }
  }
  return bytes
}

function utf8Decode(bytes: number[]): string {
  let result = ''
  let i = 0
  while (i < bytes.length) {
    const b1 = bytes[i++]
    if (b1 < 0x80) {
      result += String.fromCharCode(b1)
    } else if (b1 < 0xe0) {
      const b2 = bytes[i++]
      result += String.fromCharCode(((b1 & 0x1f) << 6) | (b2 & 0x3f))
    } else if (b1 < 0xf0) {
      const b2 = bytes[i++]
      const b3 = bytes[i++]
      result += String.fromCharCode(((b1 & 0x0f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f))
    } else {
      const b2 = bytes[i++]
      const b3 = bytes[i++]
      const b4 = bytes[i++]
      let codePoint = ((b1 & 0x07) << 18) | ((b2 & 0x3f) << 12) | ((b3 & 0x3f) << 6) | (b4 & 0x3f)
      codePoint -= 0x10000
      result += String.fromCharCode(0xd800 + (codePoint >> 10), 0xdc00 + (codePoint & 0x3ff))
    }
  }
  return result
}

export function decodeBase64Utf8(value: string): string {
  return utf8Decode(base64ToBytes(value))
}

export interface JwtPayload {
  exp?: number
  iat?: number
  userInfo?: string
  [key: string]: any
}

export function decodeJwt<T = JwtPayload>(token: string): T | null {
  if (!token) {
    return null
  }
  const parts = token.split('.')
  if (parts.length < 2) {
    return null
  }
  try {
    return JSON.parse(decodeBase64Utf8(parts[1])) as T
  } catch (e) {
    return null
  }
}

export function isTokenValid(token: string): boolean {
  if (!token) {
    return false
  }
  const payload = decodeJwt<JwtPayload>(token)
  if (!payload) {
    return false
  }
  if (payload.exp && payload.exp * 1000 <= Date.now()) {
    return false
  }
  return true
}

export function memberFromToken(token: string): MemberInfo | null {
  const payload = decodeJwt<JwtPayload>(token)
  if (!payload || !payload.userInfo) {
    return null
  }
  try {
    return JSON.parse(decodeBase64Utf8(payload.userInfo)) as MemberInfo
  } catch (e) {
    return null
  }
}
