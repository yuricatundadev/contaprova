// Comprovantes inventados para os testes. Nenhum documento real entra no repositório.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { PDFDocument, StandardFonts } from 'pdf-lib'

const PIX = ['Comprovante de Pix', 'Valor R$ 1.234,56', 'Data 05/03/2026 14:22', 'Origem', 'Nome Cliente Exemplo', 'Destino', 'Nome João da Silva Exemplo']
const NOTA = ['NFC-e', 'POSTO EXEMPLO LTDA', 'Tarifa R$ 2,00', 'Desconto R$ 5,00', 'VALOR TOTAL R$ 120,00', '10/03/2026']
mkdirSync('tests/fixtures', { recursive: true })
const browser = await chromium.launch()
const draw = async (lines) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 80 + lines.length * 70 } })
  await page.setContent(`<body style="margin:40px;font:34px/70px sans-serif;background:#fff">${lines.map((l) => `<div>${l}</div>`).join('')}`)
  return page.screenshot()
}
writeFileSync('tests/fixtures/nota.png', await draw(NOTA))
const text = await PDFDocument.create()
const font = await text.embedFont(StandardFonts.Helvetica)
const page = text.addPage()
PIX.forEach((l, i) => page.drawText(l, { x: 50, y: 760 - i * 28, size: 16, font }))
writeFileSync('tests/fixtures/pix-texto.pdf', await text.save())
const scan = await PDFDocument.create()
const img = await scan.embedPng(await draw(PIX))
scan.addPage([600, 420]).drawImage(img, { x: 0, y: 0, width: 600, height: (600 * img.height) / img.width })
writeFileSync('tests/fixtures/pix-digitalizado.pdf', await scan.save())
await browser.close()
