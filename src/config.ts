export type PublicConfig = { apiKey: string; authDomain: string; projectId: string; appId: string }

/** A configuração do Firebase é pública por natureza: quem protege os dados são as regras do Firestore. */
export function readConfig(env: Record<string, unknown>): PublicConfig {
  const need = (name: string) => {
    const value = env[name]
    if (typeof value !== 'string' || !value) throw new Error(`Configuração ausente: ${name}`)
    return value
  }
  return {
    apiKey: need('VITE_FIREBASE_API_KEY'),
    authDomain: need('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: need('VITE_FIREBASE_PROJECT_ID'),
    appId: need('VITE_FIREBASE_APP_ID'),
  }
}
