import { useEffect, useRef, useState } from 'react'
import { categoryIcon } from './shared'

/** Foto de un producto. Si el producto no tiene foto, o la foto no carga, sale
 * un cuadro propio de la tienda con el icono de su categoría en lugar del
 * icono de imagen rota del navegador. */
export function Foto({ src, alt = '', category = '', size, eager = false, priority = false, texto = false, className = '' }: {
  src?: string; alt?: string; category?: string; size: number; eager?: boolean; priority?: boolean
  /** Escribe «Sin foto todavía» debajo del icono (solo donde hay espacio). */
  texto?: boolean
  className?: string
}) {
  const ref = useRef<HTMLImageElement>(null)
  const [rota, setRota] = useState('')
  // La foto puede fallar antes de que la página tome el control: se revisa al montar.
  useEffect(() => { const img = ref.current; if (src && img?.complete && img.naturalWidth === 0) setRota(src) }, [src])
  if (!src || rota === src) {
    const Icon = categoryIcon(category)
    return <span className={`foto-vacia ${className}`} role={alt ? 'img' : undefined} aria-label={alt ? `${alt}, sin foto` : undefined}><Icon size={size >= 200 ? 44 : size >= 64 ? 26 : 20} />{texto && <small>Sin foto todavía</small>}</span>
  }
  return <img ref={ref} className={className || undefined} src={src} alt={alt} width={size} height={size} loading={eager ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" draggable={false} onError={() => setRota(src)} />
}
