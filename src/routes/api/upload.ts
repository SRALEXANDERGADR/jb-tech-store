import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { verifySession } from '@/lib/auth'
import { LIGHT_WIDTHS, listLightCopies, saveLightCopies, uploadImage } from '@/lib/fotos'
import type { LightCopies } from '@/lib/fotos'

export const Route = createFileRoute('/api/upload')({
  server: {
    handlers: {
      // Qué fotos ya tienen sus copias ligeras.
      GET: async () => {
        if (!(await verifySession())) return Response.json({ error: 'No autorizado' }, { status: 401 })
        return Response.json({ ready: await listLightCopies(env) }, { headers: { 'Cache-Control': 'no-store' } })
      },
      // Sube una foto nueva (`file`) con sus copias ligeras (`ancho-640`…) o, con
      // `photo`, solo las copias de una foto que ya estaba guardada.
      POST: async ({ request }) => {
        const authorized = await verifySession()
        if (!authorized) return Response.json({ error: 'No autorizado' }, { status: 401 })

        const form = await request.formData()
        const copies: LightCopies = {}
        for (const width of LIGHT_WIDTHS) {
          const copy = form.get(`ancho-${width}`)
          if (copy instanceof File) copies[width] = copy
        }
        const photo = form.get('photo')
        const file = form.get('file')
        try {
          if (typeof photo === 'string') {
            await saveLightCopies(env, photo, copies)
            return Response.json({ url: photo })
          }
        } catch (caught) {
          return Response.json({ error: caught instanceof Error ? caught.message : 'No pudimos guardar la copia.' }, { status: 400 })
        }
        if (!(file instanceof File)) return Response.json({ error: 'Archivo inválido' }, { status: 400 })
        if (!file.type.startsWith('image/') || file.size > 8_000_000) {
          return Response.json({ error: 'Usa una imagen de hasta 8 MB' }, { status: 400 })
        }

        try {
          const url = await uploadImage(env, file, copies)
          return Response.json({ url })
        } catch (caught) {
          const message = caught instanceof Error ? caught.message : 'No pudimos subir la imagen.'
          return Response.json({ error: message }, { status: 500 })
        }
      },
    },
  },
})
