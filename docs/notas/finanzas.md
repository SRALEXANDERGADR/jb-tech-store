# Finanzas, Socios y compras con varias cajas

Lee esto antes de tocar dinero, compras, lotes, gastos, retiros, socios o el porcentaje de reinversión. **La última sección es la más nueva: donde no coincida con las de arriba, vale la última.**

## Finanzas: el dinero para reinvertir es de la dueña
La dueña lo explicó así: el dinero de reinvertir **es suyo, no del negocio**. Es como su cartera:
> "Si tengo 100 míos de mi cartera y compro un cargador, cuando lo venda en 200, los 100 de la cartera vuelven a su lugar y los otros 100 son míos limpios, no pasan por el negocio."

Cómo está hecho:
- `purchases.fund` (`'capital'` o `'reinversion'`, por defecto `'capital'`): con qué dinero se pagó cada lote. En "Reponer" se elige "¿Con qué dinero?" (Dinero del negocio / Dinero para reinvertir), mostrando el saldo de cada uno y cuánto queda después. `splitPurchase` copia el `fund` del lote original. En la lista de compras, los lotes de reinversión llevan la etiqueta "Reinversión".
- Al vender, `consumeFifoCost`/`takeStock` devuelven `{ cost, reinv, reinvQty }`. Cada línea del pedido guarda `reinvCost` (lo que costaron EN TOTAL las unidades de lotes de reinversión, en centavos) y `reinvQty` (cuántas unidades). Solo se guardan si hay alguna. Aplica a `createOrder`, `recordManualSale` y a reactivar un pedido en `updateOrderStatus`.
- Cancelar un pedido devuelve las `reinvQty` unidades a lotes de reinversión y las demás a lotes del negocio (`returnToFifo`).
- Editar pedido (`updateOrder`): el costo NO se toma del navegador. Se calcula por producto+opción desde el pedido anterior (unidades, costo total, `reinvCost`, `reinvQty`). Si bajan las unidades, todo baja en proporción (`shrinkPool`) y las que salen vuelven a su caja. Si suben, se suma lo que devuelve `takeStock`. Después se reparte entre las líneas (`splitByWeight`).
- Cuentas en `AdminPanel.tsx` (solo pedidos "Pagado" que no estén "Cancelado"; el descuento del pedido se reparte en proporción al precio de cada línea):
  - `ganancia = ingresos − costo de lo vendido`
  - `ventasReinv` = lo que se cobró por las unidades de lotes de reinversión; `recuperadoReinv` = suma de `reinvCost`
  - `gananciaPropia = ventasReinv − recuperadoReinv` → 100% de la dueña, va directo a "Puedes retirar" (no se reparte)
  - `gananciaNegocio = ganancia − gananciaPropia` → solo esta se reparte: `reinversion` = `reinvestPercent`% (70% por defecto) y `paraTi` = el resto
  - `gastadoReinv` = compras con `fund = 'reinversion'`; `gastadoCapital` = las demás
  - **Dinero del negocio** = capitalInicial − gastadoCapital + (costo de lo vendido − recuperadoReinv) − gastos del negocio
  - **Dinero para reinvertir** = reinversion − gastadoReinv + recuperadoReinv
  - **Puedes retirar** = paraTi + gananciaPropia + parteDuenaSocios − gastos personales. Es «lo tuyo» + «tu parte con los socios» (lo que queda de «Te toca a ti»); la tarjeta lo muestra así.
  - Las tres cajas juntas siempre suman: capital inicial − compras + ventas − gastos.
  - Si se borra un lote de reinversión, su dinero vuelve solo a "Para reinvertir" (baja su `totalCost`).
- Los lotes y pedidos de antes quedaron como `capital` y sin `reinvCost`, así que sus números no cambiaron.

## Socios (personas que ponen dinero para comprar mercancía)
Lo pidió Yeilin: "Maria capital 5,000, ventas 10,000: 5 son el capital y los otros 5 son ganancia, eso se divide entre dos". Su dinero no se mezcla con el del negocio.
- Tabla `partners` (`name`, `capital` = lo que invirtió, `percent` = % de la ganancia para el socio, 50 por defecto, `active`). Tienen su propio cuadrito en el menú del panel: "Socios" (ahí se crean, editan y quitan; también "Comprar con su dinero" y "Registrar pago"). Quitar un socio con historial solo lo oculta (`active = false`).
- En "Reponer", cada socio activo sale como otra opción de dinero: el lote queda con `purchases.fund = 'socio'` y `purchases.partner_id`.
- Cada línea de pedido guarda `partnerShares: [{ partnerId, qty, cost }]` (como `reinvQty`/`reinvCost`, pero por socio; `cost` es el TOTAL). En `store.ts` todas las cajas se manejan juntas con `Share` (`'reinversion'` o `'socio:<id>'`): `consumeFifoCost`, `returnToFifo`, `shrinkPool`, `withShares`, `lineShares`. Cancelar/reactivar/editar un pedido devuelve cada unidad a su caja.
- Pagos al socio: `expenses.type = 'socio'` con `expenses.partner_id` ("Registrar pago a …").
- **Retiros personales y la parte de Yeilin con los socios** (regla acordada con Yeilin; ojo: «socios» para ella es SU parte, «Te toca a ti», no el dinero del socio): «Puedes retirar» = lo suyo + su parte con los socios. Al registrar un «Gasto o retiro personal», primero sale de lo suyo; si no alcanza, lo que falta sale de su parte con un socio y se resta en Socios («Te toca a ti» baja y dice «Ganaste X · ya sacaste Y»). El dinero del socio («Su dinero ahora») nunca se toca. Si pide más de lo que hay en «Puedes retirar», el panel no deja guardar y dice cuánto falta. Se guarda en el mismo gasto: `expenses.partner_id` + `expenses.partner_amount` (centavos; columna creada en `ensureSchema`). Borrar el gasto devuelve todo. Ejemplo: lo suyo 1,350 + su parte 1,350 = 2,700; saca 500 → 850 y 1,350; saca 2,000 → 0 y 700; pide 3,000 → no deja (faltan 300).
- Retiros de antes de esa regla: si lo suyo quedó en negativo (ya usaron su parte con el socio sin anotarlo), Finanzas muestra «Restarlo en Socios» (`coverWithdrawalsWithPartner` en `store.ts`), que anota esa parte en los retiros personales más nuevos.
- Cuentas por socio (en `AdminPanel.tsx`): `ganancia = ventas de su mercancía − recuperado`; `parteSocio = ganancia × percent`; el resto (`parteDuena`) va directo a "Puedes retirar" (no se reparte 70/30). **Su dinero ahora** = capital − compras con su dinero + recuperado + parteSocio − pagado (los retiros de Yeilin no lo tocan). La ganancia de socios NO entra en `gananciaNegocio`, y lo recuperado NO vuelve al dinero del negocio.

## Compras con varias cajas, ganancia a capital y % de reinversión (rama `claude/project-thread-37vjcx`, publicada el 23 de diciembre de 2026 con autorización del dueño)
**Para volver atrás:** la versión anterior es `6912994`. Esto entró en un solo commit de unión: se deshace con `git revert -m 1 <ese commit>` y un push a `main`. Al arrancar, esta versión añadió cuatro columnas (`purchases.request_key`, `purchases.funding`, `expenses.to_capital`, `orders.reinvest_percent`); la versión anterior las ignora. Respaldo de la base justo antes de publicar: rama `respaldo-antes-finanzas-cajas-20261223` del proyecto de Neon (no se borra sola). El saldo negativo del dinero del negocio de ese día viene de una compra del 19-dic pagada con una sola transferencia; Yeilin no sabe el reparto y se dejó como estaba.
Pruebas: `node demo/probar.mjs cuentas` (operaciones al azar, sin navegador) y `node demo/probar.mjs finanzas` (por pantalla; guarda aparte los datos de la prueba local y los devuelve al terminar). Donde esta sección y las de Finanzas o Socios de arriba no coincidan, vale esta.

- **Las cuentas están en `src/lib/dinero.ts`** (`calcularDinero`). `cuentas.ts` las usa para el panel y `cajas.ts` para el servidor. Si cambia una fórmula, se cambia ahí una sola vez.
- **Cajas** (`Caja` en `dinero.ts`): `capital` (negocio), `reinversion`, `retirar` (lo de la dueña en «Puedes retirar»), `socio:<id>` (capital del socio) y `ganancia:<id>` (lo que se le debe de su ganancia). El capital y la ganancia de un socio son dos cajas distintas; las dos juntas son «Su dinero ahora».
- **Pagar con varios dineros:** en «Reponer» se escribe cuánto sale de cada uno, también para una sola unidad. El lote queda con `fund = 'mixto'` y `purchases.funding = [{ fund, amount, left }]` (lo que puso cada caja y lo que falta por vender). Con una sola caja se guarda como siempre y `funding` queda vacío.
- **Cada venta guarda sus orígenes** (`items[].sources`: lote, unidades y cuánto había puesto cada caja). Al cancelar, corregir o borrar, cada peso vuelve a su lote y a su caja. `Share`, `shrinkPool` y `withShares` ya no existen: ahora son `lineSources`, `removeUnits`, `dealSources` y `withSources`. `reinvQty`, `reinvCost` y `partnerShares` se siguen escribiendo, pero si hay `sources`, manda `sources`. El costo exacto de una línea es `costoDeLinea(item)`, no `cost × quantity`.
- **Ganancia de una compra repartida (confirmada por Yeilin el 23-dic-2026):** se divide en proporción a lo que puso cada caja y cada parte sigue la regla de esa caja: negocio → % de reinversión; reinvertir y «Puedes retirar» → 100% de la dueña; capital o ganancia del socio → se divide según el % del socio. Ejemplo aceptado por ella: compra de RD$2,000 (1,500 suyos para reinvertir y 500 del socio, que se lleva el 50%) vendida en RD$3,000: cada uno recupera lo que puso, ella gana RD$875 y el socio RD$125. Está en un solo sitio: `cajasDeLinea`.
- Las compras de antes con dinero de un socio podían gastar también su ganancia. Socios lo explica (`adelantado`) y no deja gastarla otra vez.
- **Ninguna compra, gasto, retiro o pago puede dejar una caja en negativo,** ni bajar el capital inicial o lo que invirtió un socio por debajo de lo ya usado. El botón se apaga y, además, el servidor comprueba el saldo al guardar. Cancelar una venta sí se permite siempre. Antes solo salía un aviso. Una caja que ya esté en negativo no puede comprar hasta que vuelva a tener dinero.
- **Clave de cada compra** (`purchases.request_key`): repetir el envío no la registra dos veces.
- **Pasar la ganancia de un socio a su capital** (`capitalizePartnerProfit`): sube `partners.capital` y anota un gasto `socio` con `expenses.to_capital = true`, las dos cosas juntas. No es dinero entregado: Socios lo dice aparte. Borrar ese movimiento en Gastos vuelve a bajar el capital.
- **Cambiar el % que se reinvierte** (`saveFinanceSettings`): los pedidos ya pagados se marcan con el % que tenían (`orders.reinvest_percent`; vacío = el actual). Lo ganado antes no se mueve, ni al cancelar o corregir después una de esas ventas. Un pedido viejo que se paga después del cambio entra con el % nuevo. Los cambios de % hechos antes de publicar esto no se reconstruyen.
- `saveContent` («Textos») ignora `capitalInicial` y `reinvestPercent`: solo se cambian en Finanzas.
- `saveTogether` acepta `locks` y `checks`. Para lo que dependa del saldo de una caja, usa `candadoDinero()` y `sigueIgual`.
