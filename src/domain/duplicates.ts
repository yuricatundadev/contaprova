import { normalize } from './categories'
import type { Entry } from './model'

type Candidate = { id?: string; amountCents: number | null; date: string; party: string; hash?: string }
export function findDuplicate(entries: Entry[], c: Candidate): Entry | undefined {
  const party = normalize(c.party)
  return entries.find((e) => !e.deleted && e.id !== c.id && (
    (c.hash && e.attachments.some((a) => a.hash === c.hash))
    || (party && e.amountCents === c.amountCents && e.date === c.date && normalize(e.party) === party)))
}
