import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, CircleAlert, MessageCircle, Share2, ShieldCheck, ShoppingCart, Truck, X } from 'lucide-react'
import { hasOwnPrice, optionPrice, optionStock, tracksOptionStock, variantFor } from '@/lib/variants'
import { Stepper, WhatsAppIcon, money } from '../ui'
import { Foto } from './Foto'
import { Gallery, PhotoViewer } from './Gallery'
import { ProductCard } from './ProductCard'
import type { AddHandler, OpenHandler } from './ProductCard'
import { Rail } from './Rail'
import { buildGallery, defaultOption, discountPercent, galleryIndexFor, parseOptions } from './shared'
import type { Product } from './shared'

/** Deja pasar un texto general de la tienda solo si no promete garantía. */
const sinGarantia = (texto = '') => (/garant/i.test(texto) ? '' : texto)

/** Ficha completa del producto. En el teléfono ocupa toda la pantalla; en
 * computadora es un diálogo de dos columnas. Tiene galería con ampliación,
 * opciones con su precio y su disponibilidad, cantidad, descripción,
 * detalles, artículos parecidos y el botón de agregar fijo abajo.
 * Agregar NO abre el carrito: solo muestra un aviso y sube el contador. */
export function ProductSheet({ product, initialOption, initialIndex, copy, cartCount, whatsapp, related, onAdd, onOpenCart, onOpenProduct, onShare, onClose }: {
  product: Product; initialOption: string; initialIndex: number; copy: Record<string, string>; cartCount: number; whatsapp: string; related: Product[]
  onAdd: AddHandler; onOpenCart: () => void; onOpenProduct: OpenHandler; onShare: (product: Product) => void; onClose: () => void
}) {
  const options = useMemo(() => parseOptions(product), [product])
  const gallery = useMemo(() => buildGallery(product, options), [product, options])
  const [selected, setSelected] = useState(() => defaultOption(product, initialOption))
  const [index, setIndex] = useState(() => Math.min(Math.max(0, initialIndex), gallery.length - 1))
  const [quantity, setQuantity] = useState(1)
  const [added, setAdded] = useState(false)
  const [viewer, setViewer] = useState<number | null>(null)

  const variant = variantFor(product, selected)
  const description = variant?.description || product.description
  const tracking = tracksOptionStock(product)
  const price = optionPrice(product, selected)
  const percent = discountPercent(product, selected)
  // Unidades de la opción elegida (o del producto, si comparten cantidad).
  const available = optionStock(product, selected)
  const soldOut = available <= 0
  const hasImageOptions = options.some((option) => variantFor(product, option)?.image)
  const isOut = (option: string) => tracking && optionStock(product, option) <= 0

  // Al cambiar de opción, la cantidad no puede pasar de lo que hay de esa.
  useEffect(() => { setQuantity((q) => Math.min(Math.max(1, q), Math.max(1, available))) }, [available])

  const handleIndex = (next: number) => {
    setIndex(next)
    const option = gallery[next]?.option
    if (option) setSelected(option)
  }
  const pickOption = (option: string) => {
    setSelected(option)
    const galleryIndex = galleryIndexFor(gallery, option)
    if (galleryIndex >= 0) setIndex(galleryIndex)
  }
  const handleAdd = () => {
    if (soldOut) return
    if (!onAdd(product, selected || undefined, quantity)) return
    setAdded(true)
    setTimeout(() => setAdded(false), 1400)
  }

  const trust = [
    { icon: Truck, title: copy.benefit3Title || 'Entrega rápida', text: copy.benefit3Text || copy.heroBadge || 'Envíos a todo el país' },
    { icon: MessageCircle, title: copy.benefit2Title || 'Pedidos por WhatsApp', text: copy.benefit2Text || 'Coordina pago y entrega directo con nosotros.' },
    // El texto general de la tienda habla de garantía. En la ficha solo se
    // menciona si este producto la tiene registrada en el panel.
    product.warranty
      ? { icon: ShieldCheck, title: `Garantía: ${product.warranty}`, text: 'Las condiciones salen en tu factura.' }
      : { icon: ShieldCheck, title: sinGarantia(copy.benefit1Title) || 'Productos originales', text: sinGarantia(copy.benefit1Text) || 'Equipos y accesorios verificados.' },
  ]
  const askUrl = `https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola, tengo una pregunta sobre este artículo: ${product.name}${selected ? ` (${selected})` : ''}`)}`
  const stockLabel = soldOut ? (tracking && product.stock > 0 ? 'Esta opción está agotada' : 'Agotado') : available <= 5 ? `Solo quedan ${available}` : 'Disponible'

  return (
    <>
      <header className="pd-bar">
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar el artículo"><ArrowLeft size={22} className="pd-bar-back" aria-hidden="true" /><X size={22} className="pd-bar-x" aria-hidden="true" /></button>
        <p className="pd-bar-title">{product.name}</p>
        <button type="button" className="icon-btn" onClick={() => onShare(product)} aria-label="Compartir este artículo"><Share2 size={20} aria-hidden="true" /></button>
        <button type="button" className="icon-btn pd-bar-cart" onClick={onOpenCart} aria-label={cartCount > 0 ? `Ver el carrito, ${cartCount} artículos` : 'Ver el carrito'}>
          <ShoppingCart size={21} aria-hidden="true" />
          {cartCount > 0 && <span className="count-dot" key={cartCount}>{cartCount}</span>}
        </button>
      </header>

      <div className="pd-scroll">
        <div className="pd-layout">
          <div className="pd-media">
            <div className="pd-stage">
              <Gallery items={gallery} index={index} onIndexChange={handleIndex} alt={product.name} category={product.category} className="pd-gallery" arrows eager onZoom={product.image || gallery.length > 1 ? setViewer : undefined} />
              {percent > 0 && <span className="offer-tag pd-offer"><span>-{percent}%</span></span>}
            </div>
            {gallery.length > 1 && (
              <div className="pd-thumbs" role="group" aria-label="Fotos del artículo">
                {gallery.map((item, i) => (
                  <button type="button" key={`${item.image}-${i}`} className={i === index ? 'active' : ''} onClick={() => handleIndex(i)} aria-label={`Foto ${i + 1}${item.option ? `: ${item.option}` : ''}`} aria-pressed={i === index}>
                    <Foto src={item.image} category={product.category} size={64} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pd-info">
            <p className="pd-category">{product.category}</p>
            <h2 className="pd-title">{product.name}</h2>

            <div className="pd-price">
              <p className="price">
                <span className="price-now">{money(price)}</span>
                {percent > 0 && <s className="price-was"><span className="sr-only">Antes </span>{money(product.originalPrice)}</s>}
              </p>
              {percent > 0 && <p className="pd-save">Ahorras {money(product.originalPrice - product.price)}</p>}
            </div>

            <div className="pd-status">
              <span className={`badge ${soldOut ? 'badge-danger' : available <= 5 ? 'badge-warning' : 'badge-success'}`}>
                {soldOut ? <CircleAlert size={13} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}{stockLabel}
              </span>
              {product.warranty && <span className="badge badge-info"><ShieldCheck size={13} aria-hidden="true" />Garantía: {product.warranty}</span>}
              {product.bestSeller && <span className="badge">Más vendido</span>}
              {product.isNew && <span className="badge">Nuevo</span>}
            </div>

            {options.length > 0 && (
              <section className="pd-block" aria-label="Opciones">
                <div className="pd-block-head">
                  <h3>Opción: <strong>{selected}</strong></h3>
                  <span>{options.length} {options.length === 1 ? 'opción' : 'opciones'}</span>
                </div>
                {hasImageOptions ? (
                  <div className="pd-variants">
                    {options.map((option) => (
                      <button type="button" key={option} className={`${option === selected ? 'active' : ''} ${isOut(option) ? 'out' : ''}`} aria-pressed={option === selected} onClick={() => pickOption(option)}>
                        <span className="pd-variant-img"><Foto src={variantFor(product, option)?.image || product.image} category={product.category} size={72} /></span>
                        <span className="pd-variant-name">{option}</span>
                        {isOut(option) ? <span className="pd-variant-note">Agotado</span> : hasOwnPrice(product, option) && <span className="pd-variant-note num">{money(optionPrice(product, option))}</span>}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="pd-chips">
                    {options.map((option) => (
                      <button type="button" key={option} className={`${option === selected ? 'active' : ''} ${isOut(option) ? 'out' : ''}`} aria-pressed={option === selected} onClick={() => pickOption(option)}>
                        <span>{option}</span>
                        {isOut(option) ? <small>Agotado</small> : hasOwnPrice(product, option) && <small className="num">{money(optionPrice(product, option))}</small>}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {!soldOut && <div className="pd-block pd-qty">
              <h3>Cantidad</h3>
              <Stepper value={quantity} max={available} onChange={setQuantity} label="Cantidad" />
              <span className="pd-qty-max">{available === 1 ? 'Queda 1 unidad' : `Hay ${available} disponibles`}</span>
            </div>}

            <a className="pd-ask" href={askUrl} target="_blank" rel="noreferrer"><WhatsAppIcon size={18} />¿Tienes una duda? Pregunta por WhatsApp</a>

            <ul className="pd-trust">
              {trust.map(({ icon: TrustIcon, title, text }) => (
                <li key={title}><TrustIcon size={20} aria-hidden="true" /><div><strong>{title}</strong><span>{text}</span></div></li>
              ))}
            </ul>

            {description && (
              <section className="pd-block pd-desc">
                <h3>Descripción</h3>
                <p>{description}</p>
              </section>
            )}

            <section className="pd-block">
              <h3>Detalles</h3>
              <dl className="pd-specs">
                <div><dt>Categoría</dt><dd>{product.category}</dd></div>
                {selected && <div><dt>Opción elegida</dt><dd>{selected}</dd></div>}
                <div><dt>Disponibilidad</dt><dd>{stockLabel}</dd></div>
                <div><dt>Garantía</dt><dd>{product.warranty || 'Este artículo no tiene garantía registrada'}</dd></div>
                <div><dt>Pago y entrega</dt><dd>Se coordinan contigo al confirmar el pedido</dd></div>
              </dl>
            </section>
          </div>
        </div>

        {related.length > 0 && (
          <section className="pd-related" aria-label="Artículos parecidos">
            <h3>También te puede interesar</h3>
            <Rail label="Artículos parecidos">
              {related.map((item) => <ProductCard key={item.id} product={item} compact onAdd={onAdd} onOpen={onOpenProduct} onShare={onShare} />)}
            </Rail>
          </section>
        )}
      </div>

      <footer className="pd-buybar">
        <div className="pd-buybar-total">
          <span>{soldOut ? 'Agotado' : quantity > 1 ? `${quantity} unidades` : 'Total'}</span>
          <strong className="num" key={price * quantity}>{money(price * quantity)}</strong>
        </div>
        {soldOut ? (
          <a className="btn btn-lg btn-whatsapp pd-add" href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hola, quiero saber cuándo vuelve a estar disponible: ${product.name}${selected ? ` (${selected})` : ''}`)}`} target="_blank" rel="noreferrer"><WhatsAppIcon size={19} />Preguntar cuándo llega</a>
        ) : <button type="button" className={`btn btn-lg btn-primary pd-add ${added ? 'is-done' : ''}`} onClick={handleAdd}>
          {added ? <><Check size={20} aria-hidden="true" />Agregado</> : <><ShoppingCart size={20} aria-hidden="true" />Agregar al carrito</>}
        </button>}
      </footer>

      <PhotoViewer open={viewer !== null} items={gallery} start={viewer ?? 0} alt={product.name} onClose={() => setViewer(null)} />
    </>
  )
}
