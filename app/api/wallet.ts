import { get, post } from '@/core/http'
import type { PageResult, WalletLogItem, WithdrawalItem } from '@/types/models'

export interface WalletLogQuery {
  pageIndex: number
  pageSize: number
  walletUUID?: string
  /** 1 收入 / -1 支出 / 空 全部 */
  logType?: string | number
}

export interface WithdrawalQuery {
  pageIndex: number
  pageSize: number
  /** '' 全部 / 0 待审核 / 2 被拒绝 / 1 已通过 */
  status?: string | number
}

/** 钱包流水分页 */
export function getWalletLogPage(query: WalletLogQuery) {
  return get<PageResult<WalletLogItem>>('/walletLog/getPage', query)
}

/** 申请提现（金额单位：分） */
export function applyWithdrawal(amountFen: number) {
  return post<any>('/withdrawalManagement/application/default/' + amountFen)
}

/** 当前会员提现记录分页 */
export function getWithdrawalPage(query: WithdrawalQuery) {
  return get<PageResult<WithdrawalItem>>('/withdrawalManagement/getPageByWeChat', query)
}
