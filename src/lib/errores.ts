/** Texto de un error para la pantalla. Cuando se va la conexión, el navegador
 * da el aviso en inglés («Failed to fetch»): aquí sale en español. */
export function errorText(caught: unknown, fallback: string): string {
  if (!(caught instanceof Error) || !caught.message) return fallback
  if (caught instanceof TypeError && /fetch|load failed|network/i.test(caught.message)) return 'No hay conexión con la tienda. Revisa tu internet y toca otra vez.'
  return caught.message
}
