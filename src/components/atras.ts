// ─── El botón «atrás» ──────────────────────────────────────────────────
// Cada capa abierta deja una marca en el historial (history.state.jbCapas =
// cuántas hay abiertas). Así «atrás» cierra primero la foto ampliada, después
// la ficha, y solo cuando no queda ninguna sale de la página. Como la página
// no se vuelve a cargar, el catálogo queda en el mismo punto, con la misma
// búsqueda y los mismos filtros.
//
// Las marcas se ponen con el pushState original (History.prototype) y el
// aviso de «atrás» se detiene antes de llegar al enrutador: para él la página
// no ha cambiado, así que no vuelve a pedir los datos ni mueve la pantalla.
// Para eso este archivo tiene que cargarse ANTES de crear el enrutador: por
// eso lo importa src/router.tsx en su primera línea.
type CapaAbierta = { id: number; atras: () => void }
/** Capas abiertas (hojas, paneles, diálogos), de abajo hacia arriba. */
export const openLayers: CapaAbierta[] = []

let ajuste: ReturnType<typeof setTimeout> | null = null
let saltosPropios = 0
const marcaActual = () => Number((window.history.state as { jbCapas?: number } | null)?.jbCapas) || 0

export function ajustarHistorial() {
  if (ajuste) clearTimeout(ajuste)
  // Se espera un momento para que pasar de una capa a otra (del carrito al
  // pedido) o tocar un enlace dentro de una capa cuente como un solo cambio.
  ajuste = setTimeout(() => {
    ajuste = null
    if (saltosPropios > 0) return
    const marca = marcaActual()
    const abiertas = openLayers.length
    if (marca > abiertas) { saltosPropios += 1; window.history.go(abiertas - marca); return }
    for (let n = marca + 1; n <= abiertas; n += 1) History.prototype.pushState.call(window.history, { ...(window.history.state ?? {}), jbCapas: n }, '')
    for (const tarea of enEspera.splice(0)) tarea(abiertas)
  }, 30)
}

/** Ejecuta algo que toca el historial (cambiar de sección en el panel) cuando
 * ya se quitaron las marcas de las capas que se acaban de cerrar. */
const enEspera: Array<(abiertas: number) => void> = []
export function trasCerrarCapas(tarea: (abiertas: number) => void) {
  enEspera.push(tarea)
  ajustarHistorial()
}

function alVolverAtras(event: PopStateEvent) {
  const marca = Number((event.state as { jbCapas?: number } | null)?.jbCapas) || 0
  if (saltosPropios > 0) {
    // Lo movió ajustarHistorial: solo se estaba quitando la marca de una capa ya cerrada.
    saltosPropios -= 1
    event.stopImmediatePropagation()
    ajustarHistorial()
    return
  }
  if (marca < openLayers.length) {
    event.stopImmediatePropagation()
    for (const capa of openLayers.slice(marca).reverse()) capa.atras()
    ajustarHistorial() // si alguna capa no se cerró (se está guardando algo), recupera su marca
  } else if (marca > openLayers.length) {
    // Se llegó con «atrás» o «adelante» a la marca de una capa que ya no está.
    event.stopImmediatePropagation()
    ajustarHistorial()
  }
}

if (typeof window !== 'undefined') {
  // Al recargar con una capa abierta queda una marca suelta: se borra.
  if (marcaActual() > 0) History.prototype.replaceState.call(window.history, { ...(window.history.state ?? {}), jbCapas: 0 }, '')
  window.addEventListener('popstate', alVolverAtras)
}
