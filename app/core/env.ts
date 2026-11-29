/** 应用常量与运行环境配置（唯一改 API 域名的地方） */
export const APP_NAME = '窗帘通'

/** 本地存储 key */
export const TOKEN_KEY = 'CT_TOKEN'

/** 开发环境接口地址 */
const DEV_API = 'http://localhost:3001'

/** 生产环境接口地址 */
const PROD_API = 'https://clt.kmolrobot.cn/api'

export const IS_DEV = process.env.NODE_ENV === 'development'

export const API_BASE = IS_DEV ? DEV_API : PROD_API
