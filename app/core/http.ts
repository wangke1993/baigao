import { API_BASE, TOKEN_KEY } from '@/core/env'
import { getStorage, removeStorage } from '@/core/storage'
import type { ApiResult } from '@/types/models'

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

export interface RequestOptions {
  /** 是否自动 toast 错误，默认 true */
  showError?: boolean
}

export class HttpError extends Error {
  code: number

  constructor(message: string, code: number) {
    super(message)
    this.code = code
  }
}

function redirectToLogin(): void {
  try {
    const pages = getCurrentPages()
    removeStorage(TOKEN_KEY)
    const current = pages.length > 0 ? String((pages[pages.length - 1] as any).route || '').replace(/^\//, '') : ''
    if (current === 'pages/login/index') {
      return
    }
    uni.navigateTo({ url: '/pages/login/index' })
  } catch (e) {
    // ignore
  }
}

export function request<T>(
  method: HttpMethod,
  path: string,
  data?: any,
  options: RequestOptions = {}
): Promise<ApiResult<T>> {
  return new Promise((resolve, reject) => {
    const token = getStorage<string>(TOKEN_KEY, '')
    const header: Record<string, string> = {
      'Content-Type': 'application/json'
    }
    if (token) {
      header.Authorization = 'Bearer ' + token
    }
    uni.request({
      url: API_BASE + path,
      method,
      data: data || {},
      header,
      success: (res) => {
        const body = res.data as ApiResult<T>
        if (!body || typeof body !== 'object' || typeof body.status !== 'number') {
          reject(new HttpError('响应格式异常', -1))
          return
        }
        if (body.status === 1) {
          resolve(body)
          return
        }
        if (res.statusCode === 401) {
          redirectToLogin()
        }
        if (options.showError !== false) {
          uni.showToast({ title: body.message || '请求失败', icon: 'none' })
        }
        reject(new HttpError(body.message || '请求失败', body.status))
      },
      fail: (err) => {
        if (options.showError !== false) {
          uni.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
        }
        reject(new HttpError((err as any).errMsg || '网络异常', -1))
      }
    })
  })
}

export function get<T>(path: string, params?: any, options?: RequestOptions): Promise<ApiResult<T>> {
  return request<T>('GET', path, params, options)
}

export function post<T>(path: string, data?: any, options?: RequestOptions): Promise<ApiResult<T>> {
  return request<T>('POST', path, data, options)
}

export function uploadImage(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const token = getStorage<string>(TOKEN_KEY, '')
    const header: Record<string, string> = {}
    if (token) {
      header.Authorization = 'Bearer ' + token
    }
    uni.uploadFile({
      url: API_BASE + '/file/upload',
      filePath,
      name: 'file',
      header,
      success: (res) => {
        try {
          const body = JSON.parse(res.data as string) as ApiResult<any>
          if (body.status === 1 && body.data && body.data.url) {
            resolve(body.data.url as string)
          } else {
            reject(new HttpError(body.message || '上传失败', body.status))
          }
        } catch (e) {
          reject(new HttpError('上传响应解析失败', -1))
        }
      },
      fail: (err) => {
        reject(new HttpError((err as any).errMsg || '上传失败', -1))
      }
    })
  })
}
