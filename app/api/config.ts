import { get } from '@/core/http'
import type { SystemConfigItem } from '@/types/models'

/** 按字典 code 批量取系统配置，多个 code 用逗号隔开 */
export function getSystemConfig(codes: string) {
  return get<SystemConfigItem[]>('/systemConfig/getSystemConfigDetail/' + codes)
}
