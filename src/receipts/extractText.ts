export type ExtractErrorCode = 'too-large' | 'unsupported' | 'pdf-password' | 'unreadable'
export class ExtractError extends Error {
  readonly code: ExtractErrorCode
  constructor(code: ExtractErrorCode) {
    super(code)
    this.code = code
  }
}
export type Extraction = { text: string; method: 'pdf-text' | 'ocr'; ms: number }
export type Engines = {
  pdfText(file: Blob): Promise<string>
  pdfToImages(file: Blob): Promise<Blob[]>
  ocr(image: Blob): Promise<string>
}
export const MAX_BYTES = 10 * 1024 * 1024
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const MIN_PDF_CHARS = 20

/** Lança ExtractError quando o arquivo não pode ser guardado. */
export function assertAccepted(file: Blob) {
  if (!ACCEPTED_TYPES.includes(file.type)) throw new ExtractError('unsupported')
  if (file.size > MAX_BYTES) throw new ExtractError('too-large')
}

export async function extractText(file: File, engines?: Engines): Promise<Extraction> {
  assertAccepted(file)
  const start = performance.now()
  const done = (text: string, method: Extraction['method']) => ({ text, method, ms: Math.round(performance.now() - start) })
  try {
    const e = engines ?? (await import('./engines')).browserEngines
    let images: Blob[] = [file]
    if (file.type === 'application/pdf') {
      const text = await e.pdfText(file)
      if (text.replace(/\s/g, '').length >= MIN_PDF_CHARS) return done(text, 'pdf-text')
      images = await e.pdfToImages(file)
    }
    const pages: string[] = []
    for (const image of images) pages.push(await e.ocr(image))
    const text = pages.join('\n')
    if (!text.trim()) throw new ExtractError('unreadable')
    return done(text, 'ocr')
  } catch (error) {
    throw error instanceof ExtractError ? error : new ExtractError('unreadable')
  }
}
