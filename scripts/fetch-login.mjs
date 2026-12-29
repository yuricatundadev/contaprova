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
function save(path, data) {
  const out = `dist/__/${path}`
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, data)
}
for (const [path, required] of [['auth/handler', true], ['auth/handler.js', true], ['auth/experiments.js', true], ['auth/iframe', true], ['auth/iframe.js', false], ['firebase/init.json', false]]) {
  const res = await fetch(`https://${project}.firebaseapp.com/__/${path}`)
  if (!res.ok) {
    if (required) throw new Error(`Não consegui baixar ${path}: ${res.status}`)
    console.log(`${path} não existe no Firebase (${res.status}).`)
    // Sem o Firebase Hosting iniciado, este arquivo não existe lá. O conteúdo é a própria configuração pública.
    if (path === 'firebase/init.json') save(path, JSON.stringify({
      apiKey: process.env.VITE_FIREBASE_API_KEY, appId: process.env.VITE_FIREBASE_APP_ID, projectId: project, authDomain: `${project}.firebaseapp.com`,
    }))
    continue
  }
  save(path, Buffer.from(await res.arrayBuffer()))
}
console.log('Páginas de login incluídas.')
