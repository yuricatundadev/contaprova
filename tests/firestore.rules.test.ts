// @vitest-environment node
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore'

let env: RulesTestEnvironment
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-contaprova', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } })
})
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins/chefe'), {}))
})
afterAll(() => env.cleanup())
const as = (uid: string) => env.authenticatedContext(uid).firestore()
const guest = () => env.unauthenticatedContext().firestore()
const account = () => ({ createdAt: serverTimestamp(), policyVersion: '2026-12-27' })
const review = (over = {}) => ({ rating: 5, text: 'Muito bom', updatedAt: serverTimestamp(), ...over })
const day = '2026-12-27'

test('visitante não lê nem grava nada', async () => {
  for (const path of ['accounts/ana', 'usage/ana', 'reviews/ana', 'admins/chefe', 'outra/coisa']) await assertFails(getDoc(doc(guest(), path)))
  await assertFails(setDoc(doc(guest(), 'reviews/ana'), review()))
})
test('cada pessoa grava, vê e apaga só o que é seu', async () => {
  for (const [name, data] of [['accounts', account()], ['usage', { day }], ['reviews', review()]] as const) {
    await assertSucceeds(setDoc(doc(as('ana'), name, 'ana'), data))
    await assertFails(setDoc(doc(as('bia'), name, 'ana'), data))
    await assertFails(getDoc(doc(as('bia'), name, 'ana')))
    await assertFails(getDocs(collection(as('ana'), name)))
    await assertFails(deleteDoc(doc(as('bia'), name, 'ana')))
    await assertSucceeds(getDoc(doc(as('ana'), name, 'ana')))
    await assertSucceeds(deleteDoc(doc(as('ana'), name, 'ana')))
  }
})
test('formato e tamanho limitados', async () => {
  const mine = (name: string) => doc(as('ana'), name, 'ana')
  for (const bad of [{ rating: 0 }, { rating: 6 }, { rating: 4.5 }, { rating: '5' }, { text: 'x'.repeat(1001) }, { extra: 1 }, { updatedAt: 1 }]) await assertFails(setDoc(mine('reviews'), review(bad)))
  await assertSucceeds(setDoc(mine('reviews'), review({ text: 'x'.repeat(1000) })))
  for (const bad of [{ day: 'ontem' }, { day, valor: 10 }, { day: 20261227 }]) await assertFails(setDoc(mine('usage'), bad))
  await assertFails(setDoc(mine('accounts'), { ...account(), email: 'a@exemplo.com' }))
})
test('data de criação da conta não muda', async () => {
  const mine = doc(as('ana'), 'accounts/ana')
  await assertSucceeds(setDoc(mine, account()))
  await assertFails(setDoc(mine, account()))
})
test('ninguém vira administrador pelo app', async () => {
  await assertFails(setDoc(doc(as('ana'), 'admins/ana'), {}))
  await assertFails(setDoc(doc(as('chefe'), 'admins/ana'), {}))
  await assertFails(getDoc(doc(as('ana'), 'admins/chefe')))
  await assertSucceeds(getDoc(doc(as('ana'), 'admins/ana')))
})
test('só o administrador vê os totais e as avaliações', async () => {
  await setDoc(doc(as('ana'), 'usage/ana'), { day })
  await setDoc(doc(as('ana'), 'reviews/ana'), review())
  const active = (uid: string) => getCountFromServer(query(collection(as(uid), 'usage'), where('day', '>=', '2026-12-20')))
  expect((await assertSucceeds(active('chefe'))).data().count).toBe(1)
  await assertFails(active('ana'))
  await assertSucceeds(getDocs(collection(as('chefe'), 'reviews')))
  await assertFails(setDoc(doc(as('chefe'), 'reviews/ana'), review({ rating: 1 })))
})
