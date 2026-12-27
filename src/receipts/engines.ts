import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { createWorker, type Worker } from 'tesseract.js'
import { ExtractError, type Engines } from './extractText'
import { canvasToBlob, shrinkImage } from './image'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
const MAX_PAGES = 3

export async function openPdf(file: Blob) {
  try {
    return await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  } catch (error) {
    throw new ExtractError((error as Error).name === 'PasswordException' ? 'pdf-password' : 'unreadable')
  }
}

export async function renderPdf(file: Blob, maxPages = MAX_PAGES, width = 1600): Promise<Blob[]> {
  const doc = await openPdf(file)
  const images: Blob[] = []
  for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
    const page = await doc.getPage(n)
    const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    await page.render({ canvas, viewport }).promise
    images.push(await canvasToBlob(canvas, 'image/png'))
  }
  await doc.loadingTask.destroy()
  return images
}

let worker: Promise<Worker> | undefined
const ocrWorker = () =>
  (worker ??= createWorker('por', 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr',
    langPath: '/ocr',
    workerBlobURL: false,
  }).catch((error) => {
    worker = undefined
    throw error
  }))

export const browserEngines: Engines = {
  async pdfText(file) {
    const doc = await openPdf(file)
    let text = ''
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
      const content = await (await doc.getPage(n)).getTextContent()
      for (const item of content.items) if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ')
      text += '\n'
    }
    await doc.loadingTask.destroy()
    return text
  },
  pdfToImages: (file) => renderPdf(file),
  async ocr(image) {
    const small = await shrinkImage(image, 2000, 'image/png')
    return (await (await ocrWorker()).recognize(small)).data.text
  },
}
