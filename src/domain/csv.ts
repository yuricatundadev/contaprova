import { categoryName } from './categories'
import type { Entry } from './model'
import { formatDate } from './periods'

const cell = (text: string) => `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`
export function toCsv(entries: Entry[]): string {
  const rows = entries.map((e) => [
    formatDate(e.date), cell(e.kind), (e.amountCents / 100).toFixed(2).replace('.', ','), cell(e.party), cell(categoryName(e.category)),
    cell(e.area), cell(e.method), cell(e.reference), cell(e.note), cell(e.attachments.map((a) => a.name).join(', ')),
  ].join(';'))
  return `\uFEFF${['Data;Tipo;Valor;Pessoa ou empresa;Categoria;Área;Forma;Referência;Observação;Comprovantes', ...rows].join('\r\n')}`
}
