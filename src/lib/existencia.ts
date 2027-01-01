// Comprobaciones pequeñas que usan el panel y el servidor. Sin dependencias.

type Producto = { id: number; stock: number; options: string; optionStock: boolean; variantImages: Array<{ option: string; stock?: number }> | null }
type Lote = { id: number; productId: number; option: string; remainingQuantity: number; unitCost: number; createdAt: Date | string }

/** Lo que costó la mercancía que de verdad hay. Si bajas a mano la existencia, quitas una opción o borras del todo un
 * producto, sus compras siguen anotadas con unidades que ya no están: esas no cuentan. Se descuentan de la compra más
 * nueva, porque las viejas son las que salen primero al vender. `products` lleva también los de la papelera. */
export function mercanciaEnExistencia(products: Producto[], purchases: Lote[]) {
  const porId = new Map(products.map((product) => [product.id, product]))
  const lotes = new Map<number, Lote[]>()
  for (const lote of purchases) if (lote.remainingQuantity > 0) lotes.set(lote.productId, [...(lotes.get(lote.productId) ?? []), lote])
  let total = 0
  for (const [id, suyos] of lotes) {
    const product = porId.get(id)
    if (!product) continue
    const nuevas = [...suyos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id - a.id)
    const contar = (lista: Lote[], hay: number) => {
      let sobran = Math.max(0, lista.reduce((suma, lote) => suma + lote.remainingQuantity, 0) - Math.max(0, hay))
      for (const lote of lista) {
        const fuera = Math.min(sobran, lote.remainingQuantity)
        sobran -= fuera
        total += (lote.remainingQuantity - fuera) * lote.unitCost
      }
    }
    // Con cantidad por opción, cada una responde por sus compras. Si queda alguna compra de antes, sin opción, se mira todo junto.
    if (product.optionStock && nuevas.every((lote) => lote.option)) {
      for (const option of new Set(nuevas.map((lote) => lote.option))) contar(nuevas.filter((lote) => lote.option === option), (product.variantImages ?? []).find((entry) => entry.option === option)?.stock ?? 0)
    } else contar(nuevas, product.stock)
  }
  return total
}

type Pedido = { customerName: string; email: string; phone: string; address: string; notes: string; discount: number; total: number; items: Array<{ id: number; option?: string; price: number; quantity: number }> }
/** El pedido tal como estaba al abrir «Editar»: si al guardar ya es otro, alguien lo cambió mientras tanto. */
export const comoEstaba = (pedido: Pedido) => JSON.stringify([pedido.customerName, pedido.email, pedido.phone, pedido.address, pedido.notes, pedido.discount ?? 0, pedido.total, pedido.items.map((item) => [item.id, item.option ?? '', item.price, item.quantity])])
