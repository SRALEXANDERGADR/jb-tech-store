// Panel administrativo «JB Admin».
//
// Este archivo es solo el marco: la pantalla de acceso, la navegación (barra
// lateral en la computadora; barra de arriba y de abajo en el teléfono) y el
// montaje de cada sección. Lo demás está en src/components/admin/:
//   usePanel.tsx  → estado y acciones (cada llamada al servidor)
//   cuentas.ts    → todas las cuentas de Finanzas, Socios e inventario
//   modelo.ts     → tipos, textos fijos y funciones pequeñas
//   Inicio, Productos, Pedidos, Finanzas, Socios, Clientes, Textos, Papelera
//   FormProducto y Formularios → los formularios que se abren a un lado
import { useEffect, useRef, useState } from 'react'
import type { ComponentType } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Ellipsis, Eye, EyeOff, Handshake, House, LoaderCircle, LogOut, Package, ReceiptText, RefreshCw, Store, Trash2, TriangleAlert, Type, Users, Wallet } from 'lucide-react'
import { ConfirmProvider, Layer, LayerHead, ToastProvider } from '@/components/ui'
import { Clientes } from './admin/Clientes'
import type { Ctx } from './admin/contexto'
import { derivar } from './admin/cuentas'
import { Finanzas } from './admin/Finanzas'
import { FormProducto } from './admin/FormProducto'
import { FormCliente, FormCompra, FormGasto, FormPedido, FormRepartir, FormSocio, FormVenta, Lotes } from './admin/Formularios'
import { Inicio } from './admin/Inicio'
import type { Tab } from './admin/modelo'
import { Papelera } from './admin/Papelera'
import { Pedidos } from './admin/Pedidos'
import { Aviso } from './admin/piezas'
import { Productos } from './admin/Productos'
import { Socios } from './admin/Socios'
import { Textos } from './admin/Textos'
import { SelectorTema } from './tema'
import { usePanel } from './admin/usePanel'
import type { PanelState } from './admin/usePanel'

type Icono = ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>
type Seccion = { id: Tab; label: string; icon: Icono; para: string }

const SECCIONES: Seccion[] = [
  { id: 'resumen', label: 'Inicio', icon: House, para: 'Lo que hay que atender hoy' },
  { id: 'pedidos', label: 'Pedidos', icon: ReceiptText, para: 'Pedidos, pagos y facturas' },
  { id: 'catalogo', label: 'Productos', icon: Package, para: 'Catálogo, fotos e inventario' },
  { id: 'finanzas', label: 'Finanzas', icon: Wallet, para: 'Tu dinero y tus ganancias' },
  { id: 'socios', label: 'Socios', icon: Handshake, para: 'Su dinero y lo que les toca' },
  { id: 'clientes', label: 'Clientes', icon: Users, para: 'Teléfonos, direcciones y compras' },
  { id: 'contenido', label: 'Textos', icon: Type, para: 'Lo que dice la tienda y tus datos' },
  { id: 'papelera', label: 'Papelera', icon: Trash2, para: 'Recuperar lo que borraste' },
]
/** En el teléfono, las cuatro primeras van en la barra de abajo y las demás en «Más». */
const EN_BARRA = 4

export function AdminPanel() {
  return (
    <div className="adm-root">
      <ToastProvider>
        <ConfirmProvider>
          <Panel />
        </ConfirmProvider>
      </ToastProvider>
    </div>
  )
}

function Panel() {
  const s = usePanel()
  if (s.authenticated === null) return <Espera texto="Abriendo el panel…" />
  if (!s.authenticated) return <Acceso s={s} />
  if (!s.data) {
    if (!s.error) return <Espera texto="Cargando los datos de la tienda…" />
    return (
      <div className="admin adm-gate on-ink">
        <div className="adm-gate-box" role="alert">
          <span className="adm-gate-icon" aria-hidden="true"><TriangleAlert size={24} /></span>
          <h1>No pudimos cargar los datos</h1>
          <p>{s.error}</p>
          <button type="button" className="btn btn-primary btn-block" disabled={s.busy} onClick={s.retryLoad}><RefreshCw size={18} aria-hidden="true" className={s.busy ? 'spin' : ''} />{s.busy ? 'Intentando…' : 'Reintentar'}</button>
          <button type="button" className="btn btn-on-ink btn-block" onClick={s.handleLogout}>Cerrar sesión</button>
        </div>
      </div>
    )
  }
  const ctx: Ctx = { ...s, ...derivar(s.data, s), data: s.data }
  return <Marco ctx={ctx} />
}

function Espera({ texto }: { texto: string }) {
  return (
    <div className="admin adm-gate on-ink" role="status">
      <img src="/logo-192.webp" alt="" width={72} height={72} />
      <p><LoaderCircle size={18} className="spin" aria-hidden="true" />{texto}</p>
    </div>
  )
}

function Acceso({ s }: { s: PanelState }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="admin adm-gate on-ink">
      <main className="adm-login">
        <img src="/logo-192.webp" alt="" width={88} height={88} />
        <h1>JB Admin</h1>
        <p className="adm-login-sub">Panel de JB Tech Store</p>
        <form className="adm-login-card" onSubmit={s.handleLogin}>
          <label className="field-label" htmlFor="adm-clave">Contraseña</label>
          <div className="adm-password">
            <input
              id="adm-clave" className="input" type={visible ? 'text' : 'password'} required autoFocus autoComplete="current-password" autoCapitalize="none" spellCheck={false}
              value={s.password} onChange={(event) => s.setPassword(event.target.value)}
              aria-invalid={s.error ? true : undefined} aria-describedby={s.error ? 'adm-clave-error' : undefined}
            />
            <button type="button" className="icon-btn" aria-label={visible ? 'Ocultar la contraseña' : 'Mostrar la contraseña'} aria-pressed={visible} onClick={() => setVisible((current) => !current)}>
              {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
            </button>
          </div>
          {s.error && <p className="adm-login-error" id="adm-clave-error" role="alert"><TriangleAlert size={16} aria-hidden="true" />{s.error}</p>}
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={s.busy}>{s.busy ? 'Entrando…' : 'Entrar'}</button>
        </form>
        <SelectorTema className="adm-login-tema" />
        <Link to="/" className="adm-login-back"><Store size={17} aria-hidden="true" />Ver la tienda</Link>
      </main>
    </div>
  )
}

function Marco({ ctx }: { ctx: Ctx }) {
  const { tab, goTab, handleLogout, pendingOrders, trashTotal, error, setError, notice, setNotice } = ctx
  const [mas, setMas] = useState(false)
  const main = useRef<HTMLElement>(null)
  const actual = SECCIONES.find((seccion) => seccion.id === tab) ?? SECCIONES[0]
  const contador = (id: Tab) => (id === 'pedidos' ? pendingOrders : id === 'papelera' ? trashTotal : 0)
  const nombreContador = (id: Tab, count: number) => (id === 'pedidos' ? (count === 1 ? '1 pendiente' : `${count} pendientes`) : `${count} en la papelera`)
  const enMas = SECCIONES.slice(EN_BARRA)
  // Si la sección abierta vive en «Más», la barra de abajo dice cuál es.
  const abiertaEnMas = enMas.find((seccion) => seccion.id === tab)

  // Con un formulario abierto, el error sale dentro del formulario.
  const formularioAbierto = Boolean(
    ctx.editing || ctx.editingCustomer || ctx.editingPurchase || ctx.editingExpense || ctx.editingPartner || ctx.editingOrder || ctx.saleDraft || ctx.splitDraft || ctx.lotsProductId,
  )

  // El título de la pestaña del navegador dice en qué sección estás.
  useEffect(() => { document.title = `${actual.label} · JB Admin` }, [actual.label])

  const ir = (id: Tab) => { setMas(false); goTab(id) }
  const salir = () => { setMas(false); void handleLogout() }

  return (
    <div className="admin">
      <a className="skip-link" href="#adm-main" onClick={(event) => { event.preventDefault(); main.current?.focus() }}>Saltar al contenido</a>

      <aside className="adm-side on-ink">
        <div className="adm-brand">
          <img src="/logo-96.webp" alt="" width={44} height={44} />
          <span><strong>JB Admin</strong><small>JB Tech Store</small></span>
        </div>
        <nav aria-label="Secciones del panel">
          <ul className="adm-nav">
            {SECCIONES.map(({ id, label, icon: Icon }) => {
              const count = contador(id)
              return (
                <li key={id}>
                  <button type="button" className="adm-nav-item" aria-current={tab === id ? 'page' : undefined} onClick={() => ir(id)}>
                    <Icon size={20} aria-hidden="true" />
                    <span>{label}</span>
                    {count > 0 && <span className={`adm-nav-count num ${id === 'pedidos' ? 'is-alert' : ''}`}><span aria-hidden="true">{count}</span><span className="sr-only">{nombreContador(id, count)}</span></span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
        <div className="adm-side-foot">
          <SelectorTema className="adm-side-tema" />
          <Link to="/" className="adm-nav-item"><Store size={20} aria-hidden="true" /><span>Ver la tienda</span></Link>
          <button type="button" className="adm-nav-item" onClick={salir}><LogOut size={20} aria-hidden="true" /><span>Cerrar sesión</span></button>
        </div>
      </aside>

      <header className="adm-top on-ink">
        <img src="/logo-96.webp" alt="" width={36} height={36} />
        <p className="adm-top-title" aria-hidden="true">{actual.label}</p>
        <Link to="/" className="adm-top-link"><Store size={17} aria-hidden="true" />Ver la tienda</Link>
      </header>

      <main className="adm-main" id="adm-main" ref={main} tabIndex={-1}>
        <div className="adm-page" key={tab}>
          {error && !formularioAbierto && <Aviso tone="danger" role="alert" onClose={() => setError('')}>{error}</Aviso>}
          {notice && <Aviso tone="success" role="status" onClose={() => setNotice('')}>{notice}</Aviso>}
          {tab === 'resumen' && <Inicio ctx={ctx} />}
          {tab === 'catalogo' && <Productos ctx={ctx} />}
          {tab === 'pedidos' && <Pedidos ctx={ctx} />}
          {tab === 'finanzas' && <Finanzas ctx={ctx} />}
          {tab === 'socios' && <Socios ctx={ctx} />}
          {tab === 'clientes' && <Clientes ctx={ctx} />}
          {tab === 'contenido' && <Textos ctx={ctx} />}
          {tab === 'papelera' && <Papelera ctx={ctx} />}
        </div>
      </main>

      <nav className="adm-bottom on-ink" aria-label="Secciones del panel">
        {SECCIONES.slice(0, EN_BARRA).map(({ id, label, icon: Icon }) => {
          const count = contador(id)
          return (
            <button type="button" key={id} className="adm-tab" aria-current={tab === id ? 'page' : undefined} onClick={() => ir(id)}>
              <span className="adm-tab-icon"><Icon size={22} aria-hidden="true" />{count > 0 && <span className="adm-tab-count num"><span aria-hidden="true">{count > 99 ? '99+' : count}</span><span className="sr-only">{nombreContador(id, count)}</span></span>}</span>
              <span>{label}</span>
            </button>
          )
        })}
        <button type="button" className="adm-tab" aria-current={abiertaEnMas ? 'page' : undefined} aria-haspopup="dialog" aria-expanded={mas} aria-label={abiertaEnMas ? `Más secciones. Estás en ${abiertaEnMas.label}` : 'Más secciones'} onClick={() => setMas(true)}>
          <span className="adm-tab-icon">{abiertaEnMas ? <abiertaEnMas.icon size={22} aria-hidden="true" /> : <Ellipsis size={22} aria-hidden="true" />}</span>
          <span>{abiertaEnMas ? abiertaEnMas.label : 'Más'}</span>
        </button>
      </nav>

      <Layer open={mas} onClose={() => setMas(false)} label="Más secciones" className="adm-layer adm-more-sheet">
        <LayerHead title="Más secciones" onClose={() => setMas(false)} />
        <div className="layer-body">
          <ul className="adm-more-list">
            {enMas.map(({ id, label, para, icon: Icon }) => {
              const count = contador(id)
              return (
                <li key={id}>
                  <button type="button" className="adm-more-item" aria-current={tab === id ? 'page' : undefined} onClick={() => ir(id)}>
                    <span className="adm-more-icon" aria-hidden="true"><Icon size={21} /></span>
                    <span className="adm-more-text"><strong>{label}</strong><small>{para}</small></span>
                    {count > 0 && <span className="badge num">{count}<span className="sr-only"> en la papelera</span></span>}
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
          <SelectorTema className="adm-more-tema" />
          <div className="adm-more-foot">
            <Link to="/" className="btn btn-secondary" onClick={() => setMas(false)}><Store size={18} aria-hidden="true" />Ver la tienda</Link>
            <button type="button" className="btn btn-secondary" onClick={salir}><LogOut size={18} aria-hidden="true" />Cerrar sesión</button>
          </div>
        </div>
      </Layer>

      <FormProducto ctx={ctx} />
      <FormCliente ctx={ctx} />
      <FormPedido ctx={ctx} />
      <FormVenta ctx={ctx} />
      <FormGasto ctx={ctx} />
      <FormSocio ctx={ctx} />
      <Lotes ctx={ctx} />
      <FormCompra ctx={ctx} />
      <FormRepartir ctx={ctx} />
    </div>
  )
}
