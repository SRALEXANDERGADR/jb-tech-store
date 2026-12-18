import type { ReactNode } from 'react'
import { HeadContent, Link, Scripts, createRootRoute } from '@tanstack/react-router'

import { TEMA_SCRIPT } from '../components/tema'
import estilos from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      {
        title: 'JB Tech Store — Tecnología, accesorios y confianza',
      },
      {
        name: 'description',
        content: 'Teléfonos, laptops, cargadores, covers y accesorios originales en República Dominicana. Pedidos coordinados por WhatsApp con entrega a todo el país.',
      },
      {
        property: 'og:title',
        content: 'JB Tech Store — Tecnología, accesorios y confianza',
      },
      {
        property: 'og:description',
        content: 'Teléfonos, laptops y accesorios originales, con entrega en toda República Dominicana. La garantía puede variar según el producto.',
      },
      {
        property: 'og:type',
        content: 'website',
      },
      // Imagen y enlace que salen cuando se comparte la tienda por WhatsApp,
      // Facebook, etc.
      { property: 'og:url', content: 'https://jbtechstore.com/' },
      { property: 'og:image', content: 'https://jbtechstore.com/og-cover.png' },
      { property: 'og:locale', content: 'es_DO' },
      { property: 'og:site_name', content: 'JB Tech Store' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:image', content: 'https://jbtechstore.com/og-cover.png' },
      {
        name: 'theme-color',
        content: '#0a1020',
      },
    ],
    links: [
      // Primero los estilos generales; los del panel (admin.tsx) van después y los completan.
      { rel: 'stylesheet', href: estilos },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png' },
      { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/favicon-192.png' },
      { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
      // La letra de la tienda (Mona Sans) se sirve desde el mismo sitio: no
      // depende de Google Fonts y se pide antes para que el texto no salte.
      { rel: 'preload', href: '/fonts/mona-sans-latin.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
    ],
  }),
  shellComponent: RootDocument,
  // Página propia para enlaces que no existen (en vez del "Not Found" en
  // blanco) y para cuando algo falla al cargar (ej. la base de datos no
  // responde): el cliente ve un mensaje claro y un botón para volver.
  notFoundComponent: () => (
    <main className="legal-page status-page">
      <h1>Esta página no existe</h1>
      <p>Puede que el enlace esté mal escrito o que el producto ya no esté disponible.</p>
      <Link to="/" className="btn btn-primary btn-lg">Ir a la tienda</Link>
    </main>
  ),
  errorComponent: () => (
    <main className="legal-page status-page">
      <h1>No pudimos cargar la tienda</h1>
      <p>Intenta de nuevo en unos segundos. Si sigue pasando, escríbenos por WhatsApp y te atendemos directo.</p>
      <button type="button" className="btn btn-primary btn-lg" onClick={() => window.location.reload()}>Reintentar</button>
    </main>
  ),
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    // El tema (claro u oscuro) lo pone el script de abajo antes de pintar; React
    // no debe avisar de que esa marca no venía del servidor.
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEMA_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
