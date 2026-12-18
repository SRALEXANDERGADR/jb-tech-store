// Aviso de Productos: crea, una sola vez, las copias ligeras de las fotos que
// se subieron antes de que existieran. Las nuevas ya llegan con las suyas.
import { useEffect, useState } from 'react'
import { createCopies, photosWithoutCopies } from './modelo'
import type { Product } from './modelo'
import { Aviso } from './piezas'

export function CopiasLigeras({ products }: { products: Product[] }) {
  const [pending, setPending] = useState<string[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<{ made: number; failed: number } | null>(null)

  useEffect(() => {
    let alive = true
    photosWithoutCopies(products).then((list) => { if (alive) setPending(list) }).catch(() => { /* se revisa la próxima vez */ })
    return () => { alive = false }
    // Solo al abrir Productos: no hace falta repetirlo con cada cambio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function create() {
    const queue = [...pending]
    const failed: string[] = []
    setResult(null)
    setProgress({ done: 0, total: queue.length })
    const worker = async () => {
      for (let url = queue.shift(); url; url = queue.shift()) {
        try { await createCopies(url) } catch { failed.push(url) }
        setProgress((current) => current && { ...current, done: current.done + 1 })
      }
    }
    await Promise.all([worker(), worker(), worker()])
    setResult({ made: pending.length - failed.length, failed: failed.length })
    setPending(failed)
    setProgress(null)
  }

  if (progress) {
    return (
      <Aviso role="status">
        <p><strong>Creando las copias ligeras: {progress.done} de {progress.total}</strong></p>
        <progress className="adm-progress" value={progress.done} max={progress.total} aria-label="Fotos listas" />
        <p>No cierres esta pantalla hasta que termine.</p>
      </Aviso>
    )
  }
  if (result && !result.failed) return <Aviso tone="success" role="status" onClose={() => setResult(null)}><p>{result.made === 1 ? 'La foto ya tiene' : `Las ${result.made} fotos ya tienen`} su copia ligera. La tienda abre más rápido.</p></Aviso>
  if (!pending.length) return null
  return (
    <Aviso>
      <p><strong>{result ? `Faltaron ${pending.length} ${pending.length === 1 ? 'foto' : 'fotos'}` : pending.length === 1 ? '1 foto se manda en su tamaño completo' : `${pending.length} fotos se mandan en su tamaño completo`}</strong></p>
      <p>Crea copias pequeñas para que la tienda abra más rápido en el teléfono. Tus fotos originales no cambian. Se hace una sola vez y gasta datos: mejor con wifi.</p>
      <div className="adm-notice-action"><button type="button" className="btn btn-secondary btn-sm" onClick={() => void create()}>{result ? 'Intentar otra vez' : 'Crear copias ligeras'}</button></div>
    </Aviso>
  )
}
