export type Suggested<T> = { value: T | null; confident: boolean }
export type ReceiptKind = 'pix' | 'transferencia' | 'nota' | 'outro'
export type ParsedReceipt = {
  kind: ReceiptKind
  amountCents: Suggested<number>
  date: Suggested<string>
  counterparty: Suggested<string>
}

const none = { value: null, confident: false } as const
const MONEY = /(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})(?!\d)/i
const AMOUNT_LABELS = [/\bvalor\s+total\b/i, /(?<!sub[\s-]?)\btotal\b/i, /\bvalor\s+pago\b/i, /\bvalor\b/i]
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const PAYEE = /^(destino|destinat[aá]rio|para|recebedor|favorecido|quem recebeu)\b[:\s]*(.*)$/i
const COMPANY = /\b(LTDA|ME|EIRELI|EPP|S\.?\/?A\.?)(?=\s|$)/

const toCents = (m: RegExpMatchArray) => Number(m[1]!.replaceAll('.', '')) * 100 + Number(m[2])

function parseAmount(lines: string[]): Suggested<number> {
  for (const label of AMOUNT_LABELS) {
    for (const [i, line] of lines.entries()) {
      const at = line.match(label)
      if (!at) continue
      const found = line.slice(at.index! + at[0].length).match(MONEY) ?? lines[i + 1]?.match(new RegExp(`^${MONEY.source}`, 'i'))
      if (found && toCents(found) > 0) return { value: toCents(found), confident: true }
    }
  }
  const all = [...lines.join('\n').matchAll(new RegExp(MONEY, 'gi'))].map(toCents).filter((v) => v > 0)
  return all.length ? { value: Math.max(...all), confident: false } : none
}

function isoDate(day: number, month: number, year: number): string | null {
  const y = year < 100 ? 2000 + year : year
  const d = new Date(Date.UTC(y, month - 1, day))
  if (d.getUTCFullYear() !== y || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null
  return d.toISOString().slice(0, 10)
}

function parseDate(text: string): Suggested<string> {
  for (const m of text.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) {
    const value = isoDate(+m[1]!, +m[2]!, +m[3]!)
    if (value) return { value, confident: true }
  }
  for (const m of text.matchAll(/\b(\d{1,2})\s*(?:de\s+|\/|\s)\s*([a-zç]{3,9})\.?\s*(?:de\s+|\/|\s)\s*(\d{4})\b/gi)) {
    const month = MONTHS.indexOf(m[2]!.toLowerCase().slice(0, 3)) + 1
    const value = month ? isoDate(+m[1]!, month, +m[3]!) : null
    if (value) return { value, confident: true }
  }
  return none
}

function parseCounterparty(lines: string[], kind: ReceiptKind): Suggested<string> {
  if (kind === 'nota') {
    const company = lines.find((l) => COMPANY.test(l))
    return company ? { value: company, confident: true } : none
  }
  for (const [i, line] of lines.entries()) {
    const m = line.match(PAYEE)
    if (!m) continue
    const name = (m[2]!.trim() || lines[i + 1] || '').replace(/^nome\b[:\s]*/i, '').trim() || (lines[i + 2] ?? '')
    if (/\p{L}{2}/u.test(name)) return { value: name, confident: true }
  }
  return none
}

export function parseReceiptText(text: string): ParsedReceipt {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const kind: ReceiptKind = /\b(nfc?-?e|danfe|cupom fiscal|nota fiscal)\b/i.test(text) ? 'nota'
    : /\bpix\b/i.test(text) ? 'pix'
      : /\b(transfer[eê]ncia|ted|doc)\b/i.test(text) ? 'transferencia' : 'outro'
  return { kind, amountCents: parseAmount(lines), date: parseDate(text), counterparty: parseCounterparty(lines, kind) }
}
