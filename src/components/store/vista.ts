// Lo que el cliente estaba viendo en el catálogo (búsqueda, filtros, orden y
// cuántos productos había abierto). Se guarda solo mientras dura la pestaña,
// para que al volver de «Políticas» o al recargar siga en el mismo punto.
import { useEffect, useRef, useState } from 'react'

export type SortMode = 'recommended' | 'price-asc' | 'price-desc' | 'new'
export type Vista = { query: string; category: string; maxPrice: number | null; onlyAvailable: boolean; onlyDeals: boolean; sort: SortMode; limit: number }

const VISTA_KEY = 'jb-catalogo'
export const PAGE_SIZE = 12
const VACIA: Vista = { query: '', category: 'Todos', maxPrice: null, onlyAvailable: false, onlyDeals: false, sort: 'recommended', limit: PAGE_SIZE }

function leerVista(): Vista {
  try {
    const value = JSON.parse(sessionStorage.getItem(VISTA_KEY) || 'null') as Partial<Vista> | null
    return value && typeof value === 'object' ? { ...VACIA, ...value } : VACIA
  } catch { return VACIA }
}

// La primera página viene dibujada del servidor, que no conoce lo guardado:
// ahí se aplica después de cargar. En las siguientes visitas se usa de una vez.
let yaCargo = false

export function useVista(categorias: string[]) {
  const [vista, setVista] = useState<Vista>(() => (yaCargo ? leerVista() : VACIA))
  const lista = useRef(yaCargo)
  useEffect(() => {
    if (!yaCargo) {
      const entrada = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      if (entrada && entrada.type !== 'navigate') setVista(leerVista())
      yaCargo = true
    }
    lista.current = true
  }, [])
  useEffect(() => {
    if (!lista.current) return
    try { sessionStorage.setItem(VISTA_KEY, JSON.stringify(vista)) } catch { /* sin almacenamiento */ }
  }, [vista])
  /** Cambia un filtro. La lista vuelve a empezar por los primeros productos. */
  const cambiar = (parte: Partial<Vista>) => setVista((current) => ({ ...current, limit: PAGE_SIZE, ...parte }))
  // Una categoría guardada que ya no existe no puede dejar el catálogo vacío.
  const category = vista.category === 'Todos' || categorias.includes(vista.category) ? vista.category : 'Todos'
  return { vista: { ...vista, category }, cambiar, limpiar: () => cambiar({ query: '', category: 'Todos', maxPrice: null, onlyAvailable: false, onlyDeals: false }) }
}
