// Piezas pequeñas que se repiten en todas las pantallas del panel.
import { useEffect, useRef, useState } from 'react'
import type { ComponentType, FormEvent, KeyboardEvent, ReactNode } from 'react'
import { AlertTriangle, Check, ChevronDown, Info, Phone, Search, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { Layer, LayerHead, WhatsAppIcon, useConfirm } from '@/components/ui'
import { STATUS_LABEL, money, shortDate, telLink, whatsappLink } from './modelo'
import type { LotStatus, Purchase } from './modelo'

type Icono = ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>

/** true cuando la pantalla cumple la consulta (ej. escritorio). El panel solo
 * se dibuja en el navegador, así que se puede leer de una vez. */
export function useMedia(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}

/** Recuerda el último valor que no fue nulo: así un formulario conserva lo
 * que mostraba mientras termina la animación de cierre. */
export function useLast<T>(value: T | null | undefined): T | null {
  const last = useRef<T | null>(null)
  if (value !== null && value !== undefined) last.current = value
  return last.current
}

export function Encabezado({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <header className="adm-head">
      <div className="adm-head-text">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="adm-head-actions">{children}</div>}
    </header>
  )
}

/** Campo con su etiqueta visible y, si hace falta, una ayuda corta. */
export function Campo({ label, optional, hint, className = '', children }: { label: ReactNode; optional?: boolean; hint?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <label className={`field ${className}`}>
      <span className="field-label">{label}{optional && <span className="field-optional"> (opcional)</span>}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function Buscador({ value, onChange, placeholder, label }: { value: string; onChange: (next: string) => void; placeholder: string; label: string }) {
  return (
    <div className="search adm-search">
      <Search size={18} aria-hidden="true" />
      <input className="input" type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={label} autoComplete="off" enterKeyHint="search" spellCheck={false} />
      {value && <button type="button" className="search-clear" aria-label="Borrar la búsqueda" onClick={() => onChange('')}><X size={18} aria-hidden="true" /></button>}
    </div>
  )
}

type Tono = 'info' | 'warning' | 'danger' | 'success' | 'neutral'
export function Aviso({ tone = 'info', children, onClose, role }: { tone?: Tono; children: ReactNode; onClose?: () => void; role?: 'alert' | 'status' }) {
  const Icon = tone === 'success' ? Check : tone === 'info' || tone === 'neutral' ? Info : AlertTriangle
  return (
    <div className={`notice ${tone === 'info' ? '' : `notice-${tone}`} adm-notice`} role={role}>
      <Icon size={18} aria-hidden="true" />
      <div className="adm-notice-text">{children}</div>
      {onClose && <button type="button" className="adm-notice-close" aria-label="Cerrar el aviso" onClick={onClose}><X size={16} aria-hidden="true" /></button>}
    </div>
  )
}

export function Vacio({ icon: Icon, title, children }: { icon: Icono; title: string; children?: ReactNode }) {
  return (
    <div className="empty adm-empty">
      <Icon aria-hidden="true" />
      <h3>{title}</h3>
      {children}
    </div>
  )
}

/** Sección que se abre y se cierra. */
export function Plegable({ title, children, defaultOpen = false }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="adm-details" open={defaultOpen}>
      <summary><span>{title}</span><ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="adm-details-body">{children}</div>
    </details>
  )
}

/** Un número con su nombre (y una nota corta debajo). */
export function Dato({ label, value, note, size = 'md', tone }: { label: ReactNode; value: ReactNode; note?: ReactNode; size?: 'sm' | 'md' | 'lg'; tone?: 'danger' }) {
  return (
    <div className={`adm-stat adm-stat-${size} ${tone ? `is-${tone}` : ''}`}>
      <span className="adm-stat-label">{label}</span>
      <strong className="adm-stat-value num">{value}</strong>
      {note && <small className="adm-stat-note">{note}</small>}
    </div>
  )
}

export type Renglon = { label: ReactNode; value: number; resta?: boolean }
/** Una cuenta escrita como en papel: lo que suma, lo que resta y el resultado.
 * Solo muestra cifras que ya calculó cuentas.ts; aquí no se calcula nada. */
export function Desglose({ renglones, total, value }: { renglones: Renglon[]; total: ReactNode; value: number }) {
  return (
    <dl className="adm-ledger">
      {renglones.map((renglon, index) => (
        <div key={index} className={renglon.resta ? 'is-minus' : ''}>
          <dt><span className="adm-ledger-sign" aria-hidden="true">{renglon.resta ? '−' : '+'}</span>{renglon.resta && <span className="sr-only">Se resta: </span>}{renglon.label}</dt>
          <dd className="num">{money(renglon.value)}</dd>
        </div>
      ))}
      <div className="is-total"><dt><span className="adm-ledger-sign" aria-hidden="true">=</span>{total}</dt><dd className="num">{money(value)}</dd></div>
    </dl>
  )
}

/** Una caja de dinero: su nombre, cuánto hay, para qué sirve y, al abrirla, de dónde sale. */
export function Caja({ icon: Icon, label, value, children, tone, desglose, aviso }: { icon: Icono; label: string; value: number; children: ReactNode; tone?: 'azul' | 'ambar'; desglose?: ReactNode; aviso?: ReactNode }) {
  return (
    <article className={`adm-box ${tone ? `is-${tone}` : ''}`}>
      <h3><span className="adm-box-icon" aria-hidden="true"><Icon size={18} /></span>{label}</h3>
      <strong className={`adm-box-value num ${value < 0 ? 'is-negative' : ''}`}>{money(value)}</strong>
      <p>{children}</p>
      {aviso && <p className="adm-box-warn">{aviso}</p>}
      {desglose && <details className="adm-box-more"><summary>De dónde sale<ChevronDown size={16} aria-hidden="true" /></summary>{desglose}</details>}
    </article>
  )
}

/** Botón de una barra de acciones: icono arriba y su nombre debajo. */
export function Accion({ icon: Icon, label, onClick, disabled, danger }: { icon: Icono; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" className={`adm-action ${danger ? 'is-danger' : ''}`} onClick={onClick} disabled={disabled}>
      <Icon size={18} aria-hidden="true" />
      <span>{label}</span>
    </button>
  )
}

/** Teléfono que se puede tocar para llamar y, al lado, abrir WhatsApp. */
export function Contacto({ phone, name }: { phone: string; name?: string }) {
  if (!phone) return null
  const whatsapp = whatsappLink(phone)
  return (
    <span className="adm-contact">
      <a className="adm-contact-tel num" href={telLink(phone)} aria-label={`Llamar al ${phone}`}><Phone size={15} aria-hidden="true" />{phone}</a>
      {whatsapp && <a className="adm-contact-wa" href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`Escribir por WhatsApp a ${name || phone}`}><WhatsAppIcon size={16} />WhatsApp</a>}
    </span>
  )
}

export function VerMas({ shown, total, onMore, noun }: { shown: number; total: number; onMore: () => void; noun: string }) {
  if (total <= shown) return null
  return (
    <div className="adm-more">
      <span className="num">Mostrando {shown} de {total} {noun}</span>
      <button type="button" className="btn btn-secondary" onClick={onMore}>Ver más</button>
    </div>
  )
}

type FormularioProps = {
  open: boolean
  title: string
  subtitle?: ReactNode
  onClose: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  busy: boolean
  submitLabel: string
  busyLabel?: string
  submitDisabled?: boolean
  error?: string
  wide?: boolean
  children: ReactNode
}

/** Formulario en un panel lateral (pantalla completa en el teléfono): título
 * arriba, campos en el medio y los botones Guardar y Cancelar siempre a la
 * vista abajo. No se cierra al tocar fuera, para no perder lo escrito; y si
 * ya se cambió algo, la X, Escape y el botón «atrás» preguntan antes. */
export function Formulario({ open, title, subtitle, onClose, onSubmit, busy, submitLabel, busyLabel = 'Guardando…', submitDisabled, error, wide, children }: FormularioProps) {
  const confirm = useConfirm()
  const tocado = useRef(false)
  const preguntando = useRef(false)
  useEffect(() => { if (open) tocado.current = false }, [open])
  const salir = async () => {
    if (busy || preguntando.current) return
    if (tocado.current) {
      preguntando.current = true
      const ok = await confirm({ title: '¿Salir sin guardar?', message: 'Lo que cambiaste en este formulario se pierde.', confirmLabel: 'Salir sin guardar', cancelLabel: 'Seguir aquí', danger: true })
      preguntando.current = false
      if (!ok) return
    }
    onClose()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape' && !(event.target instanceof HTMLSelectElement)) { event.stopPropagation(); void salir() }
  }
  return (
    <Layer open={open} onClose={onClose} side="right" label={title} dismissible={false} onBack={() => void salir()} className={`adm-layer adm-drawer ${wide ? 'adm-drawer-wide' : ''}`}>
      <LayerHead title={title} subtitle={subtitle} onClose={busy ? undefined : () => void salir()} />
      <form className="adm-form" onSubmit={onSubmit} onKeyDown={onKeyDown} onChange={() => { tocado.current = true }}>
        <div className="layer-body adm-form-body">{children}</div>
        <footer className="layer-foot adm-form-foot">
          {error && <Aviso tone="danger" role="alert">{error}</Aviso>}
          <div className="adm-form-buttons">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={busy || submitDisabled}>{busy ? busyLabel : submitLabel}</button>
          </div>
        </footer>
      </form>
    </Layer>
  )
}

/** Un lote de compra: cuántas se compraron, a cuánto, cuántas quedan y si es
 * el lote del que sale la próxima venta. */
export function LotRow({ lot, status, showProduct, general, partnerName, busy, onDelete, onSplit }: { lot: Purchase; status: LotStatus; showProduct?: boolean; general?: boolean; partnerName?: string; busy: boolean; onDelete: () => void; onSplit?: () => void }) {
  const sold = lot.quantity - lot.remainingQuantity
  const percent = lot.quantity > 0 ? Math.round((sold / lot.quantity) * 100) : 0
  return (
    <div className={`adm-lot adm-lot-${status}`}>
      <div className="adm-lot-top">
        <div className="adm-lot-title">
          {showProduct && <strong>{lot.productName}</strong>}
          <span className="adm-tags">
            {lot.option ? <span className="badge">{lot.option}</span> : general ? <span className="badge badge-warning">Sin opción</span> : null}
            {lot.fund === 'reinversion' && <span className="badge badge-info" title="Se pagó con el dinero para reinvertir">Reinversión</span>}
            {lot.fund === 'socio' && <span className="badge badge-violet" title="Se pagó con el dinero de un socio">Socio: {partnerName || 'sin nombre'}</span>}
          </span>
        </div>
        <span className={`badge ${status === 'ahora' ? 'badge-success' : status === 'espera' ? 'badge-warning' : ''}`}>{STATUS_LABEL[status]}</span>
      </div>
      <p className="adm-lot-numbers num"><b>{lot.quantity} × {money(lot.unitCost)}</b> = {money(lot.totalCost)}<span>{shortDate(lot.createdAt)}</span></p>
      <div className="adm-lot-bar" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
      <p className="adm-lot-foot">
        {sold <= 0 ? `Nada vendido todavía, quedan ${lot.remainingQuantity}` : lot.remainingQuantity > 0 ? `Vendidas ${sold}, quedan ${lot.remainingQuantity}` : `Se vendieron las ${lot.quantity}`}
        {lot.notes ? `. ${lot.notes}` : ''}
      </p>
      {(onSplit || lot.remainingQuantity > 0) && (
        <div className="adm-inline-actions">
          {onSplit && <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={onSplit}><SlidersHorizontal size={15} aria-hidden="true" />Repartir entre opciones</button>}
          {lot.remainingQuantity > 0 && <button type="button" className="adm-link adm-link-danger adm-lot-delete" disabled={busy} onClick={onDelete}><Trash2 size={15} aria-hidden="true" />Borrar compra</button>}
        </div>
      )}
    </div>
  )
}
