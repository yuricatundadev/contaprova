import { parseReceiptText } from './parseReceiptText'

const pix = `Comprovante de Pix
Valor R$ 1.234,56
Data 05/03/2026 14:22
Origem
Nome Cliente Exemplo
Destino
Nome João da Silva Exemplo`

test('lê um Pix', () => {
  expect(parseReceiptText(pix)).toEqual({
    kind: 'pix',
    amountCents: { value: 123456, confident: true },
    date: { value: '2026-03-05', confident: true },
    counterparty: { value: 'João da Silva Exemplo', confident: true },
  })
})
test('prefere o valor total', () => {
  const r = parseReceiptText('NFC-e\nPOSTO EXEMPLO LTDA\nTarifa R$ 2,00\nDesconto R$ 5,00\nVALOR TOTAL R$ 120,00\n10/03/2026')
  expect(r.kind).toBe('nota')
  expect(r.amountCents).toEqual({ value: 12000, confident: true })
  expect(r.counterparty.value).toBe('POSTO EXEMPLO LTDA')
})
test('valores sem rótulo ficam incertos', () => {
  expect(parseReceiptText('R$ 10,00\nR$ 35,00').amountCents).toEqual({ value: 3500, confident: false })
})
test('entende mês por extenso', () => {
  expect(parseReceiptText('Realizado em 7 de março de 2026').date.value).toBe('2026-03-07')
  expect(parseReceiptText('07 MAR 2026').date.value).toBe('2026-03-07')
})
test('recusa data impossível', () => {
  expect(parseReceiptText('31/02/2026').date).toEqual({ value: null, confident: false })
})
test('texto vazio não quebra', () => {
  const none = { value: null, confident: false }
  expect(parseReceiptText('')).toEqual({ kind: 'outro', amountCents: none, date: none, counterparty: none })
})
test('lê rótulo e valor em linhas separadas', () => {
  const r = parseReceiptText('Transferência realizada\nValor\nR$ 80,00\nPara\nMaria Exemplo\n01/04/2026')
  expect(r).toMatchObject({ kind: 'transferencia', amountCents: { value: 8000, confident: true }, counterparty: { value: 'Maria Exemplo' } })
})
test('subtotal não passa por total', () => {
  expect(parseReceiptText('Subtotal R$ 50,00\nTotal R$ 45,00').amountCents).toEqual({ value: 4500, confident: true })
})
