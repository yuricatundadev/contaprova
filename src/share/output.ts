import type { Entry } from '../domain/model'
import { categoryName } from '../domain/categories'
import { formatMoney } from '../domain/money'
import { formatDate } from '../domain/periods'
import type { Report } from '../domain/reports'

export function download(file: File) {
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
/** Abre o menu do aparelho. Onde não existe, baixa os arquivos. */
export async function shareFiles(files: File[], text?: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const data: ShareData = { files, ...(text ? { text } : {}) }
  if (navigator.canShare?.(data)) {
    try {
      await navigator.share(data)
      return 'shared'
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled'
    }
  }
  files.forEach(download)
  return 'downloaded'
}
export const summaryOf = (e: Entry) =>
  [`${formatMoney(e.amountCents)} em ${formatDate(e.date)}`, e.party, e.reference].filter(Boolean).join('\n')

/** As fontes padrão do PDF só aceitam caracteres latinos. */
const latin = (s: string) => s.replace(/[\u202F\u2009]/g, ' ').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '')

export async function mergeToPdf(files: Blob[], name: string): Promise<File> {
  const { PDFDocument } = await import('pdf-lib')
  const out = await PDFDocument.create()
  for (const f of files) {
    if (f.type === 'application/pdf') {
      const src = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true })
      for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p)
      continue
    }
    let image = f
    if (f.type === 'image/webp') image = await (await import('../receipts/image')).shrinkImage(f, 2000)
    const bytes = await image.arrayBuffer()
    const img = image.type === 'image/png' ? await out.embedPng(bytes) : await out.embedJpg(bytes)
    const page = out.addPage([595, 842])
    const s = Math.min(535 / img.width, 782 / img.height, 1)
    page.drawImage(img, { x: (595 - img.width * s) / 2, y: 812 - img.height * s, width: img.width * s, height: img.height * s })
  }
  return new File([new Uint8Array(await out.save())], name, { type: 'application/pdf' })
}

export async function reportToPdf(report: Report, title: string): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const [regular, bold] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)]
  const [ink, soft, blue, line] = [rgb(0.106, 0.145, 0.349), rgb(0.337, 0.376, 0.549), rgb(0.169, 0.267, 0.78), rgb(0.85, 0.87, 0.94)]
  let page = doc.addPage([595, 842])
  let y = 780
  const need = (h: number) => {
    if (y - h > 50) return
    page = doc.addPage([595, 842])
    y = 780
  }
  const text = (s: string, x: number, size: number, font = regular, color = ink) => page.drawText(latin(s), { x, y, size, font, color })
  const right = (s: string, x: number, size: number, font = regular, color = ink) => text(s, x - font.widthOfTextAtSize(latin(s), size), size, font, color)
  text('Contaprova', 48, 11, bold, blue); y -= 30
  text(title, 48, 22, bold); y -= 44
  for (const [i, [label, value]] of ([['Ganhos', report.earned], ['Gastos', report.spent], ['Sobrou', report.left]] as const).entries()) {
    text(label, 48 + i * 170, 11, regular, soft)
    page.drawText(latin(formatMoney(value)), { x: 48 + i * 170, y: y - 22, size: 17, font: bold, color: ink })
  }
  y -= 66
  const max = report.byCategory[0]?.total ?? 1
  const section = (heading: string, rows: { label: string; total: number; share: number }[]) => {
    need(70)
    text(heading, 48, 14, bold); y -= 26
    for (const r of rows) {
      need(26)
      text(r.label.slice(0, 34), 48, 11)
      page.drawRectangle({ x: 240, y: y - 1, width: Math.max(2, (r.total / max) * 150), height: 9, color: blue })
      right(`${Math.round(r.share * 100)}%`, 440, 11, regular, soft)
      right(formatMoney(r.total), 547, 11, bold)
      page.drawLine({ start: { x: 48, y: y - 9 }, end: { x: 547, y: y - 9 }, thickness: 0.5, color: line })
      y -= 24
    }
    y -= 18
  }
  section('Para onde foi', report.byCategory.map((c) => ({ ...c, label: categoryName(c.key) })))
  section('Quem mais recebeu', report.byParty.slice(0, 12))
  return new File([new Uint8Array(await doc.save())], 'relatorio-contaprova.pdf', { type: 'application/pdf' })
}
