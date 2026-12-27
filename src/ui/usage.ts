const USAGE = 'contaprova-uso-permitido'
export const usageAllowed = () => localStorage.getItem(USAGE) === 'sim'
export const setUsageAllowed = (v: boolean) => localStorage.setItem(USAGE, v ? 'sim' : 'nao')
