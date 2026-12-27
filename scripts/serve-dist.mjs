// Serve a versão final com os mesmos cabeçalhos de segurança da Hostinger, para os testes.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' }
const headers = Object.fromEntries([...readFileSync('public/.htaccess', 'utf8').matchAll(/^Header always set (\S+) "(.*)"$/gm)].map((m) => [m[1], m[2]]).filter(([k]) => k !== 'Strict-Transport-Security'))
createServer((req, res) => {
  const path = normalize(new URL(req.url, 'http://x').pathname)
  let file = join('dist', path)
  if (!existsSync(file) || statSync(file).isDirectory()) file = path === '/' ? 'dist/index.html' : ''
  if (!file) return res.writeHead(404, headers).end()
  res.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(res)
}).listen(4173)
