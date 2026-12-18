import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { lightPhoto } from '@/lib/ancho'
import { categoryIcon } from './shared'

const LADOS = ['antes', 'despues'] as const

/** Coloca a un lado de la foto su último 6 %, estirado hasta el borde del cuadro.
 * Se mete un poco debajo de la foto para que el desenfoque no deje una raya. */
function estiloBorde(src: string, proporcion: number, lado: (typeof LADOS)[number]): CSSProperties {
  const acostada = proporcion > 1
  const hueco = (1 - (acostada ? 1 / proporcion : proporcion)) * 50
  const largo = `calc(${hueco}% + 24px)`
  const primero = lado === 'antes'
  return {
    backgroundImage: `url("${src.replace(/["\\\n]/g, (c) => encodeURIComponent(c))}")`,
    backgroundSize: acostada ? '100% 1600%' : '1600% 100%',
    backgroundPosition: acostada ? (primero ? '0 0' : '0 100%') : (primero ? '0 0' : '100% 0'),
    ...(acostada ? { left: -12, right: -12, height: largo, [primero ? 'top' : 'bottom']: -12 } : { top: -12, bottom: -12, width: largo, [primero ? 'left' : 'right']: -12 }),
  }
}

/** ¿La foto tiene fondo blanco o transparente? Se mira su contorno en pequeño.
 * Esas no necesitan relleno, porque su fondo ya se funde con el del cuadro; si
 * el producto toca el borde, estirarlo dejaría una mancha. */
function fondoClaro(img: HTMLImageElement) {
  try {
    const n = 24
    const lienzo = document.createElement('canvas')
    lienzo.width = lienzo.height = n
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })
    if (!ctx) return false
    ctx.drawImage(img, 0, 0, n, n)
    const { data } = ctx.getImageData(0, 0, n, n)
    let contorno = 0, claros = 0
    for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) {
      if (x > 0 && x < n - 1 && y > 0 && y < n - 1) continue
      const i = (y * n + x) * 4
      contorno += 1
      if (data[i + 3] < 25 || Math.min(data[i], data[i + 1], data[i + 2]) > 228) claros += 1
    }
    return claros / contorno > 0.5
  } catch { return false } // foto de otro sitio: el navegador no deja mirarla
}

/** Foto de un producto. Si el producto no tiene foto, o la foto no carga, sale
 * un cuadro propio de la tienda con el icono de su categoría en lugar del
 * icono de imagen rota del navegador. */
export function Foto({ src: original, ancho = 640, alt = '', category = '', size, eager = false, priority = false, texto = false, relleno = false, className = '' }: {
  src?: string; alt?: string; category?: string; size: number
  /** Copia de la foto que se descarga: 640 px (tarjetas y miniaturas) o 1280 px (la ficha). */
  ancho?: 640 | 1280; eager?: boolean; priority?: boolean
  /** Escribe «Sin foto todavía» debajo del icono (solo donde hay espacio). */
  texto?: boolean
  /** Si la foto no llena su cuadro, sus bordes se estiran, desenfocados,
   * hasta llenarlo. Así no salen franjas y el producto no se recorta;
   * una foto de fondo blanco sigue teniendo el fondo blanco. */
  relleno?: boolean
  className?: string
}) {
  const src = original && lightPhoto(original, ancho)
  // Mientras llega la foto grande se ve la pequeña, que ya bajó con la tarjeta.
  const previa = original && ancho === 1280 ? lightPhoto(original, 640) : ''
  const ref = useRef<HTMLImageElement>(null)
  const [lista, setLista] = useState('')
  const [rota, setRota] = useState('')
  const [fondo, setFondo] = useState<{ src: string; proporcion: number } | null>(null)
  // El fondo se pone cuando la foto ya llegó: no descarga nada más ni se adelanta a las que están lejos.
  const medir = () => {
    const img = ref.current
    if (src && img?.naturalWidth) setLista(src)
    if (!relleno || !src || !img?.naturalWidth) return
    // Proporción de la foto comparada con la de su cuadro (1 = lo llena entero).
    const proporcion = (img.naturalWidth / img.naturalHeight) / (img.clientHeight ? img.clientWidth / img.clientHeight : 1)
    setFondo((proporcion < 0.97 || proporcion > 1.03) && !fondoClaro(img) ? { src, proporcion } : null)
  }
  // La foto puede fallar antes de que la página tome el control: se revisa al montar.
  useEffect(() => { const img = ref.current; if (!src || !img?.complete) return; if (img.naturalWidth === 0) setRota(src); else medir() }, [src])
  if (!src || rota === src) {
    const Icon = categoryIcon(category)
    return <span className={`foto-vacia ${className}`} role={alt ? 'img' : undefined} aria-label={alt ? `${alt}, sin foto` : undefined}><Icon size={size >= 200 ? 44 : size >= 64 ? 26 : 20} />{texto && <small>Sin foto todavía</small>}</span>
  }
  const foto = <img ref={ref} className={className || undefined} src={src} alt={alt} width={size} height={size} loading={eager ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" draggable={false} onLoad={medir} onError={() => setRota(src)} />
  if (!relleno) return foto
  return <span className="foto-marco" style={previa && previa !== src && lista !== src ? { background: `url("${encodeURI(previa)}") center / contain no-repeat` } : undefined}>
    {fondo?.src === src && LADOS.map((lado) => <span key={lado} className="foto-borde" aria-hidden="true" style={estiloBorde(src, fondo.proporcion, lado)} />)}
    {foto}
  </span>
}
