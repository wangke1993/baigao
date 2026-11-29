export function getStorage<T>(key: string, fallback: T | null = null): T | null {
  try {
    const value = uni.getStorageSync(key)
    if (value === '' || value === null || value === undefined) {
      return fallback
    }
    return value as T
  } catch (e) {
    return fallback
  }
}

export function setStorage(key: string, value: any): void {
  try {
    uni.setStorageSync(key, value)
  } catch (e) {
    // 存储失败不阻断主流程
  }
}

export function removeStorage(key: string): void {
  try {
    uni.removeStorageSync(key)
  } catch (e) {
    // ignore
  }
}
