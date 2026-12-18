import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { LIGHT_WIDTHS, lightKey } from '@/lib/fotos'

// Sirve las fotos de productos guardadas en R2 (ver src/lib/fotos.ts).
// Cada foto tiene un nombre único que nunca cambia, así que el navegador
// puede guardarla un año sin volver a pedirla. Con ?ancho=640 (o 1280) manda
// la copia ligera; si todavía no existe, manda la original y pide que se
// vuelva a preguntar pronto, para que la copia se use en cuanto esté.
export const Route = createFileRoute('/fotos/$')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const key = params._splat || ''
        if (!env.FOTOS || !key || key.includes('..') || key.includes('/')) return new Response('Foto no encontrada', { status: 404 })
        const width = LIGHT_WIDTHS.find((item) => String(item) === new URL(request.url).searchParams.get('ancho'))
        const light = width ? await env.FOTOS.get(lightKey(width, key)) : null
        const object = light ?? await env.FOTOS.get(key)
        if (!object) return new Response('Foto no encontrada', { status: 404 })
        const headers = new Headers({
          'Content-Type': object.httpMetadata?.contentType || 'image/jpeg',
          'Cache-Control': width && !light ? 'public, max-age=300' : 'public, max-age=31536000, immutable',
          // Una foto es solo una foto: si alguien abre su enlace, nada de lo que traiga dentro se ejecuta.
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          ETag: object.httpEtag,
        })
        if (request.headers.get('If-None-Match') === object.httpEtag) return new Response(null, { status: 304, headers })
        return new Response(object.body, { headers })
      },
    },
  },
})
