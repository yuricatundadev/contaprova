import type { Merchant } from './model'

type Category = { id: string; name: string; kind: 'gasto' | 'ganho'; car?: true; protected?: true; words?: RegExp }
export const CATEGORIES: Category[] = [
  { id: 'aluguel-carro', name: 'Aluguel do carro', kind: 'gasto', car: true, protected: true, words: /\b(localiza|movida|unidas|locadora|rent a car)\b/ },
  { id: 'financiamento', name: 'Financiamento', kind: 'gasto', car: true, protected: true, words: /\bfinanciamento\b/ },
  { id: 'combustivel', name: 'Combustível', kind: 'gasto', car: true, words: /\b(posto|auto posto|combustive(l|is)|ipiranga|petrobras|shell)\b/ },
  { id: 'manutencao', name: 'Manutenção', kind: 'gasto', car: true, protected: true, words: /\b(oficina|mecanica|auto pecas|pneus?|borracharia)\b/ },
  { id: 'seguro', name: 'Seguro', kind: 'gasto', car: true, protected: true, words: /\b(seguros?|seguradora)\b/ },
  { id: 'impostos-carro', name: 'IPVA e taxas', kind: 'gasto', car: true, protected: true, words: /\b(detran|ipva|licenciamento)\b/ },
  { id: 'multa', name: 'Multas', kind: 'gasto', car: true, protected: true, words: /\bmultas?\b/ },
  { id: 'lavagem', name: 'Lavagem', kind: 'gasto', car: true, words: /\b(lava jato|lavagem|lava rapido)\b/ },
  { id: 'pedagio', name: 'Pedágio e estacionamento', kind: 'gasto', car: true, words: /\b(pedagio|estacionamento|sem parar)\b/ },
  { id: 'mercado', name: 'Mercado', kind: 'gasto', words: /\b(super ?mercados?|mercado|mercadinho|atacad\w*|hiper\w*|hortifruti)\b/ },
  { id: 'padaria', name: 'Padaria', kind: 'gasto', words: /\b(padaria|panificadora|confeitaria)\b/ },
  { id: 'bar', name: 'Bar', kind: 'gasto', words: /\b(bar|boteco|choperia|adega)\b/ },
  { id: 'lanche', name: 'Lanche e restaurante', kind: 'gasto', words: /\b(restaurante|lanchonete|pizzaria|burger|hamburgueria|ifood|acai)\b/ },
  { id: 'moradia', name: 'Moradia', kind: 'gasto', protected: true, words: /\b(imobiliaria|condominio)\b/ },
  { id: 'contas-casa', name: 'Água, luz e internet', kind: 'gasto', protected: true, words: /\b(energia|coelba|embasa|sabesp|enel|vivo|claro|tim)\b/ },
  { id: 'casa', name: 'Casa', kind: 'gasto', words: /\b(moveis|material de construcao)\b/ },
  { id: 'saude', name: 'Saúde', kind: 'gasto', protected: true, words: /\b(farmacia|drogaria|clinica|hospital|laboratorio|odonto\w*)\b/ },
  { id: 'educacao', name: 'Educação', kind: 'gasto', protected: true, words: /\b(escola|colegio|faculdade|universidade|curso|livraria)\b/ },
  { id: 'roupas', name: 'Roupas', kind: 'gasto', words: /\b(roupas|calcados|renner|riachuelo)\b/ },
  { id: 'lazer', name: 'Lazer', kind: 'gasto', words: /\b(cinema|netflix|spotify|ingresso)\b/ },
  { id: 'outros', name: 'Outros', kind: 'gasto', protected: true },
  { id: 'uber', name: 'Uber', kind: 'ganho', words: /\buber\b/ },
  { id: '99', name: '99', kind: 'ganho', words: /\b99( ?app| ?pop)?\b/ },
  { id: 'indrive', name: 'inDrive', kind: 'ganho', words: /\bindrive\b/ },
  { id: 'corrida-particular', name: 'Corrida particular', kind: 'ganho' },
  { id: 'salario', name: 'Salário', kind: 'ganho' },
  { id: 'outros-ganhos', name: 'Outros ganhos', kind: 'ganho' },
]
const byId = new Map(CATEGORIES.map((c) => [c.id, c]))
export const categoryName = (id: string) => byId.get(id)?.name ?? 'Outros'
export const isCarCost = (id: string) => !!byId.get(id)?.car
export const isProtected = (id: string) => !byId.has(id) || !!byId.get(id)!.protected

export const normalize = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}/,]+/gu, ' ').trim()

export function guessCategory(party: string, merchants: Merchant[]): string {
  const p = normalize(party)
  const learned = merchants.find((m) => !m.deleted && m.party === p)
  if (learned) return learned.category
  return CATEGORIES.find((c) => c.kind === 'gasto' && c.words?.test(p))?.id ?? 'outros'
}
