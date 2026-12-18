import { useEffect, useMemo, useRef } from 'react'
import { ArrowLeft, Search as SearchIcon, X } from 'lucide-react'
import { priceRange } from '@/lib/variants'
import { WhatsAppIcon, money } from '../ui'
import { Foto } from './Foto'
import { categoryIcon, matchesQuery, normalizeText } from './shared'
import type { Product } from './shared'

/** Buscador a pantalla completa: muestra resultados con foto y precio
 * mientras se escribe. Tocar uno abre su ficha; «Ver todos» lleva al
 * catálogo con esa búsqueda aplicada. */
export function SearchPanel({ products, query, categories, whatsapp, onQuery, onOpen, onCategory, onSeeAll, onClose }: {
  products: Product[]; query: string; categories: string[]; whatsapp: string
  onQuery: (value: string) => void; onOpen: (product: Product) => void; onCategory: (category: string) => void; onSeeAll: () => void; onClose: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 80)
    return () => clearTimeout(timer)
  }, [])

  const text = query.trim()
  // Primero los artículos que llevan la palabra en el nombre; después los que
  // solo la mencionan en la descripción, las opciones o la categoría.
  const results = useMemo(() => {
    if (!text) return []
    const words = normalizeText(text).split(' ').filter(Boolean)
    const inName = (product: Product) => { const name = normalizeText(product.name); return words.every((word) => name.includes(word)) }
    const found = products.filter((product) => matchesQuery(product, text))
    return [...found.filter(inName), ...found.filter((product) => !inName(product))]
  }, [products, text])
  const suggested = useMemo(() => {
    const best = products.filter((product) => product.bestSeller && product.stock > 0)
    return (best.length ? best : products.filter((product) => product.stock > 0)).slice(0, 4)
  }, [products])

  const row = (product: Product) => {
    const range = priceRange(product)
    return (
      <li key={product.id}>
        <button type="button" className="sr-item" onClick={() => onOpen(product)}>
          <Foto src={product.image} category={product.category} size={56} />
          <span className="sr-name">{product.name}<small>{product.stock <= 0 ? 'Agotado' : product.category}</small></span>
          <b className="num">{range.min !== range.max && <small>Desde</small>}{money(range.min)}</b>
        </button>
      </li>
    )
  }

  return (
    <>
      <form className="sr-bar" role="search" onSubmit={(event) => { event.preventDefault(); if (text) onSeeAll() }}>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar el buscador"><ArrowLeft size={22} aria-hidden="true" /></button>
        <div className="search">
          <SearchIcon size={19} aria-hidden="true" />
          <input ref={inputRef} className="input" type="search" name="q" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="Buscar productos…" aria-label="Buscar productos" value={query} onChange={(event) => onQuery(event.target.value)} />
          {query && <button type="button" className="search-clear" onClick={() => { onQuery(''); inputRef.current?.focus() }} aria-label="Borrar la búsqueda"><X size={18} aria-hidden="true" /></button>}
        </div>
      </form>
      <div className="layer-body sr-body">
        {!text && <>
          <h3 className="sr-heading">Categorías</h3>
          <div className="sr-cats">
            {categories.map((item) => {
              const Icon = categoryIcon(item)
              return <button type="button" className="chip" key={item} onClick={() => onCategory(item)}><Icon size={16} />{item}</button>
            })}
          </div>
          {suggested.length > 0 && <>
            <h3 className="sr-heading">{suggested.some((product) => product.bestSeller) ? 'Los más vendidos' : 'Disponibles ahora'}</h3>
            <ul className="sr-list">{suggested.map(row)}</ul>
          </>}
        </>}
        {text && results.length > 0 && <>
          <p className="sr-count" aria-live="polite">{results.length} {results.length === 1 ? 'resultado' : 'resultados'}</p>
          <ul className="sr-list">{results.slice(0, 8).map(row)}</ul>
          <button type="button" className="btn btn-secondary btn-block sr-all" onClick={onSeeAll}>{results.length > 8 ? `Ver los ${results.length} resultados en el catálogo` : 'Ver los resultados en el catálogo'}</button>
        </>}
        {text && results.length === 0 && (
          <div className="empty" aria-live="polite">
            <SearchIcon aria-hidden="true" />
            <h3>No encontramos «{text}»</h3>
            <p>Prueba con otra palabra, o pregúntanos por WhatsApp si lo tenemos.</p>
            <a className="btn btn-whatsapp" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola, estoy buscando: ${text}`)}`} target="_blank" rel="noreferrer"><WhatsAppIcon size={18} />Preguntar por WhatsApp</a>
          </div>
        )}
      </div>
    </>
  )
}
