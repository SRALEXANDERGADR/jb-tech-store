import { memo, useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import { Check, Flame, Share2, ShoppingCart } from 'lucide-react'
import { optionPrice, optionStock, priceRange, tracksOptionStock, variantFor } from '@/lib/variants'
import { money } from '../ui'
import { Foto } from './Foto'
import { Gallery } from './Gallery'
import { buildGallery, defaultOption, discountPercent, firstGalleryIndex, galleryIndexFor, parseOptions } from './shared'
import type { Product } from './shared'

export type AddHandler = (product: Product, option: string | undefined, quantity: number) => boolean
export type OpenHandler = (product: Product, option: string, index: number) => void

/** Tarjeta de un producto. `compact` es la versión de los carriles que se
 * deslizan de lado: una sola foto fija (para que deslizar el carril no se
 * confunda con deslizar las fotos) y sin miniaturas de opciones. */
export const ProductCard = memo(function ProductCard({ product, onAdd, onOpen, onShare, compact = false, eager = false }: {
  product: Product; onAdd: AddHandler; onOpen: OpenHandler; onShare: (product: Product) => void; compact?: boolean; eager?: boolean
}) {
  const options = useMemo(() => parseOptions(product), [product])
  const gallery = useMemo(() => buildGallery(product, options), [product, options])
  const [selected, setSelected] = useState(() => defaultOption(product))
  const [picked, setPicked] = useState(false)
  const [index, setIndex] = useState(() => firstGalleryIndex(product, gallery, selected))
  const [added, setAdded] = useState(false)
  const range = priceRange(product)
  // Si las opciones no valen todas igual, se muestra "Desde RD$…" hasta que
  // el cliente toque una opción; ahí se ve el precio de esa.
  const showFrom = range.min !== range.max && !picked
  const shownPrice = showFrom ? range.min : optionPrice(product, selected)
  const percent = showFrom ? 0 : discountPercent(product, selected)
  const soldOut = product.stock <= 0
  const selectedOut = tracksOptionStock(product) && optionStock(product, selected) <= 0
  const swatchOptions = options.filter((option) => variantFor(product, option)?.image)
  const hasSwatches = swatchOptions.length > 0
  const textOnlyOptions = options.length > 0 && !hasSwatches
  // Con opciones de solo texto, con la opción elegida agotada o con precios
  // distintos, el botón abre la ficha para escoger primero.
  const mustChoose = textOnlyOptions || selectedOut || showFrom || (compact && options.length > 1)

  const handleIndex = (next: number) => {
    setIndex(next)
    const option = gallery[next]?.option
    if (option) { setSelected(option); setPicked(true) }
  }
  const pickOption = (option: string) => {
    setSelected(option)
    setPicked(true)
    const galleryIndex = galleryIndexFor(product, gallery, option)
    if (galleryIndex >= 0) setIndex(galleryIndex)
  }
  const open = () => onOpen(product, selected, index)
  const handleAdd = (event: MouseEvent) => {
    event.stopPropagation()
    if (mustChoose) { open(); return }
    if (onAdd(product, selected || undefined, 1)) {
      setAdded(true)
      setTimeout(() => setAdded(false), 1100)
    }
  }
  const openFromLink = (event: MouseEvent) => {
    // Con Ctrl o clic central se respeta el enlace (abre el artículo en otra pestaña).
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) { event.stopPropagation(); return }
    event.preventDefault()
    event.stopPropagation()
    open()
  }

  return (
    <article className={`pcard ${compact ? 'pcard-compact' : ''} ${soldOut ? 'is-out' : ''}`} onClick={open}>
      <div className="pcard-media">
        {compact
          ? <div className="pcard-photo"><Foto src={product.image} category={product.category} size={400} eager={eager} texto relleno /></div>
          : <Gallery items={gallery} index={index} onIndexChange={handleIndex} alt={product.name} category={product.category} className="pcard-gallery" eager={eager} />}
        <div className="pcard-flags">
          {percent > 0 && <span className="offer-tag"><span>-{percent}%</span></span>}
          {product.bestSeller && <span className="badge badge-ink"><Flame size={12} aria-hidden="true" />Más vendido</span>}
          {!product.bestSeller && product.isNew && <span className="badge badge-ink">Nuevo</span>}
        </div>
        <button type="button" className="pcard-share" aria-label={`Compartir ${product.name}`} onClick={(event) => { event.stopPropagation(); onShare(product) }}><Share2 size={16} aria-hidden="true" /></button>
        {soldOut && <span className="pcard-out">Agotado</span>}
      </div>
      <div className="pcard-body">
        <h3 className="pcard-name"><a href={`/p/${product.id}`} onClick={openFromLink}>{product.name}</a></h3>
        {!compact && hasSwatches && (
          <div className="pcard-swatches" onClick={(event) => event.stopPropagation()}>
            {swatchOptions.slice(0, 4).map((option) => (
              <button type="button" key={option} className={`${option === selected ? 'active' : ''} ${tracksOptionStock(product) && optionStock(product, option) <= 0 ? 'out' : ''}`} title={option} aria-label={`Ver la opción ${option}`} aria-pressed={option === selected} onClick={() => pickOption(option)}>
                <Foto src={variantFor(product, option)?.image} category={product.category} size={36} />
              </button>
            ))}
            {swatchOptions.length > 4 && <span className="pcard-more">+{swatchOptions.length - 4}</span>}
          </div>
        )}
        {(textOnlyOptions || (compact && hasSwatches)) && <p className="pcard-hint">{options.length} {options.length === 1 ? 'opción' : 'opciones'}</p>}
        <div className="pcard-buy">
          <p className="price">
            {showFrom && <span className="price-from">Desde</span>}
            <span className="price-now">{money(shownPrice)}</span>
            {percent > 0 && <s className="price-was"><span className="sr-only">Antes </span>{money(product.originalPrice)}</s>}
          </p>
          <p className="pcard-stock" data-state={soldOut ? 'out' : product.stock <= 5 ? 'low' : 'ok'}>
            {soldOut ? 'Sin unidades por ahora' : product.stock === 1 ? 'Queda 1' : product.stock <= 5 ? `Quedan ${product.stock}` : 'Disponible'}
          </p>
          <button type="button" className={`btn btn-sm pcard-add ${added ? 'is-done' : ''} ${mustChoose ? 'btn-secondary' : 'btn-primary'}`} disabled={soldOut} onClick={handleAdd} aria-label={soldOut ? `${product.name}: agotado` : mustChoose ? `Ver las opciones de ${product.name}` : `Agregar ${product.name} al carrito`}>
            {soldOut ? 'Agotado' : added ? <><Check size={16} aria-hidden="true" />Agregado</> : mustChoose ? 'Ver opciones' : <><ShoppingCart size={16} aria-hidden="true" />Agregar</>}
          </button>
        </div>
      </div>
    </article>
  )
})
