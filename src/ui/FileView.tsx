import { useEffect, useState } from 'react'

/** Mostra a imagem ou as páginas do PDF. Nada é executado a partir do arquivo. */
export function FileView({ file, name }: { file: Blob; name: string }) {
  const [urls, setUrls] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    let made: string[] = []
    void (async () => {
      try {
        const images = file.type === 'application/pdf' ? await (await import('../receipts/engines')).renderPdf(file, 10, 1200) : [file]
        if (!alive) return
        made = images.map((i) => URL.createObjectURL(i))
        setUrls(made)
      } catch {
        if (alive) setFailed(true)
      }
    })()
    return () => {
      alive = false
      made.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [file])
  if (failed) return <p className="notice">Não consegui mostrar este arquivo aqui, mas ele está guardado e pode ser compartilhado.</p>
  return <div className="file-view">{urls.length ? urls.map((u, i) => <img key={u} src={u} alt={`${name}, página ${i + 1}`} />) : <p>Abrindo o comprovante...</p>}</div>
}
