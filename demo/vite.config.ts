import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync } from 'node:fs'
import type { Connect, Plugin } from 'vite'
import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import viteTsConfigPaths from 'vite-tsconfig-paths'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'

const ruta = (archivo: string) => fileURLToPath(new URL(archivo, import.meta.url))

// Sirve las ilustraciones de los productos de prueba desde demo/.datos/fotos.
const servirFotos: Connect.NextHandleFunction = (peticion, respuesta, seguir) => {
  const nombre = decodeURIComponent((peticion.url || '').split('?')[0]).replace(/[^a-zA-Z0-9._-]/g, '')
  const archivo = ruta('./.datos/fotos/' + nombre)
  if (!nombre || !existsSync(archivo)) return seguir()
  respuesta.setHeader('content-type', archivo.endsWith('.jpg') ? 'image/jpeg' : archivo.endsWith('.webp') ? 'image/webp' : 'image/svg+xml')
  respuesta.setHeader('cache-control', 'public, max-age=3600')
  respuesta.end(readFileSync(archivo))
}
const fotosDemo: Plugin = {
  name: 'fotos-demo',
  configureServer(server) { server.middlewares.use('/demo-fotos', servirFotos) },
  configurePreviewServer(server) { server.middlewares.use('/demo-fotos', servirFotos) },
}

// Igual que el vite.config.ts de la tienda, con dos cambios: la base de datos
// es la de esta computadora y las variables son las ficticias de demo/wrangler.jsonc.
export default defineConfig({
  root: ruta('..'),
  cacheDir: ruta('./.datos/vite'),
  envDir: ruta('.'),
  server: { host: '127.0.0.1', port: 3100, strictPort: true },
  preview: { host: '127.0.0.1', port: 3100, strictPort: true },
  build: { outDir: ruta('./.datos/dist'), emptyOutDir: true },
  resolve: {
    alias: [{ find: /^@neondatabase\/serverless$/, replacement: ruta('./neon-local.ts') }],
  },
  plugins: [
    fotosDemo,
    viteTsConfigPaths({ projects: [ruta('../tsconfig.json')] }),
    tailwindcss(),
    cloudflare({
      configPath: ruta('./wrangler.jsonc'),
      persistState: { path: ruta('./.datos/cloudflare') },
      viteEnvironment: { name: 'ssr' },
    }),
    // Sin la copia de estilos de desarrollo: cambiaba el orden y no se veía igual que publicada.
    tanstackStart({ dev: { ssrStyles: { enabled: false } } }),
    viteReact(),
  ],
})
