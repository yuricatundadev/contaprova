export type Review = { rating: number; text: string }
export type Stats = { accounts: number; active7: number; active30: number; reviews: (Review & { date: string })[]; average: number | null }
export interface CommunityGateway {
  ensureAccount(uid: string, policyVersion: string): Promise<void>
  touch(uid: string, day: string): Promise<void>
  forgetUse(uid: string): Promise<void>
  getReview(uid: string): Promise<Review | null>
  putReview(uid: string, rating: number, text: string): Promise<void>
  isAdmin(uid: string): Promise<boolean>
  stats(today: string): Promise<Stats>
  erase(uid: string): Promise<void>
}
export const MAX_REVIEW = 1000
const KEY = 'contaprova-uso'

export function createCommunity(gateway: CommunityGateway) {
  return {
    ...gateway,
    /** Só a data, no máximo uma vez por dia, e só com permissão. Nunca interrompe o uso do app. */
    async registerUse(uid: string, allowed: boolean, day: string) {
      const last = localStorage.getItem(KEY)
      if (last === `${uid}:${day}` && allowed) return
      try {
        if (!allowed) {
          if (!last?.startsWith(`${uid}:`)) return
          await gateway.forgetUse(uid)
          return localStorage.removeItem(KEY)
        }
        await gateway.touch(uid, day)
        localStorage.setItem(KEY, `${uid}:${day}`)
      } catch { /* tenta de novo na próxima abertura */ }
    },
    sendReview: (uid: string, rating: number, text: string) => gateway.putReview(uid, rating, text.trim().slice(0, MAX_REVIEW)),
  }
}
export type Community = ReturnType<typeof createCommunity>
