import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Info, LoaderCircle, ShoppingCart, Trash2 } from 'lucide-react'
import type { CartLine } from '@/lib/store'
import { LayerHead, Stepper, WhatsAppIcon, money } from '../ui'
import { Foto } from './Foto'
import type { SavedCustomer } from './shared'

export const lineKey = (line: CartLine) => `${line.productId}::${line.name}`

/** Carrito: se abre de lado. Cada opción de un producto es su propia línea. */
export function CartPanel({ title, cart, cartCount, subtotal, maxForLine, categoryOf, onChange, onRemove, onCheckout, onClose }: {
  title: string; cart: CartLine[]; cartCount: number; subtotal: number; categoryOf: (productId: number) => string
  maxForLine: (line: CartLine, lines: CartLine[]) => number
  onChange: (key: string, delta: number) => void; onRemove: (key: string) => void; onCheckout: () => void; onClose: () => void
}) {
  return (
    <>
      <LayerHead title={title} subtitle={cartCount === 0 ? 'Todavía no has agregado nada' : `${cartCount} ${cartCount === 1 ? 'artículo' : 'artículos'}`} onClose={onClose} />
      <div className="layer-body cart-body">
        {cart.length === 0 && (
          <div className="empty">
            <ShoppingCart aria-hidden="true" />
            <h3>Tu carrito está vacío</h3>
            <p>Agrega los productos que te gusten y aquí verás el total antes de pedir.</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>Ver productos</button>
          </div>
        )}
        <ul className="cart-lines">
          {cart.map((line) => {
            const key = lineKey(line)
            return (
              <li className="cart-line" key={key}>
                <Foto src={line.image} category={categoryOf(line.productId)} size={72} />
                <div className="cart-line-info">
                  <h3>{line.name}</h3>
                  <p className="num">{money(line.price)} cada uno</p>
                  <div className="cart-line-controls">
                    <Stepper small value={line.quantity} max={maxForLine(line, cart)} onChange={(next) => onChange(key, next - line.quantity)} label={`Cantidad de ${line.name}`} />
                    <button type="button" className="icon-btn cart-remove" aria-label={`Quitar ${line.name} del carrito`} onClick={() => onRemove(key)}><Trash2 size={17} aria-hidden="true" /></button>
                  </div>
                </div>
                <strong className="cart-line-total num" key={line.quantity}>{money(line.price * line.quantity)}</strong>
              </li>
            )
          })}
        </ul>
      </div>
      {cart.length > 0 && (
        <footer className="layer-foot cart-foot">
          <div className="cart-total"><span>Total de los productos</span><strong className="num">{money(subtotal)}</strong></div>
          <p className="cart-note">No se paga en la página. La entrega se coordina después de confirmar el pedido.</p>
          <button type="button" className="btn btn-lg btn-primary btn-block" onClick={onCheckout}>Hacer el pedido</button>
          <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>Seguir comprando</button>
        </footer>
      )}
    </>
  )
}

/** Datos del cliente y resumen del pedido. */
/** Lo que el cliente ya escribió, por si vuelve al carrito a cambiar algo. */
let borrador: SavedCustomer | null = null

type Errores = { name?: string; phone?: string; email?: string; address?: string }
function revisar(form: HTMLFormElement): Errores {
  const data = new FormData(form)
  const texto = (key: string) => String(data.get(key) || '').trim()
  const digitos = texto('phone').replace(/\D/g, '')
  return {
    ...(texto('name') ? {} : { name: 'Escribe tu nombre para saber quién hace el pedido.' }),
    ...(digitos.length >= 10 ? {} : { phone: digitos ? 'Faltan números: son 10 dígitos, por ejemplo 809 555 1234.' : 'Escribe tu teléfono para confirmar el pedido.' }),
    ...((form.elements.namedItem('email') as HTMLInputElement | null)?.validity.valid === false ? { email: 'Revisa el correo: debe tener un @, como nombre@correo.com. También lo puedes dejar vacío.' } : {}),
    ...(texto('address') ? {} : { address: 'Escribe la dirección donde quieres recibirlo.' }),
  }
}

export function CheckoutForm({ title, cart, subtotal, savedCustomer, submitting, error, phoneError, categoryOf, onEdit, onSubmit, onClose }: {
  title: string; cart: CartLine[]; subtotal: number; savedCustomer: SavedCustomer | null
  submitting: boolean; error: string; phoneError: string; categoryOf: (productId: number) => string; onEdit: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; onClose: () => void
}) {
  // Los errores salen en español debajo de cada campo (los del navegador
  // dependen del idioma del teléfono y tapan el campo siguiente).
  const [errores, setErrores] = useState<Errores>({})
  const datos = borrador ?? savedCustomer
  const alEnviar = (event: FormEvent<HTMLFormElement>) => {
    const found = revisar(event.currentTarget)
    setErrores(found)
    const primero = (['name', 'phone', 'email', 'address'] as const).find((key) => found[key])
    if (!primero) { onSubmit(event); return }
    event.preventDefault()
    event.currentTarget.querySelector<HTMLElement>(`#co-${primero}`)?.focus()
  }
  const alEscribir = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget)
    const texto = (key: string) => String(data.get(key) || '')
    borrador = { name: texto('name'), phone: texto('phone'), email: texto('email'), address: texto('address') }
    const key = (event.target as HTMLInputElement).name as keyof Errores
    if (errores[key]) setErrores((current) => ({ ...current, [key]: undefined }))
  }
  const campo = (key: keyof Errores, hint?: string) => ({ 'aria-invalid': errores[key] ? true : undefined, 'aria-describedby': errores[key] ? `co-${key}-error` : hint })
  const mensaje = (key: keyof Errores) => errores[key] && <p className="field-error" id={`co-${key}-error`} role="alert">{errores[key]}</p>
  const errorTelefono = errores.phone ?? phoneError
  return (
    <>
      <LayerHead title={title} subtitle="Último paso: tus datos para coordinar la entrega" onClose={submitting ? undefined : onClose} />
      <div className="layer-body checkout">
        <form id="checkout-form" className="checkout-form" noValidate onSubmit={alEnviar} onChange={alEscribir}>
          <div className="field">
            <label htmlFor="co-name">Nombre completo</label>
            <input className="input" id="co-name" required name="name" autoComplete="name" maxLength={80} defaultValue={datos?.name ?? ''} {...campo('name')} />
            {mensaje('name')}
          </div>
          <div className="field">
            <label htmlFor="co-phone">Teléfono o WhatsApp</label>
            <input className="input" id="co-phone" required name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="809 555 1234" defaultValue={datos?.phone ?? ''} aria-invalid={errorTelefono ? true : undefined} aria-describedby={errorTelefono ? 'co-phone-error' : 'co-phone-hint'} />
            {errorTelefono
              ? <p className="field-error" id="co-phone-error" role="alert">{errorTelefono}</p>
              : <p className="field-hint" id="co-phone-hint">Te escribimos a este número para confirmar el pedido.</p>}
          </div>
          {/* Campo trampa invisible: las personas no lo ven ni lo llenan; los
              robots que llenan todos los campos sí, y ese pedido se ignora. */}
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hp-field" />
          <div className="field">
            <label htmlFor="co-email">Correo electrónico <span className="field-optional">(opcional)</span></label>
            <input className="input" id="co-email" name="email" type="email" inputMode="email" autoComplete="email" spellCheck={false} defaultValue={datos?.email ?? ''} {...campo('email')} />
            {mensaje('email')}
          </div>
          <div className="field">
            <label htmlFor="co-address">Dirección de entrega</label>
            <textarea className="textarea" id="co-address" required name="address" autoComplete="street-address" maxLength={300} rows={3} placeholder="Sector, calle, número y una referencia" defaultValue={datos?.address ?? ''} {...campo('address')} />
            {mensaje('address')}
          </div>
        </form>

        <aside className="checkout-summary" aria-label="Resumen del pedido">
          <div className="checkout-summary-head"><h3>Tu pedido</h3><button type="button" className="checkout-edit" disabled={submitting} onClick={onEdit}>Editar</button></div>
          <ul>
            {cart.map((line) => (
              <li key={lineKey(line)}>
                <Foto src={line.image} category={categoryOf(line.productId)} size={44} />
                <span>{line.quantity} × {line.name}</span>
                <b className="num">{money(line.quantity * line.price)}</b>
              </li>
            ))}
          </ul>
          <div className="checkout-total"><span>Total</span><strong className="num">{money(subtotal)}</strong></div>
          <p className="notice notice-neutral"><Info size={17} aria-hidden="true" /><span>No pagas ahora. Al enviar el pedido te contactamos para coordinar el pago y la entrega.</span></p>
        </aside>
      </div>
      <footer className="layer-foot">
        {error && <p className="notice notice-danger" role="alert">{error}</p>}
        <button type="submit" form="checkout-form" disabled={submitting} className="btn btn-lg btn-primary btn-block">
          {submitting ? <><LoaderCircle size={19} className="spin" aria-hidden="true" />Enviando…</> : <>Enviar pedido<span className="num co-send-total">{money(subtotal)}</span></>}
        </button>
      </footer>
    </>
  )
}

/** Pedido enviado: número de pedido y el paso siguiente (avisar por WhatsApp). */
export function OrderConfirmation({ orderNumber, total, sharingImage, onWhatsApp, onShareImage, onOrders, onClose }: {
  orderNumber: string; total: number; sharingImage: boolean
  onWhatsApp: () => void; onShareImage: () => void; onOrders: () => void; onClose: () => void
}) {
  useEffect(() => { borrador = null }, [])
  return (
    <>
      <LayerHead title="Pedido recibido" onClose={onClose} />
      <div className="layer-body od">
        <span className="od-icon" aria-hidden="true"><Check size={30} strokeWidth={3} /></span>
        <h3>Gracias por comprar en JB Tech Store</h3>
        <p className="od-label">Tu número de pedido</p>
        <p className="od-number num">{orderNumber}</p>
        <p className="od-text">Total: <strong className="num">{money(total)}</strong>. Te contactaremos para coordinar el pago y la entrega. Si quieres adelantar, envíanos tu pedido ahora por WhatsApp.</p>
        <div className="od-actions">
          <button type="button" className="btn btn-lg btn-whatsapp btn-block" onClick={onWhatsApp}><WhatsAppIcon size={20} />Enviar pedido por WhatsApp</button>
          <button type="button" className="btn btn-secondary btn-block" disabled={sharingImage} onClick={onShareImage}>{sharingImage ? 'Preparando la imagen…' : 'Compartir la imagen del pedido'}</button>
          <button type="button" className="btn btn-secondary btn-block" onClick={onOrders}>Ver cómo va mi pedido</button>
          <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>Volver a la tienda</button>
        </div>
        <p className="od-note">¿Te equivocaste en algo? En «Mis pedidos» lo puedes corregir mientras no lo hayamos confirmado.</p>
      </div>
    </>
  )
}

/** Recibo visual del pedido, pensado solo para capturarse como imagen
 * (por eso vive fuera de pantalla, no para verse en la página). Estilos
 * en colores fijos, no en variables CSS, para que la captura salga
 * igual sin depender de que html2canvas resuelva custom properties. */
export function OrderReceipt({ orderNumber, items, total, whatsapp }: { orderNumber: string; items: CartLine[]; total: number; whatsapp: string }) {
  const today = new Date().toLocaleDateString('es-DO', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div className="receipt">
      <div className="receipt-head">
        <img src="/logo.png" alt="" />
        <span>JB TECH STORE</span>
      </div>
      <p className="receipt-thanks">¡Gracias por tu pedido!</p>
      <p className="receipt-ref">Pedido {orderNumber} · {today}</p>
      <div className="receipt-items">
        {items.map((item) => <div key={`${item.productId}::${item.name}`}><span>{item.quantity}x {item.name}</span><b>{money(item.price * item.quantity)}</b></div>)}
      </div>
      <div className="receipt-divider" />
      <div className="receipt-total"><span>Total</span><b>{money(total)}</b></div>
      <p className="receipt-footer">Te contactamos enseguida para coordinar el pago y la entrega.<br />WhatsApp: +{whatsapp}</p>
    </div>
  )
}
