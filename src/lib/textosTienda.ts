// Textos de garantía y enlaces de redes: una sola versión para la tienda y el panel.

export const GARANTIA_VARIA = 'La garantía comercial puede variar según el producto.'
/** Para los artículos que no tienen una garantía registrada en el panel. */
export const GARANTIA_CONSULTA = 'Consulta con nosotros las condiciones de garantía de este artículo'

/* Los textos de fábrica prometían garantía en todo. Si la tienda todavía tiene
   uno de esos, letra por letra, se muestra el nuevo. No toca la base de datos:
   queda guardado cuando la dueña guarde «Textos». Lo que ella haya escrito con
   sus palabras no se cambia. */
const REEMPLAZOS: Record<string, [anterior: string, nuevo: string]> = {
  heroDescription: [
    'Teléfonos, laptops, cargadores, covers y accesorios originales con garantía y entrega en toda República Dominicana.',
    `Teléfonos, laptops, cargadores, covers y accesorios originales, con entrega en toda República Dominicana. ${GARANTIA_VARIA}`,
  ],
  benefit1Text: ['Equipos y accesorios verificados, con garantía.', `Equipos y accesorios verificados. ${GARANTIA_VARIA}`],
}

export function textosAlDia(content: Record<string, string>): Record<string, string> {
  const next = { ...content }
  for (const [key, [anterior, nuevo]] of Object.entries(REEMPLAZOS)) if (next[key]?.trim() === anterior) next[key] = nuevo
  return next
}

// Direcciones de Facebook que existen pero no son la página de un negocio.
const NO_ES_PAGINA = new Set(['search', 'sharer', 'sharer.php', 'share.php', 'dialog', 'login', 'login.php', 'home.php', 'watch', 'marketplace', 'hashtag', 'events', 'groups', 'gaming', 'help', 'policies', 'settings', 'messages', 'notifications', 'photo', 'photo.php', 'story.php', 'permalink.php', 'reel', 'stories', 'l.php', 'plugins'])

export type EnlaceFacebook = { url: string; problema: '' | 'vacio' | 'nombre' | 'otro-sitio' | 'no-es-pagina' }

/** Enlace directo a la página de Facebook a partir de lo escrito en el panel:
 * la dirección completa o el nombre de usuario. Si no se puede saber cuál es la
 * página (por ejemplo, si solo está el nombre de la tienda), no se inventa nada:
 * `url` queda vacío y la tienda no enseña el botón. */
export function enlaceFacebook(raw: string | undefined): EnlaceFacebook {
  const value = (raw ?? '').trim()
  const falla = (problema: EnlaceFacebook['problema']): EnlaceFacebook => ({ url: '', problema })
  if (!value) return falla('vacio')
  if (/\s/.test(value)) return falla('nombre')
  if (!/[/:]/.test(value) && !/^(www\.)?(facebook|fb)\.(com|me)$/i.test(value)) {
    const usuario = value.replace(/^@/, '')
    return /^[a-z0-9.]{5,50}$/i.test(usuario) && !/\.(com|net|org|do|store|shop)$/i.test(usuario) ? { url: `https://www.facebook.com/${usuario}`, problema: '' } : falla('nombre')
  }
  let link: URL
  try { link = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`) } catch { return falla('nombre') }
  const host = link.hostname.toLowerCase()
  if (host !== 'facebook.com' && !host.endsWith('.facebook.com') && host !== 'fb.com' && host !== 'www.fb.com' && host !== 'fb.me') return falla('otro-sitio')
  const partes = link.pathname.split('/').filter(Boolean)
  const primera = (partes[0] ?? '').toLowerCase()
  if (!primera || NO_ES_PAGINA.has(primera)) return falla('no-es-pagina')
  // profile.php necesita su número; en lo demás sobra lo que Facebook agrega detrás del «?».
  if (primera === 'profile.php') {
    const id = link.searchParams.get('id') ?? ''
    return /^\d+$/.test(id) ? { url: `https://www.facebook.com/profile.php?id=${id}`, problema: '' } : falla('no-es-pagina')
  }
  // Formas largas que usa Facebook para una página. En «share», una segunda letra
  // suelta (p, v, r, g) es una publicación, un video, un reel o un grupo.
  const largo = { pages: 3, people: 3, p: 2, share: 2 }[primera]
  if (largo && (partes.length < 2 || (primera === 'share' && partes[1].length < 3))) return falla('no-es-pagina')
  return { url: `https://${host === 'fb.me' ? 'fb.me' : 'www.facebook.com'}/${partes.slice(0, largo ?? 1).join('/')}`, problema: '' }
}
