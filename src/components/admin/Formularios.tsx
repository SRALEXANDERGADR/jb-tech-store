// Los demás formularios del panel: cliente, pedido, reponer (compra), lotes
// de un producto, repartir una compra entre opciones, venta por fuera, gasto
// y socio. Todos con etiquetas visibles y los botones siempre abajo.
import { Plus, ShoppingBag, X } from 'lucide-react'
import { Layer, LayerHead } from '@/components/ui'
import { lightPhoto } from '@/lib/ancho'
import { socioDeCaja } from '@/lib/dinero'
import { hasOwnPrice, optionPrice, optionStock, parseOptions, tracksOptionStock } from '@/lib/variants'
import type { Ctx } from './contexto'
import { cents, emptySaleLine, enLista, firstSellableOption, lotStatuses, money, nextLotFor, purchaseDraftFor, shortDate } from './modelo'
import type { CustomerDraft, ExpenseDraft, ExpenseType, OrderDraft, OrderItem, PartnerDraft, SaleDraft } from './modelo'
import { Aviso, Campo, Formulario, LotRow, useLast } from './piezas'

export function FormCliente({ ctx }: { ctx: Ctx }) {
  const { setEditingCustomer, handleSaveCustomer, busy, error } = ctx
  const draft = useLast(ctx.editingCustomer)
  const set = (patch: Partial<CustomerDraft>) => setEditingCustomer((current) => current && { ...current, ...patch })
  return (
    <Formulario open={Boolean(ctx.editingCustomer)} title={draft?.id ? 'Editar cliente' : 'Nuevo cliente'} onClose={() => setEditingCustomer(null)} onSubmit={handleSaveCustomer} busy={busy} submitLabel="Guardar cliente" error={ctx.editingCustomer ? error : ''}>
      {draft && <>
        <Campo label="Nombre"><input className="input" required value={draft.name} onChange={(event) => set({ name: event.target.value })} autoComplete="off" /></Campo>
        <Campo label="Teléfono" optional><input className="input" type="tel" inputMode="tel" value={draft.phone} onChange={(event) => set({ phone: event.target.value })} autoComplete="off" /></Campo>
        <Campo label="Correo" optional><input className="input" type="email" inputMode="email" value={draft.email} onChange={(event) => set({ email: event.target.value })} autoComplete="off" spellCheck={false} /></Campo>
        <Campo label="Dirección" optional><input className="input" value={draft.address} onChange={(event) => set({ address: event.target.value })} autoComplete="off" /></Campo>
        <Campo label="Notas" optional><textarea className="textarea" rows={3} value={draft.notes} onChange={(event) => set({ notes: event.target.value })} /></Campo>
      </>}
    </Formulario>
  )
}

export function FormPedido({ ctx }: { ctx: Ctx }) {
  const { setEditingOrder, handleSaveOrder, busy, error } = ctx
  const draft = useLast(ctx.editingOrder)
  const set = (patch: Partial<OrderDraft>) => setEditingOrder((current) => current && { ...current, ...patch })
  const setItem = (index: number, patch: Partial<OrderItem>) => setEditingOrder((current) => current && { ...current, items: current.items.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)) })
  const subtotal = draft ? draft.items.reduce((sum, item) => sum + item.price * item.quantity, 0) : 0
  const discount = draft ? Math.min(subtotal, draft.discount) : 0
  return (
    <Formulario open={Boolean(ctx.editingOrder)} title="Editar pedido" subtitle="Si cambias una cantidad o quitas un producto, el inventario se ajusta solo." onClose={() => setEditingOrder(null)} onSubmit={handleSaveOrder} busy={busy} submitLabel="Guardar cambios" error={ctx.editingOrder ? error : ''}>
      {draft && <>
        <fieldset className="adm-fieldset">
          <legend>Cliente</legend>
          <Campo label="Nombre del cliente"><input className="input" required value={draft.customerName} onChange={(event) => set({ customerName: event.target.value })} autoComplete="off" /></Campo>
          <div className="adm-grid-2">
            <Campo label="Teléfono"><input className="input" type="tel" inputMode="tel" value={draft.phone} onChange={(event) => set({ phone: event.target.value })} autoComplete="off" /></Campo>
            <Campo label="Correo" optional><input className="input" value={draft.email} inputMode="email" onChange={(event) => set({ email: event.target.value })} autoComplete="off" spellCheck={false} /></Campo>
          </div>
          <Campo label="Dirección"><input className="input" value={draft.address} onChange={(event) => set({ address: event.target.value })} autoComplete="off" /></Campo>
          <Campo label="Notas" optional><input className="input" value={draft.notes} onChange={(event) => set({ notes: event.target.value })} autoComplete="off" /></Campo>
        </fieldset>

        <fieldset className="adm-fieldset">
          <legend>Productos del pedido</legend>
          {draft.items.map((item, index) => (
            <div className="adm-line" key={`${item.id}-${index}`}>
              <div className="adm-line-head">
                <strong>Producto {draft.items.length > 1 ? index + 1 : ''}</strong>
                <button type="button" className="adm-link adm-link-danger" disabled={draft.items.length <= 1} onClick={() => setEditingOrder((current) => current && { ...current, items: current.items.filter((_, rowIndex) => rowIndex !== index) })}><X size={15} aria-hidden="true" />Quitar del pedido</button>
              </div>
              <Campo label="Nombre"><input className="input" value={item.name} onChange={(event) => setItem(index, { name: event.target.value })} autoComplete="off" /></Campo>
              <div className="adm-grid-2">
                <Campo label="Cantidad"><input className="input num" type="number" inputMode="numeric" min={1} value={item.quantity} onChange={(event) => setItem(index, { quantity: Number(event.target.value) })} /></Campo>
                <Campo label="Precio de cada una (RD$)"><input className="input num" type="number" inputMode="decimal" min={0} step="0.01" value={item.price / 100} onChange={(event) => setItem(index, { price: Math.round(Number(event.target.value) * 100) })} /></Campo>
              </div>
              <Campo label="Garantía" optional><input className="input" value={item.warranty ?? ''} maxLength={60} placeholder="Ej. 30 días (vacío = sin registrar)" onChange={(event) => setItem(index, { warranty: event.target.value })} autoComplete="off" /></Campo>
            </div>
          ))}
        </fieldset>

        <fieldset className="adm-fieldset">
          <legend>Descuento y total</legend>
          <Campo label="Descuento (RD$)" optional hint="Se resta del subtotal y sale como una línea aparte en la factura. No cambia el precio guardado de cada producto."><input className="input num" type="number" inputMode="decimal" min={0} step="0.01" value={draft.discount / 100} onChange={(event) => set({ discount: Math.round(Math.max(0, Number(event.target.value)) * 100) })} /></Campo>
          <dl className="adm-sum">
            <div><dt>Subtotal</dt><dd className="num">{money(subtotal)}</dd></div>
            {discount > 0 && <div><dt>Descuento</dt><dd className="num">−{money(discount)}</dd></div>}
            <div className="is-total"><dt>Nuevo total</dt><dd className="num">{money(subtotal - discount)}</dd></div>
          </dl>
        </fieldset>
      </>}
    </Formulario>
  )
}

export function FormCompra({ ctx }: { ctx: Ctx }) {
  const { data, setEditingPurchase, updatePurchaseLine, handleSavePurchase, productById, purchaseProduct, purchaseTracking, purchaseLines, purchaseTotal, purchaseParts, purchaseCheck, purchaseReady, purchaseFunds, partnerNames, fundBalance, fundName, fundPhrase, busy, error } = ctx
  const draft = useLast(ctx.editingPurchase)
  const product = draft ? productById.get(Number(draft.productId)) : undefined
  const tracking = ctx.editingPurchase ? purchaseTracking : product ? tracksOptionStock(product) : false
  const shown = ctx.editingPurchase ? purchaseProduct : product
  const { faltan, sobran, excedidas } = purchaseCheck
  const hint = (fund: string) => fund === 'capital' ? 'Con lo que empezó el negocio'
    : fund === 'reinversion' ? 'Lo que guardas de la ganancia para comprar más'
    : fund === 'retirar' ? 'Tu dinero personal'
    : fund.startsWith('socio:') ? 'Lo que puso para comprar mercancía'
    : 'Lo que se le debe de su ganancia'
  const setAmount = (fund: string, amount: string) => setEditingPurchase((current) => current && { ...current, amounts: { ...current.amounts, [fund]: amount } })
  /** Pasa a pagar con varios: lo ya elegido pone todo lo que tiene. */
  const usarVarios = () => setEditingPurchase((current) => {
    if (!current) return current
    const amount = Math.min(purchaseTotal, Math.max(0, fundBalance(current.fund)))
    return { ...current, several: true, amounts: amount > 0 ? { [current.fund]: String(amount / 100) } : {} }
  })
  const deSocio = (draft?.several ? purchaseParts.map((part) => part.fund) : [draft?.fund ?? '']).filter((fund) => socioDeCaja(fund))
  const nombresSocios = [...new Set(deSocio.map((fund) => partnerNames.get(socioDeCaja(fund)) ?? 'tu socio'))]
  return (
    <Formulario open={Boolean(ctx.editingPurchase)} title="Reponer (registrar compra)" subtitle="Cada compra queda como un lote con su propio costo." onClose={() => setEditingPurchase(null)} onSubmit={(event) => handleSavePurchase(event, { lines: purchaseLines, funds: purchaseParts, ready: purchaseReady })} busy={busy} submitLabel="Registrar compra" submitDisabled={!draft?.productId || !purchaseReady} error={ctx.editingPurchase ? error : ''}>
      {draft && <>
        <p className="adm-form-intro">Pon cuántas compraste y a cuánto te salió cada una. Se suma a la existencia y se saca del dinero que elijas abajo: puede ser de uno solo o un poco de cada uno.</p>
        <Campo label="Producto">
          <select className="select" required value={draft.productId} onChange={(event) => setEditingPurchase((current) => current && { ...purchaseDraftFor(productById.get(Number(event.target.value))), notes: current.notes, fund: current.fund, several: current.several, amounts: current.amounts })}>
            <option value="" disabled>Selecciona un producto</option>
            {[...data.products].sort((a, b) => a.name.localeCompare(b.name)).map((item) => <option key={item.id} value={item.id}>{item.name} (hay {item.stock})</option>)}
          </select>
        </Campo>

        {shown && tracking ? (
          <fieldset className="adm-fieldset">
            <legend>Cuántas compraste de cada opción</legend>
            <Campo label="Costo igual para todas (RD$)" optional hint="Se usa en las opciones donde no pongas un costo."><input className="input num" type="number" inputMode="decimal" min={0} step="0.01" value={draft.sameCost} onChange={(event) => setEditingPurchase((current) => current && { ...current, sameCost: event.target.value })} placeholder="Ej. 26" /></Campo>
            <div className="adm-restock" role="table" aria-label="Cantidad y costo por opción">
              <div className="adm-restock-head" role="row"><span role="columnheader">Opción</span><span role="columnheader">Cantidad</span><span role="columnheader">Costo de cada una</span></div>
              {draft.lines.map((line, index) => {
                const variant = shown.variantImages?.find((entry) => entry.option === line.option)
                return (
                  <div className="adm-restock-row" role="row" key={line.option}>
                    <div className="adm-restock-option" role="cell">{variant?.image ? <img src={lightPhoto(variant.image, 640)} alt="" width={40} height={40} /> : null}<span>{line.option}<small>hay {optionStock(shown, line.option)}</small></span></div>
                    <span role="cell"><input className="input num" type="number" inputMode="numeric" min={0} value={line.quantity} onChange={(event) => updatePurchaseLine(index, { quantity: event.target.value })} placeholder="0" aria-label={`Cantidad de ${line.option}`} /></span>
                    <span role="cell"><input className="input num" type="number" inputMode="decimal" min={0} step="0.01" value={line.unitCost} onChange={(event) => updatePurchaseLine(index, { unitCost: event.target.value })} placeholder={draft.sameCost || 'RD$'} aria-label={`Costo de cada ${line.option}`} /></span>
                  </div>
                )
              })}
            </div>
            <p className="field-hint">Deja en blanco las opciones que no compraste. Cada opción con cantidad queda como su propio lote.</p>
          </fieldset>
        ) : (
          <>
            <div className="adm-grid-2">
              <Campo label="Cantidad comprada"><input className="input num" required type="number" inputMode="numeric" min={1} value={draft.lines[0]?.quantity ?? ''} onChange={(event) => updatePurchaseLine(0, { quantity: event.target.value })} /></Campo>
              <Campo label="Costo por unidad (RD$)"><input className="input num" required type="number" inputMode="decimal" min={0} step="0.01" value={draft.lines[0]?.unitCost ?? ''} onChange={(event) => updatePurchaseLine(0, { unitCost: event.target.value })} /></Campo>
            </div>
            {shown && parseOptions(shown.options).length > 1 && <Aviso tone="warning">Este producto tiene opciones pero comparten una sola cantidad. Si cada una tiene su propia cantidad o costo, actívalo en «Editar», en «Cada opción tiene su propia cantidad».</Aviso>}
          </>
        )}

        <Campo label="Notas" optional><input className="input" value={draft.notes} onChange={(event) => setEditingPurchase((current) => current && { ...current, notes: event.target.value })} placeholder="Ej. proveedor, factura…" autoComplete="off" /></Campo>

        <fieldset className="adm-fieldset">
          <legend>¿Con qué dinero?</legend>
          {draft.several ? <>
            <p className="field-hint">Escribe cuánto sale de cada uno. Deja en blanco los que no uses.</p>
            <div className="adm-choices">
              {purchaseFunds.map((fund) => {
                const amount = cents(draft.amounts[fund] ?? '')
                const balance = fundBalance(fund)
                const cabe = Math.min(faltan, balance - amount)
                return (
                  <div key={fund} className={`adm-choice adm-choice-amount ${amount > 0 ? 'is-active' : ''}`}>
                    <span><b>{fundName(fund)}</b><small className="num">Hay {money(balance)}{amount > balance ? <> · <em className="is-negative">no alcanza</em></> : amount > 0 ? <> · después quedan <em>{money(balance - amount)}</em></> : ''}</small></span>
                    <input className="input num" type="number" inputMode="decimal" min={0} step="0.01" placeholder="0" disabled={balance <= 0 && !amount} value={draft.amounts[fund] ?? ''} onChange={(event) => setAmount(fund, event.target.value)} aria-label={`${fundName(fund)}: cuánto sale de aquí (RD$)`} />
                    {cabe > 0 && <button type="button" className="adm-link" onClick={() => setAmount(fund, String((amount + cabe) / 100))}>Poner {money(cabe)} aquí</button>}
                  </div>
                )
              })}
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingPurchase((current) => current && { ...current, several: false, amounts: {}, fund: purchaseParts[0]?.fund ?? current.fund })}>Pagar con un solo dinero</button>
            <p className="field-hint">Al vender, a cada uno le vuelve lo que puso, aunque sea parte de una misma unidad.</p>
          </> : <>
            <div className="adm-choices" role="radiogroup" aria-label="¿Con qué dinero?">
              {purchaseFunds.map((fund) => {
                const balance = fundBalance(fund)
                const left = balance - purchaseTotal
                return (
                  <label key={fund} className={`adm-choice ${draft.fund === fund ? 'is-active' : ''}`}>
                    <input type="radio" name="purchase-fund" value={fund} checked={draft.fund === fund} onChange={() => setEditingPurchase((current) => current && { ...current, fund })} />
                    <span><b>{fundName(fund)}</b><small>{hint(fund)}</small><small className="num">Hay {money(balance)}{purchaseTotal > 0 && (left < 0 ? <> · <em className="is-negative">no alcanza</em></> : <> · después quedan <em>{money(left)}</em></>)}</small></span>
                  </label>
                )
              })}
            </div>
            <button type="button" className="btn btn-secondary" disabled={purchaseTotal <= 0} onClick={usarVarios}><Plus size={18} aria-hidden="true" />Pagar con varios dineros</button>
          </>}
          {nombresSocios.length > 0 && <p className="field-hint">Lo que se gane con la parte de {enLista(nombresSocios)} se divide entre los dos, según su porcentaje.</p>}
        </fieldset>

        {purchaseTotal > 0 && <dl className="adm-sum">
          {draft.several && purchaseParts.map((part) => <div key={part.fund}><dt>{fundName(part.fund)}</dt><dd className="num">{money(part.amount)}</dd></div>)}
          <div className="is-total"><dt>Total de la compra</dt><dd className="num">{money(purchaseTotal)}</dd></div>
        </dl>}
        {faltan > 0 ? <Aviso tone="warning">Faltan {money(faltan)} para pagar la compra. Ponlos de otro dinero o baja la cantidad.</Aviso>
          : sobran > 0 ? <Aviso tone="warning">Pusiste {money(sobran)} de más. Lo que sale de cada dinero tiene que sumar {money(purchaseTotal)}.</Aviso>
          : excedidas.length > 0 ? <Aviso tone="warning">{excedidas.length === 1 ? <>En {fundPhrase(excedidas[0])} hay {money(fundBalance(excedidas[0]))}: no alcanza.</> : <>No alcanza en {enLista(excedidas.map(fundPhrase))}.</>} {draft.several ? 'Saca menos de ahí y ponlo de otro dinero.' : 'Elige otro, toca «Pagar con varios dineros» o baja la cantidad.'}</Aviso>
          : null}
      </>}
    </Formulario>
  )
}

/** Lotes de compra de un producto: de cuál sale cada venta. */
export function Lotes({ ctx }: { ctx: Ctx }) {
  const { setLotsProductId, setSplitDraft, setError, openPurchase, confirmDeletePurchase, partnerNames, busy, error } = ctx
  const product = useLast(ctx.lotsProduct)
  const open = Boolean(ctx.lotsProduct)
  const lots = useLast(open ? ctx.lotsOfProduct : null) ?? []
  const close = () => setLotsProductId(null)
  return (
    <Layer open={open} onClose={close} side="right" label={product ? `Compras de ${product.name}` : 'Compras'} className="adm-layer adm-drawer">
      <LayerHead title="Compras de este producto" subtitle={product?.name} onClose={close} />
      <div className="layer-body adm-form-body">
        {product && (() => {
          const statuses = lotStatuses(lots, product)
          const tracking = tracksOptionStock(product)
          const general = lots.filter((lot) => !lot.option)
          if (!tracking) {
            const next = nextLotFor(lots, product, '')
            return <>
              <p className="adm-form-intro">Cada venta sale primero de la compra más vieja que todavía tenga unidades (la que dice «Se vende ahora»). Cuando esa se acaba, sigue la próxima.</p>
              {next && <Aviso tone="info">La próxima venta sale a costo <b className="num">{money(next.unitCost)}</b> (compra del {shortDate(next.createdAt)}).</Aviso>}
              <div className="adm-lots">{lots.map((lot) => <LotRow key={lot.id} lot={lot} partnerNames={partnerNames} status={statuses.get(lot.id) ?? 'espera'} busy={busy} onDelete={() => confirmDeletePurchase(lot)} />)}</div>
            </>
          }
          return <>
            <p className="adm-form-intro">Cada venta sale primero de la compra más vieja que todavía tenga unidades (la que dice «Se vende ahora»). Cuando esa se acaba, sigue la próxima.</p>
            {general.some((lot) => lot.remainingQuantity > 0) && (
              <section className="adm-lots-group is-warning">
                <h3>Compras sin opción asignada</h3>
                <p className="field-hint">Son de antes de separar por opción: cualquier opción puede salir de aquí con este costo. Toca «Repartir entre opciones» y di cuántas son de cada una, así cada opción sale con su costo real.</p>
                <div className="adm-lots">{general.filter((lot) => lot.remainingQuantity > 0).map((lot) => <LotRow key={lot.id} lot={lot} partnerNames={partnerNames} status={statuses.get(lot.id) ?? 'espera'} general busy={busy} onDelete={() => confirmDeletePurchase(lot)} onSplit={() => { setError(''); setSplitDraft({ purchase: lot, parts: {} }) }} />)}</div>
              </section>
            )}
            {parseOptions(product.options).map((option) => {
              const ofOption = lots.filter((lot) => lot.option === option)
              const next = nextLotFor(lots, product, option)
              return (
                <section className="adm-lots-group" key={option}>
                  <h3>{option} <small className="num">hay {optionStock(product, option)} · precio {money(optionPrice(product, option))}</small></h3>
                  {next ? <p className="adm-next-lot">La próxima venta sale a costo <b className="num">{money(next.unitCost)}</b>{next.option ? '' : ' (de una compra sin opción)'}.</p> : <p className="field-hint">Sin compras con unidades.</p>}
                  {ofOption.length > 0 && <div className="adm-lots">{ofOption.map((lot) => <LotRow key={lot.id} lot={lot} partnerNames={partnerNames} status={statuses.get(lot.id) ?? 'espera'} busy={busy} onDelete={() => confirmDeletePurchase(lot)} />)}</div>}
                </section>
              )
            })}
          </>
        })()}
      </div>
      <footer className="layer-foot adm-form-foot">
        {error && open && !ctx.splitDraft && <Aviso tone="danger" role="alert">{error}</Aviso>}
        <button type="button" className="btn btn-primary btn-block" onClick={() => { const current = ctx.lotsProduct; close(); openPurchase(current) }}><ShoppingBag size={18} aria-hidden="true" />Reponer este producto</button>
      </footer>
    </Layer>
  )
}

export function FormRepartir({ ctx }: { ctx: Ctx }) {
  const { setSplitDraft, handleSplit, productById, busy, error } = ctx
  const draft = useLast(ctx.splitDraft)
  const product = draft ? productById.get(draft.purchase.productId) : undefined
  const options = product ? parseOptions(product.options) : []
  const assigned = draft ? Object.values(draft.parts).reduce((sum, value) => sum + Math.max(0, Math.round(Number(value || 0))), 0) : 0
  const target = draft?.purchase.remainingQuantity ?? 0
  return (
    <Formulario open={Boolean(ctx.splitDraft)} title="Repartir compra" subtitle={product?.name} onClose={() => setSplitDraft(null)} onSubmit={handleSplit} busy={busy} submitLabel="Guardar reparto" submitDisabled={assigned !== target} error={ctx.splitDraft ? error : ''}>
      {draft && <>
        <p className="adm-form-intro">Compra del {shortDate(draft.purchase.createdAt)}: quedan <b className="num">{target}</b> a <b className="num">{money(draft.purchase.unitCost)}</b> cada una. Pon cuántas de esas son de cada opción. No cambia la cantidad ni el dinero: solo dice de cuál opción es cada una.</p>
        <div className="adm-restock adm-restock-2" role="table" aria-label="Cantidad por opción">
          <div className="adm-restock-head" role="row"><span role="columnheader">Opción</span><span role="columnheader">Cantidad</span></div>
          {options.map((option) => (
            <div className="adm-restock-row" role="row" key={option}>
              <div className="adm-restock-option" role="cell"><span>{option}<small>hay {product ? optionStock(product, option) : 0}</small></span></div>
              <span role="cell"><input className="input num" type="number" inputMode="numeric" min={0} value={draft.parts[option] ?? ''} placeholder="0" onChange={(event) => setSplitDraft((current) => current && { ...current, parts: { ...current.parts, [option]: event.target.value } })} aria-label={`Cantidad de ${option}`} /></span>
            </div>
          ))}
        </div>
        <p className={`adm-total-line ${assigned === target ? 'is-ok' : ''}`} role="status">Repartidas <b className="num">{assigned}</b> de <span className="num">{target}</span>{assigned === target ? ' · listo para guardar' : assigned > target ? ` · sobran ${assigned - target}` : ` · faltan ${target - assigned}`}</p>
      </>}
    </Formulario>
  )
}

export function FormVenta({ ctx }: { ctx: Ctx }) {
  const { data, setSaleDraft, updateSaleLine, handleSaveSale, busy, error } = ctx
  const draft = useLast(ctx.saleDraft)
  const set = (patch: Partial<SaleDraft>) => setSaleDraft((current) => current && { ...current, ...patch })
  return (
    <Formulario open={Boolean(ctx.saleDraft)} title="Registrar venta" subtitle="Para lo que vendiste en persona o por WhatsApp." onClose={() => setSaleDraft(null)} onSubmit={handleSaveSale} busy={busy} submitLabel="Registrar venta" busyLabel="Registrando…" error={ctx.saleDraft ? error : ''}>
      {draft && <>
        <p className="adm-form-intro">Se descuenta del inventario y cuenta en Finanzas igual que un pedido de la tienda. El precio lo pones tú (puede ser un precio especial).</p>
        {draft.lines.map((line, index) => {
          const product = data.products.find((item) => String(item.id) === line.productId)
          const options = product ? parseOptions(product.options) : []
          const tracking = product ? tracksOptionStock(product) : false
          const available = product ? optionStock(product, line.option) : 0
          const lineTotal = Math.round(Number(line.quantity || 0)) * cents(line.price)
          const listPrice = product ? optionPrice(product, line.option) : 0
          return (
            <div className="adm-line" key={index}>
              <div className="adm-line-head">
                <strong>Producto {draft.lines.length > 1 ? index + 1 : ''}</strong>
                {draft.lines.length > 1 && <button type="button" className="adm-link adm-link-danger" onClick={() => setSaleDraft((current) => current && { ...current, lines: current.lines.filter((_, i) => i !== index) })}><X size={15} aria-hidden="true" />Quitar</button>}
              </div>
              <Campo label="¿Qué vendiste?">
                <select className="select" required value={line.productId} onChange={(event) => {
                  const next = data.products.find((item) => String(item.id) === event.target.value)
                  const option = next ? firstSellableOption(next) : ''
                  updateSaleLine(index, { productId: event.target.value, option, price: next ? String(optionPrice(next, option) / 100) : line.price })
                }}>
                  <option value="" disabled>Selecciona un producto</option>
                  {[...data.products].sort((a, b) => a.name.localeCompare(b.name)).map((item) => <option key={item.id} value={item.id} disabled={item.stock <= 0}>{item.name} (hay {item.stock})</option>)}
                </select>
              </Campo>
              {options.length > 0 && product && (
                <Campo label="Opción">
                  <select className="select" value={line.option} onChange={(event) => updateSaleLine(index, { option: event.target.value, price: String(optionPrice(product, event.target.value) / 100) })}>
                    {options.map((option) => {
                      const units = optionStock(product, option)
                      return <option key={option} value={option} disabled={tracking && units <= 0}>{option}{tracking ? ` (hay ${units})` : ''}{hasOwnPrice(product, option) ? ` · ${money(optionPrice(product, option))}` : ''}</option>
                    })}
                  </select>
                </Campo>
              )}
              <div className="adm-grid-2">
                <Campo label="Cantidad"><input className="input num" required type="number" inputMode="numeric" min={1} max={available || undefined} value={line.quantity} onChange={(event) => updateSaleLine(index, { quantity: event.target.value })} /></Campo>
                <Campo label="Precio por unidad (RD$)"><input className="input num" required type="number" inputMode="decimal" min={0} step="0.01" value={line.price} onChange={(event) => updateSaleLine(index, { price: event.target.value })} /></Campo>
              </div>
              {product && lineTotal > 0 && <p className="adm-line-total num">{line.quantity} × {money(cents(line.price))} = <b>{money(lineTotal)}</b>{listPrice > 0 && cents(line.price) < listPrice && <span> · precio de tienda {money(listPrice)}</span>}</p>}
            </div>
          )
        })}
        <button type="button" className="btn btn-secondary" onClick={() => setSaleDraft((current) => current && { ...current, lines: [...current.lines, emptySaleLine()] })}><Plus size={17} aria-hidden="true" />Agregar otro producto</button>

        <fieldset className="adm-fieldset">
          <legend>Cliente y pago</legend>
          <div className="adm-grid-2">
            <Campo label="Cliente" optional><input className="input" value={draft.customerName} onChange={(event) => set({ customerName: event.target.value })} placeholder="Ej. Juan Pérez" autoComplete="off" /></Campo>
            <Campo label="Teléfono" optional><input className="input" type="tel" inputMode="tel" value={draft.phone} onChange={(event) => set({ phone: event.target.value })} autoComplete="off" /></Campo>
          </div>
          <div className="adm-grid-2">
            <Campo label="¿Ya te pagaron?">
              <select className="select" value={draft.paymentStatus} onChange={(event) => set({ paymentStatus: event.target.value })}>
                <option value="Pagado">Sí, pagado</option>
                <option value="Pendiente">No, queda pendiente</option>
              </select>
            </Campo>
            <Campo label="Nota" optional><input className="input" value={draft.notes} onChange={(event) => set({ notes: event.target.value })} placeholder="Ej. venta al por mayor" autoComplete="off" /></Campo>
          </div>
        </fieldset>
        <dl className="adm-sum"><div className="is-total"><dt>Total de la venta</dt><dd className="num">{money(draft.lines.reduce((sum, line) => sum + Math.round(Number(line.quantity || 0)) * cents(line.price), 0))}</dd></div></dl>
      </>}
    </Formulario>
  )
}

const TIPOS_DE_GASTO: Array<{ type: ExpenseType; label: string; hint: string }> = [
  { type: 'negocio', label: 'Gasto del negocio', hint: 'Sale del dinero del negocio' },
  { type: 'personal', label: 'Gasto o retiro personal', hint: 'Sale de lo tuyo' },
  { type: 'socio', label: 'Pago a un socio', hint: 'Sale del dinero de ese socio' },
]

export function FormGasto({ ctx }: { ctx: Ctx }) {
  const { data, setEditingExpense, handleSaveExpense, expenseSplit, disponibleRetirar, sociosConParte, loTuyo, parteSociosQueda, partnersWithShare, deCualSocio, capitalDisponible, partnerStats, busy, error } = ctx
  const draft = useLast(ctx.editingExpense)
  // Un gasto del negocio o un pago a un socio tampoco puede pasar de lo que hay.
  const socio = draft?.type === 'socio' ? partnerStats.find((stat) => String(stat.partner.id) === draft.partnerId) : undefined
  const hay = draft?.type === 'negocio' ? capitalDisponible : socio?.caja
  const noAlcanza = hay !== undefined && cents(draft?.amount ?? '') > hay
  const set = (patch: Partial<ExpenseDraft>) => setEditingExpense((current) => current && { ...current, ...patch })
  return (
    <Formulario
      open={Boolean(ctx.editingExpense)}
      title={draft?.type === 'socio' ? 'Registrar pago a un socio' : 'Registrar gasto'}
      onClose={() => setEditingExpense(null)}
      onSubmit={(event) => handleSaveExpense(event, expenseSplit)}
      busy={busy}
      submitLabel={draft?.type === 'socio' ? 'Registrar pago' : 'Registrar gasto'}
      submitDisabled={noAlcanza || Boolean(expenseSplit && (expenseSplit.short > 0 || expenseSplit.blocked))}
      error={ctx.editingExpense ? error : ''}
    >
      {draft && <>
        <div className="field">
          <span className="field-label" id="adm-gasto-tipo">Tipo</span>
          <div className="adm-choices" role="radiogroup" aria-labelledby="adm-gasto-tipo">
            {TIPOS_DE_GASTO.filter((kind) => kind.type !== 'socio' || data.partners.length > 0).map((kind) => (
              <label key={kind.type} className={`adm-choice ${draft.type === kind.type ? 'is-active' : ''}`}>
                <input type="radio" name="expense-type" value={kind.type} checked={draft.type === kind.type} onChange={() => set({ type: kind.type })} />
                <span><b>{kind.label}</b><small>{kind.hint}</small></span>
              </label>
            ))}
          </div>
        </div>
        {draft.type === 'socio' && (
          <Campo label="Socio">
            <select className="select" required value={draft.partnerId} onChange={(event) => set({ partnerId: event.target.value })}>
              <option value="" disabled>Elige el socio</option>
              {data.partners.map((partner) => <option key={partner.id} value={partner.id}>{partner.name}</option>)}
            </select>
          </Campo>
        )}
        <Campo label="Descripción"><input className="input" required value={draft.description} onChange={(event) => set({ description: event.target.value })} placeholder="Ej. transporte, comida, retiro…" autoComplete="off" /></Campo>
        <Campo label="Monto (RD$)"><input className="input num" required type="number" inputMode="decimal" min={0} step="0.01" value={draft.amount} onChange={(event) => set({ amount: event.target.value })} /></Campo>
        {draft.type === 'negocio' && <p className="field-hint">En el dinero del negocio hay {money(capitalDisponible)}.</p>}
        {socio && <p className="field-hint">De su ganancia se le deben {money(socio.leQueda)}. Todo su dinero ahora: {money(socio.caja)}.</p>}
        {noAlcanza && <Aviso tone="danger" role="alert">No alcanza. {draft.type === 'negocio' ? 'Si el negocio sí tiene ese dinero, revisa el capital inicial en Finanzas, en Configuración.' : 'El resto de su dinero está en mercancía sin vender.'}</Aviso>}
        {draft.type === 'personal' && <p className="field-hint">En «Puedes retirar» tienes {money(disponibleRetirar)}{sociosConParte.length > 0 ? ` (lo tuyo ${money(loTuyo)} + parte de socios ${money(parteSociosQueda)})` : ''}. Primero sale de lo tuyo.</p>}
        {expenseSplit && expenseSplit.short === 0 && expenseSplit.fromPartner > 0 && <>
          {partnersWithShare.length > 1 && (
            <Campo label="¿De la parte de cuál socio?">
              <select className="select" value={String(expenseSplit.partnerId)} onChange={(event) => set({ partnerId: event.target.value })}>
                {partnersWithShare.map((stat) => <option key={stat.partner.id} value={stat.partner.id}>{stat.partner.name} (quedan {money(stat.restante)})</option>)}
              </select>
            </Campo>
          )}
          {expenseSplit.blocked
            ? <Aviso tone="danger" role="alert">{expenseSplit.blocked}</Aviso>
            : <Aviso tone="info">De lo tuyo salen {money(expenseSplit.own)} y de la parte de socios{deCualSocio(expenseSplit.partnerName)} <b className="num">{money(expenseSplit.fromPartner)}</b>. En la parte de socios quedan {money(expenseSplit.partnerLeft)}.</Aviso>}
        </>}
        {expenseSplit && expenseSplit.short > 0 && <Aviso tone="danger" role="alert">No te alcanza. En «Puedes retirar» hay {money(Math.max(0, expenseSplit.total))}: te faltan {money(expenseSplit.short)}. Pon una cantidad que sí tengas.</Aviso>}
      </>}
    </Formulario>
  )
}

export function FormSocio({ ctx }: { ctx: Ctx }) {
  const { setEditingPartner, handleSavePartner, busy, error } = ctx
  const draft = useLast(ctx.editingPartner)
  const set = (patch: Partial<PartnerDraft>) => setEditingPartner((current) => current && { ...current, ...patch })
  return (
    <Formulario open={Boolean(ctx.editingPartner)} title={draft?.id ? 'Editar socio' : 'Agregar socio'} onClose={() => setEditingPartner(null)} onSubmit={handleSavePartner} busy={busy} submitLabel="Guardar socio" error={ctx.editingPartner ? error : ''}>
      {draft && <>
        <p className="adm-form-intro">Lo que se compre con su dinero queda marcado. Cuando se vende, lo que costó vuelve a su dinero y la ganancia se divide: su % para esa persona y el resto para ti.</p>
        <Campo label="Nombre"><input className="input" required value={draft.name} onChange={(event) => set({ name: event.target.value })} placeholder="Ej. María" autoComplete="off" /></Campo>
        <div className="adm-grid-2">
          <Campo label="Lo que invirtió (RD$)"><input className="input num" required type="number" inputMode="decimal" min={0} step="0.01" value={draft.capital} onChange={(event) => set({ capital: event.target.value })} placeholder="Ej. 5000" /></Campo>
          <Campo label="% de la ganancia para el socio" hint="50 = la ganancia se divide entre los dos por igual."><input className="input num" required type="number" inputMode="numeric" min={0} max={100} value={draft.percent} onChange={(event) => set({ percent: event.target.value })} /></Campo>
        </div>
        <Campo label="Nota" optional><input className="input" value={draft.notes} onChange={(event) => set({ notes: event.target.value })} placeholder="Ej. teléfono, acuerdo…" autoComplete="off" /></Campo>
      </>}
    </Formulario>
  )
}
