export type DriveErrorCode = 'expired' | 'forbidden' | 'drive-off' | 'quota' | 'offline' | 'unknown'
export class DriveError extends Error {
  readonly code: DriveErrorCode
  constructor(code: DriveErrorCode) {
    super(code)
    this.code = code
  }
}
export type DriveFile = { id: string; name: string; modifiedTime: string }
export interface AppDataStore {
  list(): Promise<DriveFile[]>
  put(name: string, data: Blob): Promise<DriveFile>
  get(id: string): Promise<Blob>
  remove(id: string): Promise<void>
}

const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
const FIELDS = 'id,name,modifiedTime'

export function createAppDataStore(getToken: () => string, fetchFn: typeof fetch = (...a) => fetch(...a)): AppDataStore {
  async function call(url: string, init: RequestInit = {}, ignore404 = false): Promise<Response> {
    let res: Response
    try {
      res = await fetchFn(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${getToken()}` } })
    } catch {
      throw new DriveError('offline')
    }
    if (res.ok || (ignore404 && res.status === 404)) return res
    if (res.status === 401) throw new DriveError('expired')
    if (res.status === 403) {
      const body = await res.text().catch(() => '')
      throw new DriveError(body.includes('storageQuotaExceeded') ? 'quota' : /accessNotConfigured|SERVICE_DISABLED/.test(body) ? 'drive-off' : 'forbidden')
    }
    throw new DriveError('unknown')
  }

  async function query(q?: string): Promise<DriveFile[]> {
    const files: DriveFile[] = []
    let pageToken: string | undefined
    do {
      const params = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '1000', fields: `nextPageToken,files(${FIELDS})` })
      if (q) params.set('q', q)
      if (pageToken) params.set('pageToken', pageToken)
      const body = (await (await call(`${API}?${params}`)).json()) as { files: DriveFile[]; nextPageToken?: string }
      files.push(...body.files)
      pageToken = body.nextPageToken
    } while (pageToken)
    return files
  }

  return {
    list: () => query(),
    async put(name, data) {
      const [existing] = await query(`name = '${name.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`)
      const boundary = `contaprova-${crypto.randomUUID()}`
      const meta = existing ? { name } : { name, parents: ['appDataFolder'] }
      const body = new Blob([
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
        `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`, data, `\r\n--${boundary}--`,
      ])
      const res = await call(`${UPLOAD}${existing ? `/${existing.id}` : ''}?uploadType=multipart&fields=${FIELDS}`, {
        method: existing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      })
      return res.json()
    },
    get: async (id) => (await call(`${API}/${encodeURIComponent(id)}?alt=media`)).blob(),
    remove: async (id) => void (await call(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' }, true)),
  }
}
