import { ref } from 'vue'

export interface PagingOptions<T> {
  pageSize?: number
  fetcher: (pageIndex: number, pageSize: number) => Promise<{ list: T[]; total?: number }>
}

export function usePaging<T>(options: PagingOptions<T>) {
  const pageSize = options.pageSize || 20
  const list = ref<T[]>([])
  const pageIndex = ref(1)
  const loading = ref(false)
  const finished = ref(false)
  const total = ref(0)
  const error = ref('')

  let requestId = 0

  async function load(reset: boolean): Promise<void> {
    if (loading.value) {
      return
    }
    if (!reset && finished.value) {
      return
    }
    const current = reset ? 1 : pageIndex.value
    const rid = ++requestId
    loading.value = true
    error.value = ''
    try {
      const result = await options.fetcher(current, pageSize)
      if (rid !== requestId) {
        return
      }
      const rows = result.list || []
      total.value = result.total === undefined ? rows.length : result.total
      if (reset) {
        list.value = rows
        pageIndex.value = 2
      } else {
        list.value = list.value.concat(rows)
        pageIndex.value = pageIndex.value + 1
      }
      finished.value = rows.length < pageSize || list.value.length >= total.value
    } catch (e) {
      if (rid === requestId) {
        error.value = '加载失败，请重试'
      }
    } finally {
      if (rid === requestId) {
        loading.value = false
      }
    }
  }

  function refresh(): Promise<void> {
    finished.value = false
    pageIndex.value = 1
    return load(true)
  }

  function loadMore(): Promise<void> {
    return load(false)
  }

  return {
    list,
    pageIndex,
    loading,
    finished,
    total,
    error,
    refresh,
    loadMore
  }
}
