const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const formatMoney = (cents: number) => BRL.format(cents / 100)

/** Aceita "1.234,56", "1234.56" e "R$ 80". Devolve centavos, ou null se não for um valor. */
export function parseMoney(text: string): number | null {
  let s = text.replace(/R\$|\s/g, '')
  if (!/^\d[\d.,]*$/.test(s)) return null
  if (s.includes(',')) s = s.replaceAll('.', '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replaceAll('.', '')
  const value = Number(s)
  return Number.isFinite(value) ? Math.round(value * 100) : null
}
