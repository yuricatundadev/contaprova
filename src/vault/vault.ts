export type VaultErrorCode = 'wrong-secret' | 'corrupted'
export class VaultError extends Error {
  readonly code: VaultErrorCode
  constructor(code: VaultErrorCode) {
    super(code)
    this.code = code
  }
}
type Bytes = Uint8Array<ArrayBuffer>
type Wrapped = { salt: string; iv: string; key: string }
export type VaultHeader = {
  version: 1
  id: string
  rev: number
  iterations: number
  password: Wrapped
  recovery: Wrapped
  inbox: { publicKey: string; privateKey: string }
}
export type Secret = { password: string } | { recoveryCode: string }
export interface Vault {
  encrypt(data: Uint8Array, context: string): Promise<Bytes>
  decrypt(data: Uint8Array, context: string): Promise<Bytes>
  openInbox(data: Uint8Array): Promise<Bytes>
  /** Apelido fixo e secreto de um texto: igual em todos os aparelhos, ilegível para quem não abre o cofre. */
  opaque(text: string): Promise<string>
}

const ITERATIONS = 600_000
const IV = 12
const RSA_BYTES = 256
const AES = 'AES-GCM'
const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' }
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))
const utf8 = (s: string) => new TextEncoder().encode(s)
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(Array.from(new Uint8Array(b as ArrayBuffer), (x) => String.fromCharCode(x)).join(''))
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const concat = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** 32 letras de um alfabeto de 32: 160 bits, sem caracteres que se confundem. */
const newRecoveryCode = () => Array.from(random(32), (b) => ALPHABET[b % 32]).join('').replace(/(.{4})(?=.)/g, '$1-')
const secretText = (s: Secret) => ('password' in s ? s.password.normalize('NFKC') : normalizeCode(s.recoveryCode))

async function derive(secret: string, salt: Bytes, iterations: number) {
  const base = await crypto.subtle.importKey('raw', utf8(secret), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: AES, length: 256 }, false, ['wrapKey', 'unwrapKey'])
}
async function wrap(key: CryptoKey, secret: string, iterations: number): Promise<Wrapped> {
  const salt = random(16)
  const iv = random(IV)
  const wrapped = await crypto.subtle.wrapKey('raw', key, await derive(secret, salt, iterations), { name: AES, iv })
  return { salt: b64(salt), iv: b64(iv), key: b64(wrapped) }
}
async function unwrap(header: VaultHeader, secret: Secret, extractable: boolean) {
  const w = 'password' in secret ? header.password : header.recovery
  const kek = await derive(secretText(secret), unb64(w.salt), header.iterations)
  try {
    return await crypto.subtle.unwrapKey('raw', unb64(w.key), kek, { name: AES, iv: unb64(w.iv) }, { name: AES }, extractable, ['encrypt', 'decrypt'])
  } catch {
    throw new VaultError('wrong-secret')
  }
}

function openVault(key: CryptoKey, header: VaultHeader): Vault {
  const inboxKey = () => vault.decrypt(unb64(header.inbox.privateKey), 'inbox-key')
  let alias: Promise<CryptoKey> | undefined
  const vault: Vault = {
    async opaque(text) {
      alias ??= inboxKey()
        .then((k) => crypto.subtle.digest('SHA-256', concat(utf8('apelidos'), k)))
        .then((raw) => crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']))
      return b64(await crypto.subtle.sign('HMAC', await alias, utf8(text)))
    },
    async encrypt(data, context) {
      const iv = random(IV)
      const sealed = await crypto.subtle.encrypt({ name: AES, iv, additionalData: utf8(context) }, key, new Uint8Array(data))
      return concat(iv, new Uint8Array(sealed))
    },
    async decrypt(data, context) {
      try {
        const params = { name: AES, iv: new Uint8Array(data.slice(0, IV)), additionalData: utf8(context) }
        return new Uint8Array(await crypto.subtle.decrypt(params, key, new Uint8Array(data.slice(IV))))
      } catch {
        throw new VaultError('corrupted')
      }
    },
    async openInbox(data) {
      const pkcs8 = await inboxKey()
      try {
        const rsa = await crypto.subtle.importKey('pkcs8', pkcs8, RSA, false, ['decrypt'])
        const raw = await crypto.subtle.decrypt(RSA, rsa, new Uint8Array(data.slice(0, RSA_BYTES)))
        const aes = await crypto.subtle.importKey('raw', raw, AES, false, ['decrypt'])
        const body = new Uint8Array(data.slice(RSA_BYTES))
        return new Uint8Array(await crypto.subtle.decrypt({ name: AES, iv: body.slice(0, IV) }, aes, body.slice(IV)))
      } catch {
        throw new VaultError('corrupted')
      }
    },
  }
  return vault
}

export async function createVault(password: string, iterations = ITERATIONS) {
  const key = await crypto.subtle.generateKey({ name: AES, length: 256 }, true, ['encrypt', 'decrypt'])
  const recoveryCode = newRecoveryCode()
  const pair = await crypto.subtle.generateKey({ ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt'])
  const header: VaultHeader = {
    version: 1,
    id: crypto.randomUUID(),
    rev: 1,
    iterations,
    password: await wrap(key, secretText({ password }), iterations),
    recovery: await wrap(key, secretText({ recoveryCode }), iterations),
    inbox: { publicKey: b64(await crypto.subtle.exportKey('spki', pair.publicKey)), privateKey: '' },
  }
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  header.inbox.privateKey = b64(await openVault(key, header).encrypt(pkcs8, 'inbox-key'))
  return { header, vault: await unlock(header, { password }), recoveryCode }
}

export async function unlock(header: VaultHeader, secret: Secret): Promise<Vault> {
  return openVault(await unwrap(header, secret, false), header)
}

export async function changePassword(header: VaultHeader, current: Secret, next: string): Promise<VaultHeader> {
  const key = await unwrap(header, current, true)
  return { ...header, rev: header.rev + 1, password: await wrap(key, secretText({ password: next }), header.iterations) }
}

/** Usado com o cofre fechado: só quem abrir o cofre consegue ler o arquivo depois. */
export async function sealForInbox(header: VaultHeader, data: Uint8Array): Promise<Bytes> {
  const rsa = await crypto.subtle.importKey('spki', unb64(header.inbox.publicKey), RSA, false, ['encrypt'])
  const raw = random(32)
  const aes = await crypto.subtle.importKey('raw', raw, AES, false, ['encrypt'])
  const iv = random(IV)
  const body = await crypto.subtle.encrypt({ name: AES, iv }, aes, new Uint8Array(data))
  return concat(new Uint8Array(await crypto.subtle.encrypt(RSA, rsa, raw)), iv, new Uint8Array(body))
}

const COMMON = ['senha', 'password', 'contaprova', 'qwerty', 'abcdef', 'brasil', 'flamengo', 'corinthians', 'teamo', 'deusefiel', 'jesus', 'admin']
export function passwordProblem(password: string): 'short' | 'common' | null {
  if (password.length < 10) return 'short'
  const p = password.toLowerCase()
  const core = p.replace(/[^a-z]/g, '')
  if (/^\d+$/.test(p) || new Set(p).size < 5 || COMMON.includes(core)) return 'common'
  return null
}
