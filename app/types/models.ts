export interface ApiResult<T> {
  status: number
  data: T
  message: string
}

export interface PageResult<T> {
  list: T[]
  total?: number
  pageIndex?: number
  pageSize?: number
}

export interface MemberInfo {
  UUID: string
  _id?: string
  userName?: string
  avatar?: string
  phoneNumber?: string
  openId?: string
  memberQR?: string
  rank?: string
  rankName?: string
  sex?: number
}

export interface WalletInfo {
  UUID: string
  bindUserUUID?: string
  balance: number
  totalIncome?: number
  totalExpense?: number
}

export interface WalletLogItem {
  UUID?: string
  remarks: string
  addDate: string
  logType: string | number
  logTypeText: string
  amount: number
  balance: number
}

export interface WithdrawalItem {
  UUID?: string
  amount: number
  status: string | number
  statusText: string
  rejectReason?: string
  addDate: string
  withdrawalNo?: string
}

export interface ArticleDetail {
  articleName: string
  content: string
}

export interface SystemConfigItem {
  confSelect: string
  confValue: string
}
