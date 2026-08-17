/**
 * 页面元数据持久化存储层。
 * 当前基于 localStorage 实现，后续可平滑替换为后端接口。
 * 保存的内容即完整页面元数据：结构、属性、位置尺寸、字段名、页面设置。
 */
import type { PageSchema } from '@/types/schema'

const STORAGE_PREFIX = 'lowcode-page:'
/** 记录最近保存的 pageId，用于启动时恢复 */
const LAST_KEY = 'lowcode:last-page-id'

/** 已保存页面的摘要信息（用于列表展示） */
export interface SavedPageMeta {
  pageId: string
  pageName: string
  savedAt: string
}

interface StoredPayload {
  savedAt: string
  schema: PageSchema
}

function storageKey(pageId: string): string {
  return `${STORAGE_PREFIX}${pageId}`
}

/** 保存页面元数据 */
export function savePage(schema: PageSchema): SavedPageMeta {
  const payload: StoredPayload = {
    savedAt: new Date().toISOString(),
    schema,
  }
  localStorage.setItem(storageKey(schema.pageId), JSON.stringify(payload))
  localStorage.setItem(LAST_KEY, schema.pageId)
  return { pageId: schema.pageId, pageName: schema.pageName, savedAt: payload.savedAt }
}

/** 按 pageId 加载页面元数据 */
export function loadPage(pageId: string): PageSchema | null {
  const raw = localStorage.getItem(storageKey(pageId))
  if (!raw) return null
  try {
    const payload = JSON.parse(raw) as StoredPayload
    return payload.schema ?? null
  } catch {
    return null
  }
}

/** 加载最近一次保存的页面 */
export function loadLatestPage(): PageSchema | null {
  const lastId = localStorage.getItem(LAST_KEY)
  if (!lastId) return null
  return loadPage(lastId)
}

/** 列出所有已保存页面的摘要 */
export function listSavedPages(): SavedPageMeta[] {
  const result: SavedPageMeta[] = []
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i)
    if (!key || !key.startsWith(STORAGE_PREFIX)) continue
    const raw = localStorage.getItem(key)
    if (!raw) continue
    try {
      const payload = JSON.parse(raw) as StoredPayload
      result.push({
        pageId: payload.schema.pageId,
        pageName: payload.schema.pageName,
        savedAt: payload.savedAt,
      })
    } catch {
      // 跳过损坏的记录
    }
  }
  return result.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))
}

/** 删除已保存页面 */
export function deletePage(pageId: string): void {
  localStorage.removeItem(storageKey(pageId))
  if (localStorage.getItem(LAST_KEY) === pageId) {
    localStorage.removeItem(LAST_KEY)
  }
}
