// Productos: búsqueda, filtros, tarjetas en el teléfono y tabla en la
// computadora. Desde aquí se edita, se repone, se vende y se ven las compras.
import { Layers, Package, Pencil, Plus, ShoppingBag, ShoppingCart, Trash2 } from 'lucide-react'
import { Foto } from '@/components/store/Foto'
import { CATEGORIES } from '@/lib/store'
import { hasOwnPrice, optionPrice, optionStock, parseOptions, priceRange, tracksOptionStock } from '@/lib/variants'
import type { Ctx } from './contexto'
import { CopiasLigeras } from './CopiasLigeras'
import { CATALOG_FILTERS, money } from './modelo'
import type { Product } from './modelo'
import { Accion, Buscador, Encabezado, Vacio, VerMas, useMedia } from './piezas'

function Precio({ product }: { product: Product }) {
  const range = priceRange(product)
  if (range.min !== range.max) return <span className="adm-price num"><small>Desde</small><b>{money(range.min)}</b></span>
  return (
    <span className="adm-price num">
      <b>{money(product.price)}</b>
      {product.originalPrice > product.price && <s>{money(product.originalPrice)}</s>}
    </span>
  )
}

function Existencia({ product }: { product: Product }) {
  if (product.stock === 0) return <span className="badge badge-danger">Agotado</span>
  if (product.stock <= 3) return <span className="badge badge-warning num">{product.stock === 1 ? 'Queda 1' : `Quedan ${product.stock}`}</span>
  return <span className="badge num">{product.stock} en existencia</span>
}

function PorOpcion({ product }: { product: Product }) {
  if (!tracksOptionStock(product)) return null
  return (
    <p className="adm-product-options">
      {parseOptions(product.options).map((option) => {
        const units = optionStock(product, option)
        return <span key={option} className={units === 0 ? 'is-out' : ''}>{option}: <b className="num">{units}</b>{hasOwnPrice(product, option) ? ` a ${money(optionPrice(product, option))}` : ''}</span>
      })}
    </p>
  )
}

export function Productos({ ctx }: { ctx: Ctx }) {
  const {
    data, query, setQuery, catalogFilter, setCatalogFilter, catalogCategory, setCatalogCategory, catalogProducts, matchesCatalogFilter, uncostedIds, lotsByProduct,
    productLimit, setProductLimit, PAGE, openProduct, openPurchase, openSale, setLotsProductId, confirmDeleteProduct,
  } = ctx
  const tabla = useMedia('(min-width: 1280px)')
  const visibles = catalogProducts.slice(0, productLimit)
  const filtrando = Boolean(query || catalogFilter !== 'todos' || catalogCategory)
  const quitarFiltros = () => { setQuery(''); setCatalogFilter('todos'); setCatalogCategory('') }

  /** Datos de cada producto para la lista (los mismos de siempre). */
  const info = (product: Product) => {
    const options = parseOptions(product.options)
    const tracking = tracksOptionStock(product)
    const range = priceRange(product)
    const ranged = range.min !== range.max
    const margin = !ranged && product.price > 0 && product.cost > 0 ? Math.round(((product.price - product.cost) / product.price) * 100) : null
    return { options, tracking, margin, noCost: uncostedIds.has(product.id), lotCount: lotsByProduct.get(product.id)?.length ?? 0, offer: product.originalPrice > product.price }
  }
  const detalle = (product: Product, options: string[]) => `${product.category}${options.length > 0 ? `, ${options.length} ${options.length === 1 ? 'opción' : 'opciones'}` : ''}`

  return (
    <>
      <Encabezado title="Productos" subtitle={`${data.products.length} ${data.products.length === 1 ? 'producto' : 'productos'} en el catálogo`}>
        <button type="button" className="btn btn-primary" onClick={() => openProduct()}><Plus size={18} aria-hidden="true" />Nuevo producto</button>
      </Encabezado>
      <CopiasLigeras products={data.products} />

      <div className="adm-toolbar">
        <Buscador value={query} onChange={(next) => { setQuery(next); setProductLimit(PAGE.products) }} placeholder="Buscar producto u opción…" label="Buscar producto u opción" />
        <select className="select adm-toolbar-select" value={catalogCategory} onChange={(event) => { setCatalogCategory(event.target.value); setProductLimit(PAGE.products) }} aria-label="Filtrar por categoría">
          <option value="">Todas las categorías</option>
          {CATEGORIES.filter((category) => data.products.some((product) => product.category === category)).map((category) => <option key={category} value={category}>{category}</option>)}
        </select>
      </div>
      <div className="adm-chips" role="group" aria-label="Filtrar productos">
        {CATALOG_FILTERS.map((filter) => {
          const count = data.products.filter((product) => matchesCatalogFilter(product, filter.id)).length
          if (filter.id !== 'todos' && count === 0 && catalogFilter !== filter.id) return null
          return <button type="button" key={filter.id} className="chip" aria-pressed={catalogFilter === filter.id} onClick={() => { setCatalogFilter(filter.id); setProductLimit(PAGE.products) }}>{filter.label} <small>{count}</small></button>
        })}
      </div>

      {!catalogProducts.length ? (
        data.products.length ? (
          <Vacio icon={Package} title="Ningún producto coincide">
            <p>Prueba con otra palabra o quita los filtros.</p>
            {filtrando && <button type="button" className="btn btn-secondary" onClick={quitarFiltros}>Quitar filtros</button>}
          </Vacio>
        ) : (
          <Vacio icon={Package} title="Todavía no tienes productos">
            <p>Crea el primero: ponle foto, precio y cuántas unidades compraste.</p>
            <button type="button" className="btn btn-primary" onClick={() => openProduct()}><Plus size={18} aria-hidden="true" />Nuevo producto</button>
          </Vacio>
        )
      ) : tabla ? (
        <div className="adm-card adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">Producto</th>
                <th scope="col" className="is-num">Precio</th>
                <th scope="col">Existencia</th>
                <th scope="col" className="is-num">Costo</th>
                <th scope="col" className="is-num">Margen</th>
                <th scope="col"><span className="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((product) => {
                const { options, tracking, margin, noCost, lotCount, offer } = info(product)
                return (
                  <tr key={product.id} className={!product.active ? 'is-hidden' : ''}>
                    <th scope="row">
                      <div className="adm-cell-product">
                        <Foto className="adm-thumb" src={product.image} category={product.category} size={52} />
                        <div>
                          <strong>{product.name}</strong>
                          <span className="adm-muted">{detalle(product, options)}</span>
                          <PorOpcion product={product} />
                          {(!product.active || offer || tracking) && (
                            <span className="adm-tags">
                              {!product.active && <span className="badge badge-ink">Oculto</span>}
                              {offer && <span className="badge adm-badge-offer">En oferta</span>}
                              {tracking && <span className="badge badge-info">Cantidad por opción</span>}
                            </span>
                          )}
                        </div>
                      </div>
                    </th>
                    <td className="is-num"><Precio product={product} /></td>
                    <td><Existencia product={product} /></td>
                    <td className="is-num num">{noCost ? <span className="badge badge-danger">Sin costo</span> : tracking ? <span className="adm-muted">Por opción</span> : money(product.cost)}</td>
                    <td className="is-num num">{margin === null ? <span className="adm-muted" aria-label="No aplica">–</span> : <span className={margin < 15 ? 'badge badge-warning' : ''}>{margin}%</span>}</td>
                    <td>
                      <div className="adm-cell-actions">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openProduct(product)}><Pencil size={15} aria-hidden="true" />Editar</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openPurchase(product)}><ShoppingBag size={15} aria-hidden="true" />Reponer</button>
                        <button type="button" className="icon-btn icon-btn-sm icon-btn-line" title="Vender" aria-label={`Vender ${product.name}`} disabled={product.stock <= 0} onClick={() => openSale(product)}><ShoppingCart size={16} aria-hidden="true" /></button>
                        <button type="button" className="icon-btn icon-btn-sm icon-btn-line" title="Ver compras" aria-label={`Ver las compras de ${product.name}`} disabled={!lotCount} onClick={() => setLotsProductId(product.id)}><Layers size={16} aria-hidden="true" /></button>
                        <button type="button" className="icon-btn icon-btn-sm icon-btn-line adm-icon-danger" title="Enviar a la papelera" aria-label={`Enviar ${product.name} a la papelera`} onClick={() => confirmDeleteProduct(product)}><Trash2 size={16} aria-hidden="true" /></button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className="adm-cards-grid">
          {visibles.map((product) => {
            const { options, tracking, margin, noCost, lotCount, offer } = info(product)
            return (
              <li key={product.id} className={`adm-card adm-product ${!product.active ? 'is-hidden' : ''}`}>
                <div className="adm-product-main">
                  <Foto className="adm-thumb adm-thumb-lg" src={product.image} category={product.category} size={72} />
                  <div className="adm-product-text">
                    <h2>{product.name}</h2>
                    <p className="adm-muted">{detalle(product, options)}</p>
                    <Precio product={product} />
                  </div>
                </div>
                <div className="adm-tags">
                  <Existencia product={product} />
                  {noCost ? <span className="badge badge-danger">Sin costo registrado</span> : !tracking && <span className="badge num">Costo {money(product.cost)}</span>}
                  {margin !== null && <span className={`badge num ${margin < 15 ? 'badge-warning' : ''}`}>Margen {margin}%</span>}
                  {offer && <span className="badge adm-badge-offer">En oferta</span>}
                  {tracking && <span className="badge badge-info">Cantidad por opción</span>}
                  {!product.active && <span className="badge badge-ink">Oculto</span>}
                </div>
                <PorOpcion product={product} />
                <div className="adm-actions">
                  <Accion icon={Pencil} label="Editar" onClick={() => openProduct(product)} />
                  <Accion icon={ShoppingBag} label="Reponer" onClick={() => openPurchase(product)} />
                  <Accion icon={ShoppingCart} label="Vender" disabled={product.stock <= 0} onClick={() => openSale(product)} />
                  <Accion icon={Layers} label="Compras" disabled={!lotCount} onClick={() => setLotsProductId(product.id)} />
                  <Accion icon={Trash2} label="Papelera" danger onClick={() => confirmDeleteProduct(product)} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <VerMas shown={visibles.length} total={catalogProducts.length} noun="productos" onMore={() => setProductLimit((limit) => limit + PAGE.products)} />
    </>
  )
}
