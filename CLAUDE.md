# Contexto para trabajar en JB Tech Store

Lee todo antes de tocar nada. (Este repo es PÚBLICO: aquí nunca van contraseñas, claves ni cadenas de conexión.)

## Quién es el desarrollador y cómo hablarle
- Es desarrollador, trabaja solo desde Android con Termux. No tiene PC.
- Háblale en español, corto y sencillo, sin palabras técnicas de más. Primero haz o dile qué hacer; explica solo lo necesario.
- La clienta es **Yeilin**, la dueña de la tienda. Cuando te pida un texto para ella, escríbelo claro, sin abreviaturas (nada de "c/u"; escribe "cada una").

## El proyecto
- Tienda online **JB Tech Store**: productos tecnológicos (covers, cargadores, audífonos...) en República Dominicana. No cobra con tarjeta: el cliente hace el pedido y se coordina por WhatsApp.
- Stack: React + **TanStack Start** en **Cloudflare Workers**, base de datos **Neon Postgres** (drizzle-orm con driver `neon-http`, sin transacciones interactivas), las fotos nuevas se guardan en **Cloudflare R2** (bucket `jb-tech-store-fotos`, binding `FOTOS`) y se sirven desde `/fotos/<nombre>` (`src/lib/fotos.ts` y `src/routes/fotos/$.ts`). Las fotos viejas siguen en el repo de GitHub (`public/uploads`, servidas desde raw.githubusercontent.com) y funcionan igual. Si el Worker no tuviera R2, la subida vuelve sola a GitHub.
- **Todo el dinero se guarda en centavos** (RD$350 = 35000).
- Archivos principales:
  - `src/lib/store.ts`: todas las funciones del servidor (pedidos, productos, compras/lotes FIFO, Finanzas, notificaciones).
  - `src/lib/inventario.ts`: existencias, lotes FIFO y cajas (dueña, reinversión, socios), calculados en memoria y guardados de una vez. Ver «Pedidos e inventario en un solo paso».
  - `src/lib/dinero.ts`: las cuentas de Finanzas y Socios (funciones puras). Las usan el panel y el servidor.
  - `src/lib/cajas.ts`: lee el dinero de cada caja en el servidor antes de guardar una compra.
  - `src/lib/variants.ts`: precio y cantidad por opción (lo usan la tienda, el panel y el servidor).
  - `src/lib/fotos.ts`: subir y borrar fotos (R2; GitHub como respaldo y para las fotos viejas).
  - `src/lib/push.ts`: notificaciones push (Web Push hecho a mano con WebCrypto, probado contra el ejemplo oficial del RFC 8291).
  - `src/components/AdminPanel.tsx`: todo el panel admin (aquí se calcula Finanzas).
  - `src/components/Storefront.tsx`: la tienda.
  - `db/schema.ts`: tablas. `db/migrations/*.sql`: solo de referencia.
  - `public/admin-sw.js`: service worker de la app "JB Admin". `public/admin.webmanifest`: manifest de la app.
- **Columnas nuevas en la base de datos:** se crean solas con `ensureSchema()` en `store.ts` (usa `ALTER TABLE ... IF NOT EXISTS`). Si agregas una columna, agrégala ahí también y sube el número del chequeo. No hace falta correr migraciones a mano en Neon.
- Antes de subir: `npm install` y `npm run build` (el build genera `src/routeTree.gen.ts`; después de eso `npx tsc --noEmit` también pasa). No subas `package-lock.json` (el repo no lo usa).

## ⚠️ MUY IMPORTANTE: qué cuenta está en uso
Hay dos cuentas. **La que funciona es la VIEJA.** La nueva (de Yeilin) está en pausa.

**En uso (trabaja aquí):**
- GitHub: `SRALEXANDERGADR/jb-tech-store`, rama `main`. Cada push a main hace que Cloudflare publique solo (1 a 3 minutos).
- Cloudflare Worker `jb-tech-store` en la cuenta vieja → `jb-tech-store.gadrnet.workers.dev`.
  - Secretos del Worker: `DATABASE_URL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `GITHUB_TOKEN` (y `RESEND_API_KEY` si se usa el correo).
  - En `wrangler.jsonc` están `GITHUB_REPO`, `GITHUB_BRANCH` (`main`) y `GITHUB_UPLOAD_PATH` (`public/uploads`). `GITHUB_REPO` tiene que ser `SRALEXANDERGADR/jb-tech-store` (de ahí se suben y borran las fotos). No lo cambies.
- Neon: proyecto "JB Tech Store" `cool-boat-36837022` (cuenta vieja). Ahí están los datos reales.

**El dominio jbtechstore.com (funciona y es el que se usa):**
- La tienda, el panel (jbtechstore.com/admin) y la app JB Admin se abren desde ahí.
- Está en la cuenta de Cloudflare de Yeilin, conectado como dominio personalizado a su Worker `jb-tech-store`. Ese Worker NO tiene la app: tiene un código "puente", puesto a mano con "Editar código" en el panel de Cloudflare, que reenvía todo a la cuenta vieja:
  ```js
  export default {
    async fetch(request) {
      const incoming = new URL(request.url)
      const target = new URL(incoming.pathname + incoming.search, 'https://jb-tech-store.gadrnet.workers.dev')
      return fetch(target.toString(), request)
    }
  }
  ```
- Por eso, todo lo que se sube a la cuenta vieja se ve también en jbtechstore.com.
- Se hizo con un puente porque Cloudflare no deja apuntar un dominio de una cuenta a un Worker de otra cuenta (da el Error 1014).

**En pausa (NO TOCAR):**
- GitHub `YeilinJavierBaez/jb-tech-store` y el Neon `rough-firefly-15636381` (una copia de los datos del 25 de septiembre).
- **Si se sube cualquier cosa al repo de Yeilin, Cloudflare reconstruye su Worker, borra el puente y jbtechstore.com se cae.** Nunca hagas push a ese repo.
- Se dejó así porque Yeilin ya tiene volantes y códigos QR impresos con el enlace viejo (`jb-tech-store.gadrnet.workers.dev`). Algún día se mudará todo a su cuenta; cuando llegue ese momento, habrá que copiar otra vez los datos a su Neon y revisar su secreto `DATABASE_URL` (ese Worker daba error 500, probablemente por esa variable mal pegada). No es para ahora.

## Lo que ya está hecho y funcionando
1. **Opciones con precio y cantidad propios** dentro de una misma tarjeta (ej. "Cover iPhone 12" con 10 diseños). Cada opción tiene su foto, su descripción, su precio (0 = usa el precio general) y su cantidad, si el producto tiene activado `optionStock` ("Cada opción tiene su propia cantidad").
   - Se guarda en `products.options` (nombres separados por coma), en `products.variant_images` (JSON con `option`, `image`, `description`, `price`, `stock` de cada opción) y en `products.option_stock`. Con cantidad por opción, `products.stock` es siempre la suma de las opciones.
   - En la tienda, si las opciones no valen igual, la tarjeta dice "Desde RD$…"; las opciones agotadas salen tachadas.
2. **Compras por lotes (FIFO):** cada "Reponer" crea un lote con su costo (tabla `purchases`, columna `option` = de qué opción es; '' = sin opción). Al vender, sale primero del lote más viejo con unidades. Una venta de una opción solo sale de los lotes de esa opción o de los lotes "Sin opción", nunca de los de otra opción. En Productos → "Compras" se ve "Se vende ahora" / "En espera". Los lotes "Sin opción" se pueden "Repartir entre opciones".
3. **Pedidos:** cada línea guarda `cost` (costo por unidad) y `option`. Los pedidos viejos no tienen `option`: se saca del nombre ("Producto — opción"). En el panel se ve "Costó X cada una · ganancia Y". Cancelar un pedido devuelve las unidades a su opción y a su lote; reactivarlo las vuelve a sacar.
4. **La tienda pública no manda el costo** ni la configuración privada (capital, % de reinversión, claves).
5. **App "JB Admin" con notificaciones:** el panel se instala como app (el botón "Instalar app" solo sale después de entrar con la contraseña). Cada pedido nuevo de un cliente manda una notificación push con el punto en el ícono. Tabla `push_subscriptions`. Las claves VAPID se crean solas y se guardan en la tabla `content` (key `vapidKeys`); nunca se mandan al navegador.
   - El service worker tiene alcance `/admin`. El manifest de la tienda (`/site.webmanifest`) va solo en la página de inicio, y el de la app solo se agrega con la sesión abierta.
   - El manifest de la app (`public/admin.webmanifest`) tiene `scope: "/"` (y `start_url`/`id` en `/admin`): así, si dentro de la app se abre la tienda (al cerrar sesión o tocar "Ver la tienda"), no sale la barra blanca con la dirección y la X. El dueño lo quiere así: la tienda se abre DENTRO de la app, sin barra. Efecto aceptado: en el aparato donde esté instalada JB Admin, los enlaces de la tienda de ese mismo dominio pueden abrirse dentro de la app.
   - Cada pedido nuevo también manda un correo con Resend, si en "Textos" hay un correo para avisos (`notificationEmail`).
   - Si falla la activación, el panel muestra el código de error que respondió Google.
6. **Panel admin simplificado:** menú en cuadritos en el teléfono (Inicio, Productos, Pedidos, Finanzas, Socios, Clientes, Textos, Papelera). Finanzas tiene 5 números grandes y el detalle en secciones que se abren. Crear un producto nuevo abre "Reponer" enseguida, porque un producto nuevo siempre empieza en 0.
7. **Portada para compartir:** `public/og-cover.png` y las etiquetas `og:` en `src/routes/__root.tsx` apuntan a jbtechstore.com.
8. **"Dinero para reinvertir" como dinero propio de la dueña** (ver Finanzas abajo).
9. **Papelera de pedidos devuelve las unidades:** mandar un pedido (no cancelado) a la papelera devuelve sus unidades al inventario y a su lote/caja, igual que cancelarlo (`releaseOrderStock`); restaurarlo las vuelve a sacar si todavía hay (`retakeOrderStock`, recalcula costo y caja). Un pedido cancelado ya las devolvió y no toca el stock. Antes no las devolvía y el stock quedaba más bajo de lo real (Yeilin lo reportó).
10. **Mis pedidos (en la tienda):** cada pedido nuevo guarda una clave secreta (`orders.access_token`, columna creada en `ensureSchema`). El teléfono del cliente guarda número + clave (`localStorage` `jb-mis-pedidos`) y sus datos para no escribirlos otra vez (`jb-cliente`). En «Mis pedidos» (botón arriba, en el menú y en la barra de abajo; sale cuando ya hay pedidos) ve el estado con pasos (Recibido → Confirmado → Preparando → En camino → Entregado). Mientras esté «Pendiente» y sin pagar puede **Corregir pedido** (se cancela y sus productos vuelven al carrito para cambiarlo y enviarlo otra vez) o **Cancelar pedido** (`getMyOrders`, `cancelMyOrder` en `store.ts`; avisa con push y deja nota en el pedido). Al cliente nunca se le manda el costo. Los pedidos de antes de esto no tienen clave y no salen ahí.
11. **El dinero se muestra como `RD$1,250`** con una función propia (`money`), no con el formato del navegador, que ponía «DOP» en Android. La tarjeta «Ganancia» de Finanzas dice cómo se reparte (para reinvertir, para los socios y para ti); las tres partes suman la ganancia.
12. **Compartir un artículo:** cada tarjeta tiene un botón redondo de compartir (arriba a la derecha de la foto) y la ficha tiene «Compartir este artículo». Comparte el enlace `/p/<id>` (`src/routes/p.$id.tsx`), que abre la tienda con la ficha de ese artículo ya abierta y, al pegarlo en WhatsApp o Facebook, sale con la foto, el nombre y el precio del artículo (etiquetas `og:`). En el teléfono abre el menú de compartir del sistema; si no hay, copia el enlace. El tamaño de imagen de la portada (`og:image:width/height`) está en `index.tsx`, no en `__root.tsx`, para no aplicárselo a las fotos de los artículos.

13. **Garantía:** cada producto tiene `products.warranty` (texto, ej. «30 días»; '' = sin garantía; columna creada en `ensureSchema`). En el formulario del producto hay botones rápidos (Sin garantía, 7 días, 15 días, 30 días, 3 meses, 6 meses, 1 año). Al vender (tienda o «Registrar venta») se copia a la línea del pedido (`items[].warranty`) y en «Editar pedido» se puede cambiar por línea. La ficha de la tienda y «Mis pedidos» la muestran. Las condiciones van en Textos → «Factura y garantía» (`warrantyTerms`) y salen en la factura solo si algún producto tiene garantía. La factura calcula hasta cuándo vale (`warrantyUntil` en `src/lib/invoiceImage.ts`: entiende días, semanas, meses y años).
14. **Factura en imagen para WhatsApp:** el botón «Compartir factura» del pedido manda un PNG (no PDF) con los colores de la tienda, el logo, los productos con su garantía, el total y las condiciones (`src/lib/invoiceImage.ts`, dibujado con canvas en el navegador). Si el aparato no puede compartir archivos, lo descarga. «Descargar factura» sigue siendo el PDF (también con la garantía).

15. **Pedidos sin pagar arriba y en rojo** (lo pidió Yeilin para no olvidar quién le debe): en Pedidos, los que no están «Pagado» (y no están cancelados) salen primero, con borde rojo y la etiqueta «Sin pagar · debe RD$…» (`isUnpaid` en `AdminPanel.tsx`). Arriba de la lista dice cuánto se debe en total. Al marcarlo «Pagado» vuelve a su lugar normal.
16. **«Le toca a [socio]» baja con los pagos:** en Socios esa tarjeta muestra lo que todavía se le debe de su ganancia (`leQueda = parteSocio − pagado`, nunca menos de 0) y abajo «Ganó X · ya se le entregó Y». «Su dinero ahora» no cambió.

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

## Otros detalles
- La sesión del admin dura 12 horas (`SESSION_HOURS` en `src/lib/auth.ts`). Se le ofreció al dueño subirla a 30 días para la app; no ha decidido. No lo cambies sin preguntar.
- `src/routes/__root.tsx` tiene un `errorComponent` que muestra "No pudimos cargar la tienda" y esconde el error real. Si algo falla, busca el error en los logs de Cloudflare, no en la pantalla.
- En el pie de la tienda está el crédito "GADR Net | gadrnet.com" (la marca del desarrollador). Se queda.
- **Pendiente para Yeilin:** los covers que registró el 25 de septiembre quedaron con compras "Sin opción". En cada tarjeta tiene que ir a "Editar", marcar "Cada opción tiene su propia cantidad" y poner cuántas hay de cada una. Después, en "Compras", tocar "Repartir entre opciones" para decir cuáles costaron 26 y cuáles 130.
- Si no puedes subir a GitHub, prepara el cambio como un parche (`git diff`) y dale los comandos para Termux. Él lo aplica en `~/jb-tech-store` con el remoto apuntando a `https://github.com/SRALEXANDERGADR/jb-tech-store.git`.
- La tienda se usa de verdad todos los días: antes de subir, revisa que no se rompan pedidos, stock ni Finanzas.

## Comandos para publicar (Termux)
- Sube tus cambios a la rama que te indique la sesión (`claude/…`), nunca directo a `main`.
- Al terminar, dale al desarrollador este comando completo, con el nombre real de la rama:
  ```
  cd ~/jb-tech-store && git fetch origin && git checkout main && git pull origin main && git merge --no-edit origin/<rama> && git push origin main
  ```
  (La carpeta en Termux se llama como el repositorio; si no existe, primero `git clone https://github.com/SRALEXANDERGADR/jb-tech-store.git ~/jb-tech-store`.)
- Cada push a `main` hace que Cloudflare publique solo (1 a 3 minutos) en https://jbtechstore.com (y jb-tech-store.gadrnet.workers.dev).
- Si no puedes subir a GitHub, prepara el cambio como parche (`git diff`) y dale los comandos para aplicarlo en `~/jb-tech-store`.
- Cuando termines algo importante, anótalo en este archivo para que la próxima sesión lo sepa sin leer el chat viejo.

## Rediseño de la tienda y del panel (publicado el 18 de diciembre de 2026)
Hecho en la rama `rediseno/identidad-2027` y unido a `main` con la autorización del dueño. Los cambios siguientes necesitan su propia autorización para publicarse.

**Para volver al diseño anterior:** la última versión de antes es el commit `4e92756`. El rediseño entró en un solo commit de unión, así que se deshace con `git revert -m 1 <ese commit>` y un push a `main`. La base de datos no cambió, así que no hay que tocar datos.

Solo cambió la parte visual (frontend). No se tocó `src/lib/store.ts`, la base de datos, la sesión ni ninguna cuenta de Finanzas o Socios. En `src/lib/invoiceImage.ts` solo cambiaron los colores y la letra de la factura.

- **Estilos:** `src/styles.css` (enlazado en `__root.tsx`) importa `base.css` y `store.css`. `admin.css` se enlaza aparte en `src/routes/admin.tsx`, para que el cliente no descargue los estilos del panel. `src/styles/base.css` tiene la identidad (colores, letra, botones, campos, hojas, avisos); `store.css` es la tienda y `admin.css` es el panel. Los colores y tamaños son variables (`--tinta`, `--azul`, `--oferta`, `--t-15`, `--r-14`…): usa esas, no escribas colores nuevos.
- **Identidad:** fondo claro para la mercancía y bandas oscuras «tinta» (`#0a1020`) para la marca (encabezado, portada, pie, menú del panel). Un solo azul (`#1f5eff`) para todo lo que se toca. El amarillo (`#ffb81f`) es solo para ofertas. El verde es solo WhatsApp y «listo». El rojo es solo para borrar o avisar de un problema. Los títulos de marca van inclinados como las letras del logo.
- **Letra:** Mona Sans, servida desde `public/fonts` (licencia libre OFL, el archivo de la licencia está ahí). Ya no se usa Google Fonts. La cursiva (`jb-cursiva-800.woff2`) es una versión fija y ligera, solo para títulos de marca.
- **Logo ligero:** `public/logo-96.webp` y `logo-192.webp` (la tienda y el panel usan estos). `logo.png` se queda para la factura y el recibo en imagen.
- **Piezas compartidas** (`src/components/ui.tsx`): `Layer` (hojas, paneles y diálogos con foco y Escape), `useConfirm()` (pregunta antes de borrar; reemplaza a `window.confirm`), `useToast()` (avisos), `Stepper` (cantidad) y `money`.
- **Foto y opción van juntas:** `buildGallery`, `galleryIndexFor` y `firstGalleryIndex` están en `src/lib/variants.ts`. Si la foto general es la de una opción (el cover Mostaza), queda a nombre de esa opción; sin eso, escogerla no movía la foto. La foto en grande (`.viewer-slide`) necesita su `grid-template` con `minmax(0, 1fr)` o sale cortada en laptops.
- **Tienda:** `src/components/Storefront.tsx` conserva toda la lógica (carrito, pedido, Mis pedidos). Las piezas están en `src/components/store/` (`ProductCard`, `ProductSheet` = ficha, `Gallery`, `Checkout` = carrito + datos + confirmación + recibo, `MyOrders`, `Search`, `Rail`, `shared.ts`). Nuevo para el cliente: buscador con resultados al escribir, ordenar por precio, filtro «solo disponibles», «Ver más» de 12 en 12, fotos a pantalla completa, sección «Así se compra aquí» y preguntas frecuentes (escritas en `Storefront.tsx` con lo que el sistema ya hace; no son editables todavía).
- **Panel:** `src/components/AdminPanel.tsx` arma las pantallas; cada una está en `src/components/admin/` (`Inicio`, `Pedidos`, `Productos`, `Finanzas`, `Socios`, `Clientes`, `Textos`, `Papelera`, `Formularios`, `FormProducto`, `AppAvisos`). **Las cuentas siguen igual y ahora viven en `src/components/admin/cuentas.ts`** (antes estaban dentro de `AdminPanel.tsx`); el estado y las acciones están en `usePanel.tsx`; las gráficas (`graficas.tsx`) están dibujadas a mano, sin librerías.
- **Clases de CSS:** lo de la tienda cuelga de `.store` o lleva prefijo (`pd-`, `cart-`, `mo-`, `sr-`, `st-`, `pcard`); lo del panel cuelga de `.admin` o lleva `adm-`. Así no chocan.
- **Prueba local con datos inventados** (no toca Neon ni R2): `node demo/iniciar.mjs` desde la carpeta del proyecto. Tienda en `http://127.0.0.1:3100`, panel en `/admin`. La clave inventada del panel queda en `demo/wrangler.jsonc` (se crea sola y no se sube al repo). Con `--reiniciar` borra y vuelve a crear los datos de prueba. Compila primero y enseña lo mismo que se publicaría; con `--desarrollo` recarga la página con cada cambio del código. Necesita `npm install` dentro de `demo/` la primera vez.
- **Segunda etapa (18 de diciembre de 2026).** La primera entrega quedó marcada con la etiqueta local `rediseno-etapa-1`.
  - **Apariencia clara, oscura y automática** (`src/components/tema.tsx`): clara si no se ha elegido nada; se recuerda en `localStorage` (`jb-apariencia`). `TEMA_SCRIPT` va en el `<head>` para que no haya destello. Los colores oscuros están en `base.css`, en `:root[data-tema='oscuro']`: si agregas un color, ponlo en los dos modos.
  - **Botón «atrás»** (`src/components/atras.ts`): cierra la foto, la ficha o la ventana de arriba antes de salir. Se importa en la primera línea de `src/router.tsx` y tiene que seguir ahí, antes de crear el enrutador.
  - **Teclado del teléfono:** `Layer` se encoge hasta donde empieza el teclado, para que no tape el campo ni el botón de abajo.
  - **Tienda:** `store/Foto.tsx` (dibujo de la categoría si el producto no tiene foto o la foto falla) y `store/vista.ts` (recuerda búsqueda, filtros y posición del catálogo). Los errores del formulario del pedido salen debajo de cada campo, en español.
  - **Finanzas y Socios:** cada número dice qué es y tiene «De dónde sale» (`Desglose` en `piezas.tsx`). Solo enseñan lo que calcula `cuentas.ts`, que no cambió.
- **Tercera ronda (18 de diciembre de 2026), correcciones de la revisión del dueño.**
  - **El crédito «GADR Net | gadrnet.com» es la insignia original de la marca del desarrollador y no se rediseña:** mismo texto, logo, colores, medidas y letra que en la tienda publicada, arriba del ©. Usa su propia letra (`public/fonts/inter-gadr.woff2`, Inter recortada a esas palabras; si cambia el texto hay que recortarla otra vez).
  - **Animaciones de entrada:** `src/components/store/aparecer.ts` anima productos, títulos y textos al llegar a la pantalla (atributo `data-espera` mientras esperan); lo que se ve al abrir se anima en `store.css`. Si agregas una sección nueva, añade su selector a `GRUPOS`. Con «reducir movimiento» no se anima nada.
  - **Fotos no cuadradas:** `Foto` con `relleno` estira los bordes de la foto hasta llenar el cuadro, sin recortar el producto. Las de fondo blanco o transparente no llevan relleno, porque ya se funden con el cuadro. Se usa en las tarjetas y en la galería de la ficha.
  - **Pruebas:** con la prueba local encendida, `node demo/probar.mjs` ejecuta todas y enseña el resultado de cada una (también en `demo/resultados.txt`). Se puede pedir un solo grupo: `tienda`, `detalles`, `atras`, `panel`, `teclado` o `app`. Usa Edge, Chrome o Brave ya instalado.
  - **Error 500 suelto al editar:** lo da el servidor con `--desarrollo` mientras se recarga («createStartHandler is not a function»). No pasa en la versión compilada.
- **Ajustes finales (18 de diciembre de 2026).** La versión anterior a ellos quedó en la etiqueta local `rediseno-etapa-3`. Todo está en `src/lib/textosTienda.ts`.
  - **Garantía:** los textos generales dicen que la garantía comercial puede variar según el producto. La ficha muestra la duración registrada o «Consulta con nosotros las condiciones de garantía de este artículo». Nunca escribas que un artículo «no tiene garantía»: la Ley 358-05 (artículos 63 a 73 y 83) reconoce una garantía legal que no depende de la tienda, y son nulas las cláusulas que la limiten.
  - `textosAlDia()` cambia al mostrarlos dos textos de fábrica (`heroDescription` y `benefit1Text`) solo si siguen letra por letra como antes; no toca la base de datos. Quedan guardados cuando la dueña guarde «Textos».
  - **Facebook:** `enlaceFacebook()` solo acepta la dirección de una página o su nombre de usuario. Si lo escrito no sirve (hoy en la tienda real dice «JB TECH STORE»), el botón no sale y el panel avisa en Textos → «Contacto y redes». Falta que la dueña dé el enlace real: no inventarlo.
- **El menú hamburguesa sale en todos los tamaños, también en computadora.** La tienda no enseña ninguna entrada al panel, por decisión del dueño: solo se entra escribiendo `/admin` (o con la app JB Admin). No vuelvas a poner ese enlace. Los enlaces del encabezado (Tienda, Ofertas…) salen desde 1200 px.
- **Ideas que quedaron como propuesta** (piden tocar lógica o servidor): preguntas frecuentes editables desde «Textos».

## Pedidos e inventario en un solo paso (diciembre de 2026, rama `arreglos/seguridad-y-pedidos`)
Las cuentas no cambiaron: se repitieron 896 operaciones al azar en la versión anterior y en esta, y la base quedó idéntica después de cada una.

- **Todo lo que mueve existencias pasa por `saveTogether()`** (`src/lib/inventario.ts`): pedidos, ventas, cancelar, papelera, editar, reponer, repartir lotes y guardar producto. Lee lo que hace falta, calcula en memoria y guarda todo en un solo `db.batch`, que es una transacción. Si alguien cambió lo mismo mientras tanto, no guarda nada y vuelve a calcular. **No escribas existencias, lotes ni pedidos con `db.update` sueltos:** se descuadran cuando dos personas hacen algo a la vez.
- `consumeFifoCost` y `returnToFifo` ya no existen: ahora son `takeStock` y `returnStock`, y trabajan sobre el inventario leído, no sobre la base.
- Un pedido hace 3 consultas, lleve los artículos que lleve (el plan gratis de Cloudflare permite 50 por visita).
- El teléfono del cliente manda una clave por envío (`newOrderToken`): si se va la señal y toca «Enviar pedido» otra vez, queda un solo pedido.
- Al guardar un producto solo cambian las cantidades que se tocaron en el formulario (`seen`): si entró un pedido mientras estaba abierto, se respeta.
- **Límites** (`src/lib/limites.ts`): 6 pedidos por teléfono y 30 en total cada 10 minutos, y 10 intentos de contraseña cada 15 minutos. El aparato desde el que ya se entró al panel tiene su propia cuenta. Por el puente de jbtechstore.com todos los visitantes llegan con la misma dirección IP, así que limitar por IP bloquearía a todos. Los intentos se guardan en `content` con la clave `acceso:…`; nunca se mandan al navegador.
- **`src/start.ts`:** direcciones de la tienda desde las que se aceptan pedidos, cabeceras y mensajes de error. **Si la tienda estrena otro dominio, hay que añadirlo en `STORE_ORIGINS`** o los teléfonos viejos no podrán pedir.
- Un aviso para la pantalla se lanza con `throw new Error('…')` normal. Cualquier otro tipo de error sale como un mensaje general y el detalle queda en los registros de Cloudflare.
- **Copias ligeras de las fotos** (`src/lib/fotos.ts`, `src/lib/ancho.ts`): cada foto de R2 tiene una copia de 640 px (tarjetas) y otra de 1280 px (ficha) en `mini/`, que se piden con `/fotos/<nombre>?ancho=640`. Las hace el navegador del panel al subir la foto. La original no se toca y es la que sale al ampliar. Para las fotos de antes, Productos enseña un aviso con el botón «Crear copias ligeras»: se toca una sola vez.
- `public/_headers`: los archivos de la tienda se guardan en el teléfono del cliente entre visitas.

## Instalar la tienda como app (rama `arreglos/instalar-app`)
- El menú de la tienda tiene **«Instalar la app»** (`src/components/instalar.tsx`). Si el navegador ofrece su ventana de instalar, la abre; si no, enseña los pasos de ese teléfono y navegador (iPhone con Safari o Chrome, Android, Samsung Internet, computadora, y abierto dentro de Instagram o Facebook). No sale si ya se abrió como app. El panel usa los mismos pasos en «App y avisos de pedidos».
- **En iPhone ninguna página puede instalarse con un botón:** siempre es Compartir y «Agregar a Inicio». Los nombres de las opciones salen de las páginas de ayuda de Apple, Google y Microsoft en español; si cambian, se corrigen en `pasosDelAparato()`.
- En un aparato con JB Admin instalada, Chrome puede no ofrecer instalar la tienda, porque la app del panel abarca todo el sitio (`scope: "/"`, decisión del dueño; ver el punto 5).
- En Chrome de iPhone la opción sale en Compartir (junto a la dirección), no en los tres puntos, y la pone el propio iPhone para cualquier página: la tienda no puede ni activarla ni quitarla.
- Pruebas: `node demo/probar.mjs instalar`.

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
