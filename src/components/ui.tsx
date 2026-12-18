// Piezas de interfaz que comparten la tienda y el panel: capas (cajones,
// hojas y diálogos), confirmaciones, avisos flotantes y el contador de
// cantidad. Sus estilos están en src/styles/base.css.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Check, CircleHelp, Minus, Plus, X } from 'lucide-react'
import { lightPhoto } from '@/lib/ancho'
import { ajustarHistorial, openLayers } from './atras'

// ─── Capas ─────────────────────────────────────────────────────────────
// Varias capas pueden estar abiertas a la vez (la ficha de un producto y,
// encima, el carrito). Solo la de arriba responde a Escape y al tabulador.
let layerSeq = 0
let scrollLocks = 0

function lockScroll() {
  scrollLocks += 1
  document.documentElement.classList.add('scroll-locked')
}
function unlockScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1)
  if (scrollLocks === 0) document.documentElement.classList.remove('scroll-locked')
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

function keepFocusInside(event: KeyboardEvent, panel: HTMLElement | null) {
  if (!panel) return
  const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.offsetParent !== null)
  if (!items.length) { event.preventDefault(); panel.focus(); return }
  const first = items[0]
  const last = items[items.length - 1]
  const active = document.activeElement as HTMLElement | null
  if (!active || !panel.contains(active)) { event.preventDefault(); first.focus(); return }
  if (event.shiftKey && (active === first || active === panel)) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && active === last) { event.preventDefault(); first.focus() }
}

type LayerProps = {
  open: boolean
  onClose: () => void
  /** right/left = cajón lateral. sheet = hoja inferior en el teléfono y diálogo centrado en pantallas grandes. */
  side?: 'right' | 'left' | 'sheet'
  /** Nombre que leen los lectores de pantalla. */
  label: string
  /** Ancho del diálogo en pantallas grandes (solo side="sheet"). */
  width?: number
  /** En el teléfono ocupa toda la pantalla (fichas y formularios largos). */
  full?: boolean
  /** false = no se cierra con Escape ni tocando fuera (mientras se guarda algo). */
  dismissible?: boolean
  /** Qué hace el botón «atrás». Si no se indica, cierra la capa cuando `dismissible` lo permite. */
  onBack?: () => void
  className?: string
  children: ReactNode
}

export function Layer({ open, onClose, side = 'sheet', label, width, full = false, dismissible = true, onBack, className = '', children }: LayerProps) {
  const [mounted, setMounted] = useState(false)
  const [visible, setVisible] = useState(false)
  const [order, setOrder] = useState(0)
  const layerRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const dismissibleRef = useRef(dismissible)
  dismissibleRef.current = dismissible
  const backRef = useRef(onBack)
  backRef.current = onBack

  useEffect(() => {
    if (open) {
      setMounted(true)
      const timer = setTimeout(() => setVisible(true), 20)
      return () => clearTimeout(timer)
    }
    setVisible(false)
    const timer = setTimeout(() => setMounted(false), 220)
    return () => clearTimeout(timer)
  }, [open])

  useEffect(() => {
    if (!open) return
    const id = ++layerSeq
    openLayers.push({ id, atras: () => { if (backRef.current) backRef.current(); else if (dismissibleRef.current) closeRef.current() } })
    setOrder(openLayers.length)
    ajustarHistorial()
    const previous = document.activeElement as HTMLElement | null
    lockScroll()
    const focusTimer = setTimeout(() => {
      const panel = panelRef.current
      if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true })
    }, 40)
    const onKey = (event: KeyboardEvent) => {
      if (openLayers[openLayers.length - 1]?.id !== id) return
      if (event.key === 'Escape' && dismissibleRef.current) { event.stopPropagation(); closeRef.current() }
      if (event.key === 'Tab') keepFocusInside(event, panelRef.current)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKey)
      const at = openLayers.findIndex((capa) => capa.id === id)
      if (at >= 0) openLayers.splice(at, 1)
      ajustarHistorial()
      unlockScroll()
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true })
    }
  }, [open])

  // Teclado del teléfono: la ventana se encoge hasta donde empieza el teclado
  // (así el botón de abajo queda a la vista) y el campo que se está llenando
  // se coloca entero en la parte libre.
  useEffect(() => {
    const vista = window.visualViewport
    if (!open || !vista) return
    const acomodar = () => {
      const tapado = vista.scale > 1.05 ? 0 : Math.max(0, Math.round(window.innerHeight - vista.height - vista.offsetTop))
      layerRef.current?.style.setProperty('--teclado', `${tapado > 80 ? tapado : 0}px`)
      const campo = document.activeElement
      if (campo instanceof HTMLElement && panelRef.current?.contains(campo) && campo.matches('input, textarea, select')) campo.scrollIntoView({ block: 'center' })
    }
    vista.addEventListener('resize', acomodar)
    return () => vista.removeEventListener('resize', acomodar)
  }, [open])

  if (!mounted || typeof document === 'undefined') return null
  return createPortal(
    <div ref={layerRef} className={`layer layer-${side} ${full ? 'layer-full' : ''} ${className}`} data-state={visible ? 'open' : 'closed'} style={{ zIndex: 200 + order * 10, ...(width ? { ['--layer-width' as string]: `${width}px` } : {}) }}>
      <div className="layer-backdrop" onClick={() => { if (dismissible) onClose() }} />
      <div ref={panelRef} className="layer-panel" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>{children}</div>
    </div>,
    document.body,
  )
}

export function LayerHead({ title, subtitle, onClose, children }: { title: ReactNode; subtitle?: ReactNode; onClose?: () => void; children?: ReactNode }) {
  return (
    <header className="layer-head">
      <div style={{ flex: 1, minWidth: 0 }}>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children}
      {onClose && <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar"><X size={22} aria-hidden="true" /></button>}
    </header>
  )
}

// ─── Confirmaciones ────────────────────────────────────────────────────
// Reemplaza a window.confirm: la pregunta sale con el diseño de la tienda,
// dice con claridad qué va a pasar y pinta de rojo las acciones delicadas.
export type ConfirmOptions = { title: string; message?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean }
type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>
const ConfirmContext = createContext<ConfirmFn>(async (options) => (typeof window !== 'undefined' ? window.confirm(options.message ? `${options.title}\n\n${options.message}` : options.title) : false))

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmOptions | null>(null)
  const [open, setOpen] = useState(false)
  const resolver = useRef<((ok: boolean) => void) | null>(null)
  const confirm = useCallback<ConfirmFn>((options) => new Promise<boolean>((resolve) => {
    resolver.current?.(false)
    resolver.current = resolve
    setRequest(options)
    setOpen(true)
  }), [])
  const finish = (ok: boolean) => {
    setOpen(false)
    resolver.current?.(ok)
    resolver.current = null
  }
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Layer open={open} onClose={() => finish(false)} label={request?.title ?? 'Confirmar'} width={440} className="layer-confirm">
        {request && <>
          <div className="confirm">
            <span className={`confirm-icon ${request.danger ? 'danger' : ''}`} aria-hidden="true">{request.danger ? <AlertTriangle size={22} /> : <CircleHelp size={22} />}</span>
            <h2>{request.title}</h2>
            {request.message && <p>{request.message}</p>}
          </div>
          <div className="confirm-actions">
            <button type="button" className={`btn ${request.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => finish(true)}>{request.confirmLabel ?? 'Confirmar'}</button>
            <button type="button" className="btn btn-secondary" onClick={() => finish(false)}>{request.cancelLabel ?? 'Cancelar'}</button>
          </div>
        </>}
      </Layer>
    </ConfirmContext.Provider>
  )
}
export const useConfirm = () => useContext(ConfirmContext)

// ─── Avisos flotantes ──────────────────────────────────────────────────
export type ToastOptions = { title: string; text?: string; image?: string; tone?: 'neutral' | 'success' | 'danger'; actionLabel?: string; onAction?: () => void; duration?: number }
type ToastState = ToastOptions & { id: number; leaving: boolean }
type ToastApi = { notify: (options: ToastOptions) => void; dismiss: () => void }
const ToastContext = createContext<ToastApi>({ notify: () => {}, dismiss: () => {} })

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null)
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([])
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  const dismiss = useCallback(() => {
    clear()
    setToast((current) => (current ? { ...current, leaving: true } : current))
    timers.current.push(setTimeout(() => setToast(null), 200))
  }, [])
  const notify = useCallback((options: ToastOptions) => {
    clear()
    setToast({ ...options, id: Date.now(), leaving: false })
    timers.current.push(setTimeout(dismiss, options.duration ?? 3200))
  }, [dismiss])
  useEffect(() => clear, [])
  const api = useMemo(() => ({ notify, dismiss }), [notify, dismiss])
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
        {toast && (
          <div className="toast" key={toast.id} data-tone={toast.tone ?? 'neutral'} data-leaving={toast.leaving}>
            {toast.image
              ? <img className="toast-media" src={lightPhoto(toast.image, 640)} alt="" width={44} height={44} />
              : <span className="toast-icon" aria-hidden="true">{toast.tone === 'danger' ? <AlertTriangle size={18} /> : <Check size={18} />}</span>}
            <div className="toast-text"><strong>{toast.title}</strong>{toast.text && <span>{toast.text}</span>}</div>
            {toast.actionLabel && <button type="button" className="toast-action" onClick={() => { toast.onAction?.(); dismiss() }}>{toast.actionLabel}</button>}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}
export const useToast = () => useContext(ToastContext)

// ─── Cantidad ──────────────────────────────────────────────────────────
/** Cantidad con botones − y + y un número que también se puede ESCRIBIR
 * (para pedidos grandes, como 256 protectores). Mientras se escribe se
 * permite dejarlo vacío; al salir del campo vuelve al último número válido.
 * Nunca pasa del máximo disponible. */
export function Stepper({ value, max, onChange, min = 1, small = false, label = 'Cantidad' }: { value: number; max: number; onChange: (next: number) => void; min?: number; small?: boolean; label?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const limit = Math.max(1, max)
  return (
    <div className={`stepper ${small ? 'stepper-sm' : ''}`}>
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Quitar una unidad"><Minus size={16} aria-hidden="true" /></button>
      <input
        type="number"
        inputMode="numeric"
        pattern="[0-9]*"
        min={1}
        max={limit}
        aria-label={label}
        value={draft ?? String(value)}
        onFocus={(event) => event.target.select()}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => {
          const next = Math.floor(Number(event.target.value))
          // Si escriben más de lo que hay, se queda en el máximo y se ve de una vez.
          setDraft(Number.isFinite(next) && next > limit ? String(limit) : event.target.value)
          if (Number.isFinite(next) && next >= 1) onChange(Math.min(next, limit))
        }}
        onBlur={() => setDraft(null)}
      />
      <button type="button" onClick={() => onChange(Math.min(limit, value + 1))} disabled={max <= 0 || value >= max} aria-label="Agregar una unidad"><Plus size={16} aria-hidden="true" /></button>
    </div>
  )
}

/** Glifo de WhatsApp, para que sus botones se reconozcan al instante. */
export const WhatsAppIcon = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.85.5 3.58 1.4 5.07L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91C21.96 6.45 17.5 2 12.04 2Zm0 18.06a8.1 8.1 0 0 1-4.14-1.13l-.3-.18-3.12.82.83-3.04-.2-.31a8.1 8.1 0 0 1-1.25-4.31c0-4.5 3.66-8.16 8.18-8.16 4.5 0 8.16 3.66 8.16 8.16 0 4.51-3.66 8.15-8.16 8.15Zm4.48-6.13c-.24-.12-1.45-.72-1.68-.8-.22-.08-.39-.12-.56.12-.16.24-.63.8-.78.96-.14.16-.29.18-.53.06-.24-.12-1.03-.38-1.96-1.21-.72-.65-1.21-1.45-1.36-1.69-.14-.24-.02-.37.11-.49.11-.11.24-.29.36-.43.12-.14.16-.24.24-.4.08-.16.04-.31-.02-.43-.06-.12-.56-1.35-.77-1.85-.2-.49-.41-.42-.56-.42h-.48c-.16 0-.42.06-.65.31-.22.24-.85.83-.85 2.03s.87 2.36 1 2.52c.12.16 1.71 2.62 4.15 3.67.58.25 1.03.4 1.39.51.58.19 1.11.16 1.53.1.47-.07 1.45-.59 1.65-1.16.2-.57.2-1.05.14-1.15-.06-.1-.22-.16-.46-.29Z" />
  </svg>
)

/** RD$1,250 con una función propia: el formato del navegador ponía «DOP» en Android. */
export const money = (value: number) => `${value < 0 ? '-' : ''}RD$${Math.round(Math.abs(value) / 100).toLocaleString('en-US')}`
