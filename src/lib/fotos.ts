// Fotos de productos. Si el Worker tiene el almacén R2 de Cloudflare
// (binding FOTOS en wrangler.jsonc), las fotos nuevas se guardan ahí y se
// sirven desde /fotos/<nombre> (ver src/routes/fotos/$.ts). Así subir una
// foto ya no hace un commit ni vuelve a publicar la tienda.
// Si no hay R2, se siguen subiendo a GitHub como antes. Las fotos viejas de
// GitHub siguen funcionando igual (y se borran de GitHub como siempre).
import { deleteImageFile as deleteFromGithub, pathFromDownloadUrl, uploadImage as uploadToGithub } from './github'

export const R2_URL_PREFIX = '/fotos/'
// En la papelera de imágenes, las fotos de R2 se guardan como "r2/<nombre>".
const R2_PATH_PREFIX = 'r2/'
const MAX_IMAGE_BYTES = 8 * 1024 * 1024 // 8 MB

// Copias ligeras de cada foto: 640 px para las tarjetas y 1280 px para la
// ficha. Las hace el navegador del panel (al subir la foto o con el botón
// «Crear copias ligeras» de Productos) y se guardan al lado de la original,
// que nunca se toca. Se piden con /fotos/<nombre>?ancho=640; si una foto
// todavía no tiene su copia, se manda la original.
export const LIGHT_WIDTHS = [640, 1280] as const
export type LightCopies = Partial<Record<(typeof LIGHT_WIDTHS)[number], File>>
export const lightKey = (width: number, key: string) => `mini/${width}/${key}`

/** Solo fotos: un SVG es código que se ejecuta en el navegador, no una foto. */
function checkPhoto(file: File) {
  if (!file.type.startsWith('image/') || file.type.includes('svg')) throw new Error('Usa una foto JPG, PNG o WebP.')
  if (file.size > MAX_IMAGE_BYTES) throw new Error('La imagen no puede superar 8 MB.')
}

const putPhoto = async (bucket: FotosBucket, key: string, file: File) => bucket.put(key, await file.arrayBuffer(), {
  httpMetadata: { contentType: file.type, cacheControl: 'public, max-age=31536000, immutable' },
})

/** Guarda las copias ligeras de una foto que ya está en R2. */
export async function saveLightCopies(env: Env, key: string, copies: LightCopies): Promise<void> {
  if (!env.FOTOS || !key || key.includes('/') || key.includes('..') || !(await env.FOTOS.head(key))) throw new Error('Esa foto ya no está guardada.')
  for (const width of LIGHT_WIDTHS) {
    const copy = copies[width]
    if (!copy) continue
    checkPhoto(copy)
    await putPhoto(env.FOTOS, lightKey(width, key), copy)
  }
}

/** Nombres de las fotos que ya tienen todas sus copias ligeras. */
export async function listLightCopies(env: Env): Promise<string[]> {
  if (!env.FOTOS) return []
  const bucket = env.FOTOS
  const names = await Promise.all(LIGHT_WIDTHS.map(async (width) => {
    const prefix = lightKey(width, '')
    const keys: string[] = []
    let cursor: string | undefined
    do {
      const page = await bucket.list({ prefix, cursor })
      keys.push(...page.objects.map((item) => item.key.slice(prefix.length)))
      cursor = page.truncated ? page.cursor : undefined
    } while (cursor)
    return new Set(keys)
  }))
  return [...names[0]].filter((name) => names.every((set) => set.has(name)))
}

export async function uploadImage(env: Env, file: File, copies: LightCopies = {}): Promise<string> {
  checkPhoto(file)

  if (env.FOTOS) {
    const extension = file.type.split('/')[1]?.split('+')[0]?.toLowerCase() || 'jpg'
    const safeBase = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60)
    const key = `${Date.now()}-${safeBase || 'producto'}.${extension}`
    await putPhoto(env.FOTOS, key, file)
    // Si la copia ligera falla, la foto ya quedó guardada: se usa la original y
    // el panel ofrece crear la copia después.
    await saveLightCopies(env, key, copies).catch(() => {})
    return R2_URL_PREFIX + key
  }

  // Sin R2: a GitHub, como antes. Se arma en bloques de 32 KB en vez de letra
  // por letra: con fotos grandes gastaba mucho tiempo de CPU del Worker.
  let binary = ''
  const bytes = new Uint8Array(await file.arrayBuffer())
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return uploadToGithub(env, { filename: file.name, dataUrl: `data:${file.type};base64,${btoa(binary)}` })
}

// Ruta que se guarda en la papelera de imágenes, o null si la foto no la
// subimos nosotros (ej. un placeholder o una URL externa pegada a mano).
export function imagePathFromUrl(env: Env, url: string): string | null {
  if (url.startsWith(R2_URL_PREFIX)) return R2_PATH_PREFIX + url.slice(R2_URL_PREFIX.length)
  return pathFromDownloadUrl(env, url)
}

export async function deleteImage(env: Env, path: string): Promise<void> {
  if (path.startsWith(R2_PATH_PREFIX)) {
    if (!env.FOTOS) throw new Error('El almacén de fotos (R2) no está configurado.')
    const key = path.slice(R2_PATH_PREFIX.length)
    await env.FOTOS.delete([key, ...LIGHT_WIDTHS.map((width) => lightKey(width, key))])
    return
  }
  await deleteFromGithub(env, path)
}
