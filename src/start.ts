// Lo que pasa en TODAS las peticiones antes y después de atenderlas.
import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'

// Las funciones del servidor (pedidos, panel…) solo se pueden llamar desde las
// páginas de la tienda, no desde otro sitio web. jbtechstore.com llega a través
// de un puente que cambia la dirección por dentro: por eso las direcciones de la
// tienda se escriben aquí. Sin ellas, los teléfonos viejos (que no mandan
// `Sec-Fetch-Site`) no podrían hacer pedidos. Si la tienda estrena otra
// dirección, hay que añadirla.
const STORE_ORIGINS = ['https://jbtechstore.com', 'https://www.jbtechstore.com', 'https://jb-tech-store.gadrnet.workers.dev']

const onlyFromTheStore = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === 'serverFn',
  origin: (origin, ctx) => origin === new URL(ctx.request.url).origin || STORE_ORIGINS.includes(origin),
  allowRequestsWithoutOriginCheck: true,
})

const safeHeaders = createMiddleware().server(async ({ next }) => {
  const result = await next()
  const { headers } = result.response
  // El navegador respeta el tipo de archivo declarado y no lo adivina.
  headers.set('X-Content-Type-Options', 'nosniff')
  // Ningún otro sitio puede meter la tienda o el panel dentro de su página.
  headers.set('X-Frame-Options', 'SAMEORIGIN')
  headers.set('Content-Security-Policy', "frame-ancestors 'self'")
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  // La tienda no usa cámara, micrófono ni ubicación: nada puede pedirlos desde aquí.
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=(), idle-detection=()')
  return result
})

// Los avisos escritos a propósito (`throw new Error('No hay suficientes…')`)
// llegan tal cual a la pantalla. Un fallo inesperado (la base de datos, la
// conexión…) trae por dentro la consulta con datos privados, como el costo: ese
// se anota en los registros del servidor, sin los datos, y en la pantalla sale
// un mensaje normal.
const cleanErrors = createMiddleware({ type: 'function' }).server(async ({ next, serverFnMeta }) => {
  try {
    return await next()
  } catch (error) {
    if (!(error instanceof Error) || error.constructor === Error) throw error
    const cause = (error.cause ?? error) as { message?: string; code?: string }
    console.error(`Fallo en ${serverFnMeta?.name ?? 'una función'}: ${error.name} ${cause.code ?? ''} ${String(cause.message ?? '').split('\n')[0].slice(0, 200)}`)
    throw new Error('Algo falló de nuestro lado y no se guardó nada. Espera un momento y toca otra vez.')
  }
})

export const startInstance = createStart(() => ({
  requestMiddleware: [onlyFromTheStore, safeHeaders],
  functionMiddleware: [cleanErrors],
}))
