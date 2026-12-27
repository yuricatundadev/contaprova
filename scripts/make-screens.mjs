// Gera docs/imagens/telas.png com a demonstração. Requer `npm run build` e `node scripts/serve-dist.mjs`.
import { chromium } from '@playwright/test'
const URL = 'http://localhost:4173'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, locale: 'pt-BR', timezoneId: 'America/Bahia' })
await page.goto(URL)
await page.getByRole('button', { name: 'Ver demonstração' }).click()
await page.getByRole('heading', { name: 'Olá, Rafa' }).waitFor()
await page.addStyleTag({ content: '.banner{display:none}' })
const shots = [await page.screenshot()]
await page.goto(`${URL}/#/buscar`)
await page.getByRole('searchbox').fill('torneira')
await page.getByRole('link', { name: /João/ }).first().click()
await page.getByRole('img', { name: /pix-demonstracao/ }).waitFor()
shots.push(await page.screenshot())
await page.goto(`${URL}/#/relatorios`)
await page.getByRole('heading', { name: 'Ganhos e gastos no período' }).evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 30))
await page.waitForTimeout(200)
shots.push(await page.screenshot())
await page.setViewportSize({ width: 1290, height: 860 })
await page.setContent(`<style>body{margin:0;height:860px;background:#1B2559;display:flex;gap:30px;align-items:center;justify-content:center}img{width:370px;border-radius:26px;display:block}</style>${shots.map((s) => `<img src="data:image/png;base64,${s.toString('base64')}">`).join('')}`)
await page.screenshot({ path: 'docs/imagens/telas.png' })
await browser.close()
