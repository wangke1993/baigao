import { get } from '@/core/http'
import type { ArticleDetail } from '@/types/models'

/** 已发布文章详情（无需登录） */
export function getArticle(id: string) {
  return get<ArticleDetail>('/article/getReleaseDetail/' + id)
}
