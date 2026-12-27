// Copia para dist/__ as páginas de apoio do login do Firebase. Assim o login usa o endereço do próprio app,
// necessário nos navegadores que bloqueiam armazenamento de terceiros.
// https://firebase.google.com/docs/auth/web/redirect-best-practices (opção 4)
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
const project = process.env.VITE_FIREBASE_PROJECT_ID
if (!project) {
  console.log('Sem projeto do Firebase: publicando só a demonstração.')
  process.exit(0)
}
if (!/^[a-z0-9-]+$/.test(project)) throw new Error('VITE_FIREBASE_PROJECT_ID inválido')
for (const [path, required] of [['auth/handler', true], ['auth/handler.js', true], ['auth/experiments.js', true], ['auth/iframe', true], ['auth/iframe.js', false], ['firebase/init.json', true]]) {
  const res = await fetch(`https://${project}.firebaseapp.com/__/${path}`)
  if (!res.ok) {
    if (required) throw new Error(`Não consegui baixar ${path}: ${res.status}`)
    continue
  }
  const out = `dist/__/${path}`
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, Buffer.from(await res.arrayBuffer()))
}
console.log('Páginas de login incluídas.')
