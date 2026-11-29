import { useUser } from '@/store/user'

let redirecting = false

/** 页面级登录守卫：未登录跳登录页并返回 false */
export function ensureLogin(): boolean {
  const user = useUser()
  user.restore()
  if (user.state.token) {
    return true
  }
  if (redirecting) {
    return false
  }
  redirecting = true
  uni.navigateTo({ url: '/pages/login/index' })
  setTimeout(() => {
    redirecting = false
  }, 800)
  return false
}

export function goHome(): void {
  uni.switchTab({ url: '/pages/home/index' })
}

export function toLogin(): void {
  uni.navigateTo({ url: '/pages/login/index' })
}
