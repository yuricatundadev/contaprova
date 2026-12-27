import { readConfig } from './config'

test('aponta a variável que falta', () => {
  expect(() => readConfig({})).toThrow('VITE_FIREBASE_API_KEY')
})
test('monta a configuração', () => {
  expect(readConfig({ VITE_FIREBASE_API_KEY: 'a', VITE_FIREBASE_AUTH_DOMAIN: 'b', VITE_FIREBASE_PROJECT_ID: 'c', VITE_FIREBASE_APP_ID: 'd' }))
    .toEqual({ apiKey: 'a', authDomain: 'b', projectId: 'c', appId: 'd' })
})
