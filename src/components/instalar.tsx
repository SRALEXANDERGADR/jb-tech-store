// INSTALAR COMO APP — la opción «Instalar la app» del menú de la tienda y los
// pasos a mano que enseñan la tienda y el panel.
//
// Chrome, Edge y Samsung Internet dejan que la página abra la ventana de
// instalar. El iPhone no: ahí solo se puede desde el botón Compartir, así que
// se enseñan los pasos. Los nombres de las opciones son los de las páginas de
// ayuda de Apple, Google y Microsoft en español.
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { EllipsisVertical, Share, Smartphone } from 'lucide-react'
import { Layer, LayerHead } from './ui'

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

// El navegador avisa una sola vez, a veces antes de que la página termine de
// cargar: se guarda aquí. El panel (/admin) tiene el suyo en AppAvisos.tsx.
let aviso: InstallPromptEvent | null = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => { if (!window.location.pathname.startsWith('/admin')) aviso = event as InstallPromptEvent })
  window.addEventListener('appinstalled', () => { aviso = null })
}

/** ¿La página está abierta como app, desde su propio icono? */
export function esAppInstalada() {
  return typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)
}

/** Los pasos para instalar a mano en este aparato y este navegador. */
function pasosDelAparato(): { pasos: ReactNode[]; nota?: ReactNode; otroNavegador?: boolean } {
  const ua = navigator.userAgent
  // Un iPad se presenta como Mac, pero tiene pantalla táctil.
  const iphone = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  const compartir = <><b>Compartir</b> <Share size={17} aria-hidden="true" /></>
  if (/FBAN|FBAV|FB_IAB|Instagram|Messenger|musical_ly|Bytedance|TikTok|; wv\)/i.test(ua)) {
    return {
      otroNavegador: true,
      pasos: [
        <>Esta página está abierta dentro de otra app, y desde ahí no se puede instalar. Copia su enlace.</>,
        <>Abre <b>{iphone ? 'Safari' : 'Chrome'}</b>, pega el enlace y busca otra vez <b>«Instalar la app»</b>.</>,
      ],
    }
  }
  if (iphone) {
    const editar = <>¿No te sale? Baja hasta el final de esa lista, toca <b>«Editar acciones»</b> y agrégala.</>
    // En Chrome de iPhone no está en los tres puntos, y la lista es la del iPhone:
    // el nombre puede ser el de Apple o el de la ayuda de Google.
    if (/CriOS/i.test(ua)) {
      return {
        pasos: [
          <>Toca {compartir}, al lado de la dirección de la página. No está en los tres puntos.</>,
          <>Baja por la lista y toca <b>«Agregar a Inicio»</b>. En algunos iPhone dice <b>«Agregar a la pantalla principal»</b>.</>,
          <>Toca <b>«Agregar»</b>.</>,
        ],
        nota: <>{editar} Si tampoco aparece ahí, actualiza Chrome y el iPhone: hace falta iOS 16.4 o más nuevo.</>,
      }
    }
    const otro = /FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|GSA\//i.test(ua)
    return {
      pasos: [
        otro ? <>Abre el menú del navegador y toca {compartir}.</> : <>Toca {compartir}. Si no lo ves, toca primero los tres puntos <b>⋯</b> junto a la dirección.</>,
        <>Baja por la lista y toca <b>«Agregar a Inicio»</b>.</>,
        <>Deja encendido <b>«Abrir como app web»</b>, si te sale, y toca <b>«Agregar»</b>.</>,
      ],
      nota: editar,
    }
  }
  const puntos = <>los tres puntos <EllipsisVertical size={17} aria-hidden="true" /></>
  if (/Android/i.test(ua)) {
    if (/SamsungBrowser/i.test(ua)) return { pasos: [<>Toca el menú <b>☰</b>, abajo a la derecha.</>, <>Busca la opción de agregar la página y elige la <b>pantalla de inicio</b>.</>, <>Confirma con <b>«Agregar»</b>.</>] }
    return { pasos: [<>Toca {puntos} del navegador, junto a la dirección.</>, <>Toca <b>«Instalar y crear acceso directo»</b>. En otros teléfonos dice <b>«Agregar a la pantalla principal»</b> o <b>«Instalar app»</b>.</>, <>Confirma con <b>«Instalar»</b> o <b>«Agregar»</b>.</>] }
  }
  if (/Edg\//i.test(ua)) return { pasos: [<>Abre el menú <b>⋯</b>, arriba a la derecha.</>, <>Entra en <b>«Más herramientas»</b>, <b>«Aplicaciones»</b>, y elige <b>«Instala este sitio como una aplicación»</b>.</>, <>Confirma con <b>«Instalar»</b>.</>] }
  if (/Chrome\//i.test(ua)) return { pasos: [<>Abre {puntos}, arriba a la derecha.</>, <>Entra en <b>«Transmitir, guardar y compartir»</b> y elige <b>«Instalar página como app»</b>.</>, <>Confirma con <b>«Instalar»</b>.</>], nota: <>Ahí mismo está <b>«Crear acceso directo»</b>, si solo quieres el icono.</> }
  if (/Macintosh/i.test(ua) && /Safari/i.test(ua)) return { pasos: [<>Abre el menú <b>Archivo</b>, arriba en la pantalla.</>, <>Elige <b>«Agregar al Dock»</b> y confirma.</>] }
  return { otroNavegador: true, pasos: [<>Este navegador no instala páginas como app. Copia el enlace.</>, <>Ábrelo en <b>Chrome</b> o <b>Edge</b> y busca otra vez <b>«Instalar la app»</b>.</>] }
}

/** Lista numerada con los pasos. Solo se dibuja en el navegador. */
export function PasosInstalar() {
  const { pasos, nota } = pasosDelAparato()
  return <>
    <ol className="inst-pasos">{pasos.map((paso, i) => <li key={i}><span className="inst-n num" aria-hidden="true">{i + 1}</span><span>{paso}</span></li>)}</ol>
    {nota && <p className="inst-nota">{nota}</p>}
  </>
}

/** «Instalar la app» de la tienda. `instalar` abre la ventana del navegador si
 * se puede; si no, la hoja con los pasos (`hoja`, que va junto a las demás). */
export function useInstalarTienda(onCopied: () => void) {
  const [instalada, setInstalada] = useState(false)
  const [abierta, setAbierta] = useState(false)
  useEffect(() => {
    setInstalada(esAppInstalada())
    const listo = () => setInstalada(true)
    window.addEventListener('appinstalled', listo)
    return () => window.removeEventListener('appinstalled', listo)
  }, [])

  async function instalar() {
    const evento = aviso
    aviso = null // solo se puede usar una vez
    if (!evento) { setAbierta(true); return }
    try { await evento.prompt() } catch { setAbierta(true) }
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(`${window.location.origin}/`); onCopied() } catch { /* sin portapapeles */ }
  }

  const hoja = (
    <Layer open={abierta} onClose={() => setAbierta(false)} label="Instalar la app" width={460}>
      <LayerHead title="Instalar la app" onClose={() => setAbierta(false)} />
      <div className="layer-body inst-body">
        <div className="inst-app">
          <img src="/favicon-192.png" alt="" width={56} height={56} />
          <p><strong>JB Tech Store</strong><span>Queda con su icono junto a tus otras apps y se abre a pantalla completa.</span></p>
        </div>
        {abierta && <PasosInstalar />}
        {abierta && pasosDelAparato().otroNavegador && <button type="button" className="btn btn-primary btn-block" onClick={() => void copiar()}>Copiar el enlace de la tienda</button>}
      </div>
    </Layer>
  )
  return { instalada, instalar, hoja }
}

export const IconoInstalar = Smartphone
