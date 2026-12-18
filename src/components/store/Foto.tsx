import { useEffect, useRef, useState } from 'react'
import { categoryIcon } from './shared'

/** ¿Es un recorte con fondo transparente? A esos no se les pone relleno, porque
 * detrás se vería una mancha del propio producto. */
function esRecorte(img: HTMLImageElement) {
  try {
    const lienzo = document.createElement('canvas')
    lienzo.width = lienzo.height = 8
    const dibujo = lienzo.getContext('2d')
    if (!dibujo) return false
    dibujo.drawImage(img, 0, 0, 8, 8)
    return [[0, 0], [7, 0], [0, 7], [7, 7]].some(([x, y]) => dibujo.getImageData(x, y, 1, 1).data[3] < 250)
  } catch { return false } // foto de otro sitio: el navegador no deja leerla
}

/** Foto de un producto. Si el producto no tiene foto, o la foto no carga, sale
 * un cuadro propio de la tienda con el icono de su categoría en lugar del
 * icono de imagen rota del navegador. */
export function Foto({ src, alt = '', category = '', size, eager = false, priority = false, texto = false, relleno = false, className = '' }: {
  src?: string; alt?: string; category?: string; size: number; eager?: boolean; priority?: boolean
  /** Escribe «Sin foto todavía» debajo del icono (solo donde hay espacio). */
  texto?: boolean
  /** Si la foto no es cuadrada, llena lo que sobra con la misma foto desenfocada.
   * Así no salen franjas y el producto se ve entero, sin recortes. */
  relleno?: boolean
  className?: string
}) {
  const ref = useRef<HTMLImageElement>(null)
  const [rota, setRota] = useState('')
  const [fondo, setFondo] = useState('')
  // El fondo se pone cuando la foto ya llegó: no descarga nada más ni se adelanta a las que están lejos.
  const medir = () => {
    const img = ref.current
    if (!relleno || !src || !img?.naturalWidth) return
    const proporcion = img.naturalWidth / img.naturalHeight
    setFondo((proporcion < 0.96 || proporcion > 1.04) && !esRecorte(img) ? src : '')
  }
  // La foto puede fallar antes de que la página tome el control: se revisa al montar.
  useEffect(() => { const img = ref.current; if (!src || !img?.complete) return; if (img.naturalWidth === 0) setRota(src); else medir() }, [src])
  if (!src || rota === src) {
    const Icon = categoryIcon(category)
    return <span className={`foto-vacia ${className}`} role={alt ? 'img' : undefined} aria-label={alt ? `${alt}, sin foto` : undefined}><Icon size={size >= 200 ? 44 : size >= 64 ? 26 : 20} />{texto && <small>Sin foto todavía</small>}</span>
  }
  const conFondo = fondo === src
  return <>
    {conFondo && <span className="foto-fondo" aria-hidden="true" style={{ backgroundImage: `url("${src.replace(/["\\\n]/g, (c) => encodeURIComponent(c))}")` }} />}
    <img ref={ref} className={`${className} ${conFondo ? 'con-fondo' : ''}`.trim() || undefined} src={src} alt={alt} width={size} height={size} loading={eager ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" draggable={false} onLoad={medir} onError={() => setRota(src)} />
  </>
}
