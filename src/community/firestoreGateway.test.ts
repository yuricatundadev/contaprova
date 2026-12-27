const order: string[] = []
vi.mock('../auth/firebaseGateway', () => ({ firebaseApp: () => ({}) }))
vi.mock('firebase/auth', () => ({ getAuth: () => ({ authStateReady: async () => { await Promise.resolve(); order.push('login pronto') } }) }))
vi.mock('firebase/firestore/lite', () => ({
  getFirestore: () => ({}), doc: () => ({}), setDoc: async () => { order.push('gravou') }, deleteDoc: async () => { order.push('apagou') }, serverTimestamp: () => 0,
}))
import { firestoreGateway } from './firestoreGateway'

test('espera o login ser restaurado antes de falar com o banco', async () => {
  await firestoreGateway.touch('u', '2026-12-27')
  await firestoreGateway.forgetUse('u')
  expect(order).toEqual(['login pronto', 'gravou', 'login pronto', 'apagou'])
})
