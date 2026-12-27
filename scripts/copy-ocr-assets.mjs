// Copia os arquivos do reconhecimento de texto para o próprio app: nada é baixado de terceiros.
import { cpSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const dir = (name) => dirname(require.resolve(`${name}/package.json`))
mkdirSync('public/ocr', { recursive: true })
cpSync(join(dir('tesseract.js'), 'dist/worker.min.js'), 'public/ocr/worker.min.js')
const core = join(dir('tesseract.js-core'))
for (const f of readdirSync(core)) if (/lstm.*\.(js|wasm)$/.test(f)) cpSync(join(core, f), join('public/ocr', f))
cpSync(join(dir('@tesseract.js-data/por'), '4.0.0_best_int/por.traineddata.gz'), 'public/ocr/por.traineddata.gz')
