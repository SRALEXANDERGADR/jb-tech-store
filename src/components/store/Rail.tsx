import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/** Carril que se desliza de lado. En computadora lleva flechas, porque con
 * ratón no hay gesto de deslizar. */
export function Rail({ label, children }: { label: string; children: ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })
  const measure = () => {
    const track = trackRef.current
    if (!track) return
    setEdges({ start: track.scrollLeft <= 4, end: track.scrollLeft + track.clientWidth >= track.scrollWidth - 4 })
  }
  useEffect(() => { measure() }, [children])
  const move = (direction: number) => trackRef.current?.scrollBy({ left: direction * trackRef.current.clientWidth * 0.85, behavior: 'smooth' })
  return (
    <div className="st-rail-wrap">
      <div className="st-rail" ref={trackRef} onScroll={measure} role="group" aria-label={label}>{children}</div>
      <button type="button" className="st-rail-arrow prev" onClick={() => move(-1)} disabled={edges.start} aria-label="Ver los anteriores"><ChevronLeft size={22} aria-hidden="true" /></button>
      <button type="button" className="st-rail-arrow next" onClick={() => move(1)} disabled={edges.end} aria-label="Ver los siguientes"><ChevronRight size={22} aria-hidden="true" /></button>
    </div>
  )
}
