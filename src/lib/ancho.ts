/** Dirección de la copia ligera de una foto de la tienda: 640 px para las
 * tarjetas y 1280 px para la ficha (ver src/lib/fotos.ts). Las fotos de otro
 * sitio (o las viejas de GitHub) se quedan como están. */
export function lightPhoto(src: string, width: 640 | 1280) {
  return src.startsWith('/fotos/') && !src.includes('?') ? `${src}?ancho=${width}` : src
}
