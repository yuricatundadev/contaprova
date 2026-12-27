const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const formatMoney = (cents: number) => BRL.format(cents / 100)

/**
 * Lê números como as pessoas digitam: "1.234,56", "1234.56", "1,234.56", "35.5".
 * Um ponto só separa milhares quando há exatamente três algarismos depois dele.
 */
export function parseDecimal(text: string): number | null {
  let s = text.replace(/\s/g, '')
  if (!/^\d[\d.,]*$/.test(s)) return null
  if (s.includes(',') && s.lastIndexOf('.') > s.lastIndexOf(',')) s = s.replaceAll(',', '')
  else if (s.includes(',')) s = s.replaceAll('.', '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replaceAll('.', '')
  const value = Number(s)
  return Number.isFinite(value) ? value : null
}
/** O inverso de `parseDecimal`, para preencher campos de edição. */
export const formatDecimal = (n: number) => String(Math.round(n * 1000) / 1000).replace('.', ',')

/** Devolve centavos, ou null se não for um valor. */
export function parseMoney(text: string): number | null {
  const value = parseDecimal(text.replace('R$', ''))
  return value === null ? null : Math.round(value * 100)
}
