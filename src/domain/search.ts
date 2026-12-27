import { categoryName, normalize } from './categories'
import type { Area, Entry, EntryKind } from './model'
import { formatDate, MONTH_NAMES } from './periods'

export type SearchQuery = { text: string; kind?: EntryKind; area?: Area; category?: string; from?: string; to?: string }
const haystack = (e: Entry) => normalize([
  e.party, e.reference, e.note, categoryName(e.category), e.area, e.method, formatDate(e.date),
  MONTH_NAMES[Number(e.date.slice(5, 7)) - 1], e.date.slice(0, 4), (e.amountCents / 100).toFixed(2).replace('.', ','),
].join(' '))

export function search(entries: Entry[], q: SearchQuery): Entry[] {
  const words = normalize(q.text).split(' ').filter(Boolean)
  return entries
    .filter((e) => !e.deleted && (!q.kind || e.kind === q.kind) && (!q.area || e.area === q.area) && (!q.category || e.category === q.category)
      && (!q.from || e.date >= q.from) && (!q.to || e.date <= q.to))
    .filter((e) => {
      const h = haystack(e)
      return words.every((w) => h.includes(w))
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
}
