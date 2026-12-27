// Gera os PNGs do ícone a partir de public/icone.svg.
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
const svg = readFileSync('public/icone.svg', 'utf8')
const browser = await chromium.launch()
for (const [name, size, square] of [['icone-192', 192], ['icone-512', 512], ['icone-mascara-512', 512, true], ['icone-apple-180', 180, true]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${square ? svg.replace('rx="112"', '') : svg}`)
  await page.screenshot({ path: `public/${name}.png`, omitBackground: true })
}
await browser.close()
