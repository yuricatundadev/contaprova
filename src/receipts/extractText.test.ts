import { extractText, ExtractError, MAX_BYTES, type Engines } from './extractText'

const file = (type: string, size = 10) => new File([new Uint8Array(size)], 'x', { type })
const engines = (over: Partial<Engines> = {}): Engines => ({
  pdfText: vi.fn(async () => 'Comprovante de Pix Valor R$ 10,00'),
  pdfToImages: vi.fn(async () => [new Blob(['a']), new Blob(['b'])]),
  ocr: vi.fn(async () => 'texto lido'),
  ...over,
})

test('PDF com texto não usa OCR', async () => {
  const e = engines()
  expect((await extractText(file('application/pdf'), e)).method).toBe('pdf-text')
  expect(e.ocr).not.toHaveBeenCalled()
})
test('PDF digitalizado usa OCR em cada página', async () => {
  const e = engines({ pdfText: async () => '  ' })
  expect(await extractText(file('application/pdf'), e)).toMatchObject({ method: 'ocr', text: 'texto lido\ntexto lido' })
})
test.each(['image/jpeg', 'image/png', 'image/webp'])('%s usa OCR', async (type) => {
  expect((await extractText(file(type), engines())).method).toBe('ocr')
})
test('PDF com senha', async () => {
  const e = engines({ pdfText: async () => { throw new ExtractError('pdf-password') } })
  await expect(extractText(file('application/pdf'), e)).rejects.toMatchObject({ code: 'pdf-password' })
})
test('HEIC não é aceito', async () => {
  await expect(extractText(file('image/heic'), engines())).rejects.toMatchObject({ code: 'unsupported' })
})
test('limite de tamanho', async () => {
  expect(MAX_BYTES).toBe(10_485_760)
  await expect(extractText(file('image/png', MAX_BYTES), engines())).resolves.toBeTruthy()
  await expect(extractText(file('image/png', MAX_BYTES + 1), engines())).rejects.toMatchObject({ code: 'too-large' })
})
test('OCR sem resultado', async () => {
  await expect(extractText(file('image/png'), engines({ ocr: async () => ' \n' }))).rejects.toMatchObject({ code: 'unreadable' })
})
test('falha inesperada do motor vira erro conhecido', async () => {
  const e = engines({ ocr: async () => { throw new Error('boom') } })
  await expect(extractText(file('image/png'), e)).rejects.toMatchObject({ code: 'unreadable' })
})
