import { get, post } from '@/core/http'

export interface QrLoginResult {
  QR: string
  key: string
}

export interface RegisterPayload {
  openId: string
  userName: string
  avatar: string
  sex?: number
}

/** 小程序静默登录（已有会员） */
export function wechatLogin(code: string) {
  return post<string>('/auth/weChat/login/' + code)
}

/** 小程序登录即注册（新会员自动创建） */
export function wechatLoginRegistration(code: string) {
  return post<string>('/auth/weChat/loginRegistration/' + code)
}

/** 刷新 token */
export function refreshToken() {
  return post<string>('/auth/weChat/loginRefresh')
}

/** 新会员补充头像 / 昵称 */
export function registerMember(payload: RegisterPayload) {
  return post<string>('/auth/weChat/register', payload)
}

/** 小程序获取手机号 */
export function bindWechatPhone(code: string) {
  return post<string>('/auth/weChat/phoneNumber/' + code)
}

/** 小程序扫码后确认授权其他端登录 */
export function qrAuthorize(key: string) {
  return get<any>('/auth/weChat/QRAuthorize/' + key)
}

/** 生成其他端登录二维码（微信太阳码） */
export function createLoginQr(page: string) {
  return get<QrLoginResult>('/wechat/createLoginQRUrl', { page })
}

/** 轮询扫码状态：AWAIT / SCAN / AUTHORIZE;<jwt> / EXPIRE */
export function checkLoginQr(key: string) {
  return get<string>('/wechat/checkLoginQr/' + key)
}

/** 标记二维码已被扫描 */
export function markQrScanned(key: string) {
  return get<any>('/wechat/changeQRStatusToSCAN', { loginKey: key })
}
