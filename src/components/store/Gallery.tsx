import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Layer } from '../ui'
import { Foto } from './Foto'
import type { GalleryItem } from './shared'

/** Carrusel de fotos con deslizamiento nativo (scroll-snap). El número
 * "1/5" se actualiza mientras se desliza; el índice "oficial" (el que
 * cambia la opción elegida) se confirma cuando el dedo se detiene, para
 * no pelear con el desplazamiento suave cuando se toca una miniatura. */
export function Gallery({ items, index, onIndexChange, alt, category = '', className = '', arrows = false, eager = false, ancho = 640, onZoom }: {
  items: GalleryItem[]; index: number; onIndexChange: (index: number) => void; alt: string; category?: string; className?: string; arrows?: boolean; eager?: boolean; ancho?: 640 | 1280
  /** Si se pasa, tocar la foto la abre en grande. */
  onZoom?: (index: number) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [live, setLive] = useState(index)

  useEffect(() => {
    const track = trackRef.current
    if (!track || !track.clientWidth) return
    const target = index * track.clientWidth
    if (Math.abs(track.scrollLeft - target) > 2) track.scrollTo({ left: target, behavior: 'smooth' })
    setLive(index)
  }, [index])

  useEffect(() => () => { if (settleTimer.current) clearTimeout(settleTimer.current) }, [])

  const handleScroll = () => {
    const track = trackRef.current
    if (!track || !track.clientWidth) return
    const current = Math.round(track.scrollLeft / track.clientWidth)
    setLive(current)
    if (settleTimer.current) clearTimeout(settleTimer.current)
    settleTimer.current = setTimeout(() => { if (current !== index) onIndexChange(current) }, 140)
  }

  const go = (delta: number) => (event: MouseEvent) => {
    event.stopPropagation()
    onIndexChange(Math.min(items.length - 1, Math.max(0, index + delta)))
  }

  return (
    <div className={`gal ${className}`}>
      <div className="gal-track" ref={trackRef} onScroll={handleScroll}>
        {items.map((item, i) => {
          const image = <Foto src={item.image} alt={item.option ? `${alt}, ${item.option}` : alt} category={category} size={600} ancho={ancho} eager={eager && i === 0} priority={eager && i === 0} texto relleno />
          return onZoom
            ? <button type="button" className="gal-slide" key={`${item.image}-${i}`} onClick={() => onZoom(i)} aria-label={`Ver la foto ${i + 1} en grande`}>{image}</button>
            : <div className="gal-slide" key={`${item.image}-${i}`}>{image}</div>
        })}
      </div>
      {items.length > 1 && <span className="gal-counter num" aria-hidden="true">{live + 1}/{items.length}</span>}
      {arrows && items.length > 1 && <>
        <button type="button" className="gal-arrow prev" onClick={go(-1)} disabled={index === 0} aria-label="Foto anterior"><ChevronLeft size={20} aria-hidden="true" /></button>
        <button type="button" className="gal-arrow next" onClick={go(1)} disabled={index === items.length - 1} aria-label="Foto siguiente"><ChevronRight size={20} aria-hidden="true" /></button>
      </>}
    </div>
  )
}

/** Fotos a pantalla completa. Se pasa de una a otra deslizando o con las
 * flechas; tocar la foto (o el botón de la lupa) la acerca, y acercada se
 * mueve arrastrando. También funciona pellizcar, y arrastrar la foto hacia
 * arriba o hacia abajo cierra la ampliación. */
export function PhotoViewer({ open, items, start, alt, onClose }: { open: boolean; items: GalleryItem[]; start: number; alt: string; onClose: () => void }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(start)
  const [zoomed, setZoomed] = useState(false)
  // En grande van las originales: solo se piden la que se mira y sus vecinas.
  const vistas = useRef(new Set<number>())
  if (open) for (const i of [index - 1, index, index + 1]) vistas.current.add(i)
  // Arrastre vertical para cerrar. Lo horizontal y el pellizco los maneja el
  // navegador (touch-action en store.css), así que aquí solo llega lo vertical.
  const arrastre = useRef<{ id: number; x: number; y: number; dy: number } | null>(null)
  const mover = (dy: number, soltar: boolean) => {
    const track = trackRef.current
    if (!track) return
    track.style.transition = soltar ? 'transform 200ms var(--suave), opacity 200ms var(--suave)' : 'none'
    track.style.transform = dy ? `translateY(${dy}px) scale(${1 - Math.min(Math.abs(dy), 400) / 2600})` : ''
    track.style.opacity = dy ? String(1 - Math.min(Math.abs(dy), 400) / 700) : ''
  }
  const alTocar = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') return
    arrastre.current = zoomed || !event.isPrimary ? null : { id: event.pointerId, x: event.clientX, y: event.clientY, dy: 0 }
  }
  const alArrastrar = (event: PointerEvent<HTMLDivElement>) => {
    const drag = arrastre.current
    if (!drag || drag.id !== event.pointerId) return
    const dy = event.clientY - drag.y
    if (!drag.dy && (Math.abs(dy) < 10 || Math.abs(dy) < Math.abs(event.clientX - drag.x))) return
    drag.dy = dy
    mover(dy, false)
  }
  const alSoltar = () => {
    const drag = arrastre.current
    arrastre.current = null
    if (!drag?.dy) return
    if (Math.abs(drag.dy) > 96) { onClose(); setTimeout(() => mover(0, false), 240) }
    else mover(0, true)
  }

  useEffect(() => {
    if (!open) return
    setIndex(start)
    setZoomed(false)
    const timer = setTimeout(() => { const track = trackRef.current; if (track) track.scrollTo({ left: start * track.clientWidth }) }, 30)
    return () => clearTimeout(timer)
  }, [open, start])

  const goTo = (next: number) => {
    const target = Math.min(items.length - 1, Math.max(0, next))
    setZoomed(false)
    setIndex(target)
    const track = trackRef.current
    if (track) track.scrollTo({ left: target * track.clientWidth, behavior: 'smooth' })
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') goTo(index + 1)
      if (event.key === 'ArrowLeft') goTo(index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, items.length])

  const handleScroll = () => {
    const track = trackRef.current
    if (!track || !track.clientWidth || zoomed) return
    const current = Math.round(track.scrollLeft / track.clientWidth)
    if (current !== index) setIndex(current)
  }

  /** Acerca la foto dejando en el centro el punto que se tocó. */
  const toggleZoom = (event?: MouseEvent<HTMLElement>) => {
    const box = event?.currentTarget.closest('.viewer-slide') as HTMLElement | null
    const point = event && box ? { x: (event.clientX - box.getBoundingClientRect().left) / box.clientWidth, y: (event.clientY - box.getBoundingClientRect().top) / box.clientHeight } : { x: 0.5, y: 0.5 }
    setZoomed((current) => {
      if (!current && box) requestAnimationFrame(() => { box.scrollLeft = (box.scrollWidth - box.clientWidth) * point.x; box.scrollTop = (box.scrollHeight - box.clientHeight) * point.y })
      return !current
    })
  }

  return (
    <Layer open={open} onClose={onClose} label={`Fotos de ${alt}`} full className="st viewer">
      <div className="viewer-bar on-ink">
        <span className="num" aria-live="polite">Foto {index + 1} de {items.length}</span>
        <button type="button" className="icon-btn" onClick={() => toggleZoom()} aria-label={zoomed ? 'Alejar la foto' : 'Acercar la foto'} aria-pressed={zoomed}>{zoomed ? <ZoomOut size={22} aria-hidden="true" /> : <ZoomIn size={22} aria-hidden="true" />}</button>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar las fotos"><X size={24} aria-hidden="true" /></button>
      </div>
      <div className={`viewer-track ${zoomed ? 'is-zoomed' : ''}`} ref={trackRef} onScroll={handleScroll} onPointerDown={alTocar} onPointerMove={alArrastrar} onPointerUp={alSoltar} onPointerCancel={alSoltar}>
        {items.map((item, i) => (
          <div className={`viewer-slide ${zoomed && i === index ? 'zoomed' : ''}`} key={`${item.image}-${i}`}>
            <img src={vistas.current.has(i) ? item.image : undefined} alt={item.option ? `${alt}, ${item.option}` : alt} draggable={false} decoding="async" onClick={toggleZoom} />
          </div>
        ))}
      </div>
      {items.length > 1 && <div className="viewer-nav on-ink">
        <button type="button" className="icon-btn" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="Foto anterior"><ChevronLeft size={24} aria-hidden="true" /></button>
        <button type="button" className="icon-btn" onClick={() => goTo(index + 1)} disabled={index === items.length - 1} aria-label="Foto siguiente"><ChevronRight size={24} aria-hidden="true" /></button>
      </div>}
    </Layer>
  )
}
