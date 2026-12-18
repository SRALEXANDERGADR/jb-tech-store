// APP Y NOTIFICACIONES — instalar el panel como app ("JB Admin") y activar
// el aviso de cada pedido nuevo en este teléfono o computadora.
import { useEffect, useState } from 'react'
import { Bell, BellOff, Check, ChevronDown, Smartphone, X } from 'lucide-react'
import { errorText } from '@/lib/errores'
import { getPushSetup, removePushSubscription, savePushSubscription, sendTestPush } from '@/lib/store'
import { fromBase64Url, toBase64Url } from '@/lib/push'
import { useConfirm } from '@/components/ui'
import { shortDate } from './modelo'

type PushState = 'cargando' | 'no-soportado' | 'bloqueado' | 'apagado' | 'activo'
type PushDevice = { id: number; endpoint: string; label: string; createdAt: string }
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

function deviceLabel() {
  const ua = navigator.userAgent
  const system = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : 'Computadora'
  const browser = /SamsungBrowser/i.test(ua) ? 'Samsung Internet' : /Edg\//i.test(ua) ? 'Edge' : /Firefox/i.test(ua) ? 'Firefox' : /Chrome/i.test(ua) ? 'Chrome' : 'Navegador'
  return `${system} · ${browser}`
}

// Chrome avisa "se puede instalar" con el evento beforeinstallprompt. Se
// guarda aquí (y se evita su cartelito automático) para que la única forma
// de instalar sea el botón «Instalar app» del panel, ya con la sesión abierta.
let deferredInstall: InstallPromptEvent | null = null
const installListeners = new Set<(event: InstallPromptEvent | null) => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    if (!window.location.pathname.startsWith('/admin')) return
    event.preventDefault()
    deferredInstall = event as InstallPromptEvent
    installListeners.forEach((listener) => listener(deferredInstall))
  })
  window.addEventListener('appinstalled', () => {
    deferredInstall = null
    installListeners.forEach((listener) => listener(null))
  })
}

/** Pone (o quita) el manifest de la app "JB Admin" en la página. Solo se
 * pone con la sesión abierta. */
export function setAdminManifest(enabled: boolean) {
  const existing = document.getElementById('admin-manifest')
  if (enabled && !existing) {
    const link = document.createElement('link')
    link.id = 'admin-manifest'
    link.rel = 'manifest'
    link.href = '/admin.webmanifest'
    document.head.appendChild(link)
  } else if (!enabled && existing) {
    existing.remove()
  }
}

// Si alguien toca «Apagar» en un aparato, se respeta: no se vuelve a
// encender sola ahí hasta que toque «Activar notificaciones» otra vez.
const CARD_KEY = 'jb-admin-tarjeta-app'
const PUSH_OFF_KEY = 'jb-avisos-apagados'
const pushTurnedOff = () => { try { return localStorage.getItem(PUSH_OFF_KEY) === '1' } catch { return false } }
const setPushTurnedOff = (off: boolean) => { try { if (off) localStorage.setItem(PUSH_OFF_KEY, '1'); else localStorage.removeItem(PUSH_OFF_KEY) } catch { /* sin almacenamiento */ } }

/** Mantiene los avisos siempre encendidos en este aparato: cada vez que se
 * abre el panel (o se vuelve a él) revisa que el aparato siga suscrito y
 * guardado en la tienda; si se perdió (el navegador cambió la dirección, la
 * tienda lo borró porque dejó de responder, se actualizó la app…), lo vuelve
 * a crear solo, sin preguntar nada. Solo funciona si ya se dio el permiso. */
let healing: Promise<void> | null = null
let lastHeal = 0
export function ensurePushActive(force = false): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return Promise.resolve()
  if (Notification.permission !== 'granted' || pushTurnedOff()) return Promise.resolve()
  if (healing) return healing
  if (!force && Date.now() - lastHeal < 5 * 60 * 1000) return Promise.resolve()
  healing = (async () => {
    const registration = await navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' })
    registration.update().catch(() => {})
    await navigator.serviceWorker.ready
    const setup = await getPushSetup()
    let subscription = await registration.pushManager.getSubscription()
    const currentKey = subscription?.options?.applicationServerKey
    if (subscription && currentKey && toBase64Url(currentKey) !== setup.publicKey) {
      await subscription.unsubscribe().catch(() => false)
      subscription = null
    }
    if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(setup.publicKey) })
    if (!setup.devices.some((device) => device.endpoint === subscription!.endpoint)) {
      const json = subscription.toJSON()
      await savePushSubscription({ data: { endpoint: subscription.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '', label: deviceLabel() } })
    }
    lastHeal = Date.now()
  })().catch(() => { /* se intenta otra vez la próxima vez que se abra */ }).finally(() => { healing = null })
  return healing
}

function isInstalledApp() {
  return typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true)
}

export function AppAndNotifications() {
  const confirm = useConfirm()
  const [state, setState] = useState<PushState>('cargando')
  const [devices, setDevices] = useState<PushDevice[]>([])
  const [endpoint, setEndpoint] = useState('')
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(() => deferredInstall)
  const [installed, setInstalled] = useState(false)
  // null = todavía no lo tocaron: se abre sola si falta algún paso.
  // Si la persona cerró (o abrió) la tarjeta, se recuerda en este aparato.
  const [expanded, setExpandedState] = useState<boolean | null>(() => {
    try { const saved = window.localStorage.getItem(CARD_KEY); return saved === 'cerrada' ? false : saved === 'abierta' ? true : null } catch { return null }
  })
  const setExpanded = (next: boolean) => {
    setExpandedState(next)
    try { window.localStorage.setItem(CARD_KEY, next ? 'abierta' : 'cerrada') } catch { /* sin almacenamiento: solo no se recuerda */ }
  }

  async function load() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) { setState('no-soportado'); return }
    await ensurePushActive(true)
    const registration = await navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' })
    const setup = await getPushSetup()
    setDevices(setup.devices as unknown as PushDevice[])
    const subscription = await registration.pushManager.getSubscription()
    setEndpoint(subscription?.endpoint ?? '')
    if (Notification.permission === 'denied') setState('bloqueado')
    else if (subscription && setup.devices.some((device) => device.endpoint === subscription.endpoint)) setState('activo')
    else setState('apagado')
  }

  useEffect(() => {
    setInstalled(isInstalledApp())
    load().catch(() => setState('no-soportado'))
    setInstallEvent(deferredInstall)
    const listener = (event: InstallPromptEvent | null) => {
      setInstallEvent(event)
      if (!event) setInstalled(true)
    }
    installListeners.add(listener)
    return () => { installListeners.delete(listener) }
  }, [])

  async function run(action: () => Promise<void>) {
    setWorking(true)
    setMessage('')
    try { await action() } catch (caught) { setMessage(errorText(caught, 'Algo salió mal. Intenta de nuevo.')) } finally { setWorking(false) }
  }

  const enable = () => run(async () => {
    setPushTurnedOff(false)
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      setState(permission === 'denied' ? 'bloqueado' : 'apagado')
      throw new Error('Para recibir los pedidos tienes que tocar «Permitir» cuando el teléfono pregunte.')
    }
    const registration = await navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' })
    await navigator.serviceWorker.ready
    const setup = await getPushSetup()
    // Si había una suscripción vieja (ej. de otras claves), se cambia por una nueva.
    const old = await registration.pushManager.getSubscription()
    if (old) await old.unsubscribe().catch(() => false)
    const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(setup.publicKey) })
    const json = subscription.toJSON()
    await savePushSubscription({ data: { endpoint: subscription.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '', label: deviceLabel() } })
    try {
      await sendTestPush({ data: subscription.endpoint })
    } finally {
      await load() // la pantalla siempre muestra el estado real, aunque la prueba falle
    }
    setMessage('Listo. Te acaba de llegar una notificación de prueba: así te van a llegar los pedidos.')
  })

  const disable = () => run(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/admin')
    const subscription = await registration?.pushManager.getSubscription()
    if (subscription) {
      await removePushSubscription({ data: subscription.endpoint })
      await subscription.unsubscribe().catch(() => false)
    }
    setPushTurnedOff(true)
    await load()
    setMessage('Notificaciones apagadas en este aparato.')
  })

  const test = () => run(async () => {
    try {
      await sendTestPush({ data: endpoint })
    } finally {
      await load()
    }
    setMessage('Prueba enviada. Debe llegarte en unos segundos.')
  })

  const removeDevice = (device: PushDevice) => run(async () => {
    const ok = await confirm({
      title: '¿Dejar de avisarle a ese aparato?',
      message: `«${device.label || 'Ese aparato'}» ya no recibirá el aviso de los pedidos nuevos. Se puede volver a activar desde ese mismo aparato.`,
      confirmLabel: 'Dejar de avisarle',
    })
    if (!ok) return
    await removePushSubscription({ data: device.endpoint })
    await load()
  })

  const install = () => run(async () => {
    if (!installEvent) return
    await installEvent.prompt()
    const choice = await installEvent.userChoice
    if (choice.outcome === 'accepted') setInstalled(true)
    deferredInstall = null
    setInstallEvent(null)
  })

  const allSet = installed && state === 'activo'
  const open = expanded ?? false
  const summary = state === 'cargando' ? 'Revisando este aparato…'
    : allSet ? 'App instalada y avisos activos en este aparato.'
    : !installed && state !== 'activo' ? 'Instala la app y activa los avisos para enterarte de cada pedido.'
    : !installed ? 'Avisos activos. Falta instalar la app.'
    : 'App instalada. Faltan los avisos en este aparato.'

  return (
    <section className={`adm-card adm-app ${allSet ? 'is-ready' : ''}`} aria-label="App y avisos de pedidos">
      <button type="button" className="adm-app-head" aria-expanded={open} onClick={() => setExpanded(!open)}>
        <img src="/admin-192.png" alt="" width={40} height={40} />
        <span className="adm-app-title">
          <strong>App y avisos de pedidos</strong>
          <span>{allSet && <Check size={14} aria-hidden="true" />}{summary}</span>
        </span>
        {state !== 'cargando' && !allSet && !open && <span className="badge badge-info">Activar</span>}
        <ChevronDown size={20} aria-hidden="true" className="adm-app-chevron" />
      </button>

      {open && (
        <div className="adm-app-body">
          <p className="adm-muted">Instala el panel como app y te llega una notificación (con el punto en el ícono) cada vez que un cliente hace un pedido, aunque la app esté cerrada.</p>
          <ol className="adm-steps">
            <li>
              <span className="adm-step-n" aria-hidden="true">1</span>
              <div>
                <strong>Instalar la app</strong>
                {installed
                  ? <span className="adm-ok"><Check size={15} aria-hidden="true" />Ya la estás usando como app.</span>
                  : installEvent
                  ? <button type="button" className="btn btn-primary btn-sm" disabled={working} onClick={install}><Smartphone size={16} aria-hidden="true" />Instalar app</button>
                  : <span>Preparando el botón de instalar… Si en unos segundos no aparece, en Chrome toca el menú <b>⋮</b> y luego <b>«Instalar app»</b> (en la computadora, el ícono de instalar en la barra de dirección).</span>}
              </div>
            </li>
            <li>
              <span className="adm-step-n" aria-hidden="true">2</span>
              <div>
                <strong>Avisos en este aparato</strong>
                {state === 'cargando' && <span>Revisando…</span>}
                {state === 'no-soportado' && (/iPhone|iPad/i.test(navigator.userAgent)
                  ? <span>En iPhone los avisos solo funcionan con la app en la pantalla de inicio: abre <b>jbtechstore.com/admin</b> en <b>Safari</b>, entra con la contraseña, toca <b>Compartir</b> (el cuadrito con la flecha) y luego <b>«Agregar a inicio»</b>. Después abre JB Admin desde el ícono y vuelve aquí. (Necesita iPhone con iOS 16.4 o más nuevo.)</span>
                  : <span>Este navegador no puede recibir notificaciones. Abre el panel en Chrome o Edge (Android, Windows o Mac), Firefox o Samsung Internet.</span>)}
                {state === 'bloqueado' && <span className="adm-warn">Las notificaciones están bloqueadas para esta página. Toca el candado junto a la dirección (o Ajustes del teléfono, Apps, JB Admin, Notificaciones) y ponlas en «Permitir»; luego vuelve aquí.</span>}
                {state === 'apagado' && <button type="button" className="btn btn-primary btn-sm" disabled={working} onClick={enable}><Bell size={16} aria-hidden="true" />{working ? 'Activando…' : 'Activar notificaciones'}</button>}
                {state === 'activo' && <>
                  <span className="adm-ok"><Check size={15} aria-hidden="true" />Activadas en este aparato.</span>
                  <div className="adm-inline-actions">
                    <button type="button" className="btn btn-secondary btn-sm" disabled={working} onClick={test}><Bell size={15} aria-hidden="true" />Probar</button>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={working} onClick={disable}><BellOff size={15} aria-hidden="true" />Apagar</button>
                  </div>
                </>}
              </div>
            </li>
          </ol>

          {message && <p className="notice notice-neutral" role="status">{message}</p>}

          {devices.length > 0 && (
            <div className="adm-devices">
              <p className="adm-muted">Los pedidos avisan a {devices.length === 1 ? '1 aparato' : `${devices.length} aparatos`}:</p>
              <ul>
                {devices.map((device) => (
                  <li key={device.id}>
                    <Smartphone size={16} aria-hidden="true" />
                    <span>{device.label || 'Aparato'}{device.endpoint === endpoint ? ' (este)' : ''}, desde {shortDate(device.createdAt)}</span>
                    <button type="button" className="icon-btn icon-btn-sm" aria-label={`Dejar de avisar a ${device.label || 'ese aparato'}`} disabled={working} onClick={() => removeDevice(device)}><X size={16} aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
