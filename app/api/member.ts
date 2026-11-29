import { get } from '@/core/http'
import type { WalletInfo } from '@/types/models'

/** 当前登录会员的钱包 */
export function getMyWallet() {
  return get<WalletInfo>('/member/getMemberWallet')
}
