// Datos inventados para la prueba local: productos, clientes, pedidos,
// compras, gastos y socios. Ningún nombre, teléfono ni cantidad es real.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { foto } from './dibujos.mjs'

const carpetaFotos = fileURLToPath(new URL('./.datos/fotos/', import.meta.url))
const RD = (pesos) => Math.round(pesos * 100)
const DIA = 24 * 60 * 60 * 1000
const AHORA = Date.now()
const hace = (dias, hora = 15) => { const d = new Date(AHORA - dias * DIA); d.setHours(hora, (dias * 17) % 60, 0, 0); return d.toISOString() }

// Fotos con fondo, sombra y proporciones como las que se toman con un teléfono
// (hechas en 3D para esta prueba: no son productos reales). La clave es el
// producto, o «producto|opción». Los demás productos usan un dibujo.
const carpetaPrueba = fileURLToPath(new URL('./fotos-prueba/', import.meta.url))
const CON_FOTO = {
  iphone12: 'telefono-4x3.jpg', 'iphone12|Negro': 'telefono-4x3.jpg',
  galaxya15: 'telefono-captura-9x20.jpg',
  cover13: 'cover-vertical-9x16.jpg', 'cover13|Azul marino': 'cover-azul-3x4.jpg', 'cover13|Vino': 'cover-vertical-9x16.jpg',
  buds: 'audifonos-1x1.jpg', budsgamer: 'audifonos-pequena.jpg',
  cablec: 'cable-panoramica-5x2.jpg',
  bocina: 'bocina-16x9.jpg', 'bocina|Rojo': 'bocina-16x9.jpg', 'bocina|Negro': 'bocina-oscura-3x4.jpg',
  reloj: 'reloj-recorte.webp', 'reloj|Negro': 'reloj-recorte.webp', relojdep: 'reloj-alto-2x5.jpg',
}

let numeroFoto = 0
function guardarFoto([tipo, color, opciones = {}], clave) {
  const archivo = CON_FOTO[clave]
  if (archivo) { copyFileSync(carpetaPrueba + archivo, carpetaFotos + archivo); return `/demo-fotos/${archivo}` }
  numeroFoto += 1
  const nombre = `${String(numeroFoto).padStart(3, '0')}-${tipo}-${color}.svg`
  writeFileSync(carpetaFotos + nombre, foto(tipo, color, opciones))
  return `/demo-fotos/${nombre}`
}

// caja: con qué dinero se compró ('capital', 'reinversion' o 'socio:1').
// sinFoto: el producto queda sin foto, para ver cómo se presenta.
// o: opciones [nombre, foto, unidades, precio propio (0 = el general)].
const PRODUCTOS = [
  { k: 'iphone12', n: 'iPhone 12 de 64 GB, usado en excelente estado', c: 'Teléfonos', d: 'Pantalla de 6.1 pulgadas, batería por encima del 85 % y cámara doble. Revisado y desbloqueado para cualquier compañía. Incluye cable de carga.', p: 14500, costo: 11200, g: '30 días', f: ['telefono', 'marino', { proporcion: '3:4' }], porOpcion: true, dest: true, o: [['Negro', ['telefono', 'negro', { proporcion: '3:4' }], 1, 0], ['Azul', ['telefono', 'marino', { proporcion: '3:4' }], 2, 0], ['Blanco', ['telefono', 'blanco', { proporcion: '3:4' }], 1, 15000]] },
  { k: 'galaxya15', n: 'Samsung Galaxy A15 de 128 GB', c: 'Teléfonos', d: 'Pantalla de 6.5 pulgadas a 90 Hz, 6 GB de RAM y batería de 5,000 mAh. Nuevo, en su caja sellada.', p: 9800, antes: 10500, costo: 8100, g: '3 meses', f: ['telefono', 'celeste', { proporcion: '3:4', fondo: 'blanco' }], u: 3, nuevo: true, dest: true },
  { k: 'redmi13c', n: 'Xiaomi Redmi 13C de 128 GB', c: 'Teléfonos', d: 'Cámara de 50 MP, pantalla grande de 6.74 pulgadas y carga rápida. Nuevo, con su cargador.', p: 7200, costo: 5900, g: '3 meses', f: ['telefono', 'verde', { proporcion: '3:4' }], u: 2, agotar: true },

  { k: 'laptophp', n: 'Laptop HP de 14 pulgadas con Intel Core i3, 8 GB de RAM y disco SSD de 256 GB', c: 'Laptops', d: 'Ligera y rápida para estudiar o trabajar. Windows 11, cámara web y batería de larga duración. Incluye cargador original.', p: 21500, costo: 17800, g: '3 meses', f: ['laptop', 'plateado', { proporcion: '4:3' }], u: 2, dest: true },
  { k: 'ideapad', n: 'Lenovo IdeaPad 15 con Ryzen 5 y 16 GB de RAM', c: 'Laptops', d: 'Pantalla Full HD de 15.6 pulgadas, teclado numérico y disco SSD de 512 GB.', p: 28900, antes: 31000, costo: 24200, g: '6 meses', f: ['laptop', 'grafito', { proporcion: '4:3', fondo: 'blanco' }], u: 1, nuevo: true },
  { k: 'ram8', n: 'Memoria RAM DDR4 de 8 GB para laptop', c: 'Laptops', d: 'Dale más velocidad a tu laptop. Te ayudamos a confirmar si es compatible antes de comprarla.', p: 1900, costo: 1350, g: '30 días', f: ['caja', 'verde', { texto: 'RAM 8 GB' }], u: 5 },

  { k: 'mouse', n: 'Mouse inalámbrico silencioso', c: 'Accesorios', d: 'Clic silencioso, receptor USB y batería recargable.', p: 450, costo: 240, f: ['mouse', 'grafito'], porOpcion: true, o: [['Negro', ['mouse', 'negro'], 6, 0], ['Gris', ['mouse', 'gris'], 3, 0], ['Rosado', ['mouse', 'rosado', { fondo: 'tinte' }], 0, 0]] },
  { k: 'soporte', n: 'Soporte magnético para el carro', c: 'Accesorios', d: 'Se fija en la rejilla del aire y sostiene el teléfono con imán.', p: 350, costo: 170, f: ['soporte', 'negro'], u: 9 },
  { k: 'hub', n: 'Hub USB-C 6 en 1 con HDMI y lector de memorias', c: 'Accesorios', d: 'Conecta pantalla, memorias USB y tarjetas SD a tu laptop o tablet con un solo cable.', p: 1600, antes: 1900, costo: 1050, g: '30 días', f: ['hub', 'grafito', { proporcion: '4:3' }], u: 4 },
  { k: 'ssd', n: 'SSD externo de 256 GB con USB 3.0', c: 'Accesorios', d: 'Guarda fotos, videos y documentos. Cabe en el bolsillo.', p: 3000, antes: 3500, costo: 2300, g: '3 meses', f: ['caja', 'negro', { texto: 'SSD 256' }], u: 1, dest: true },

  { k: 'cargador20', n: 'Cargador rápido de 20 W con puerto USB-C', c: 'Cargadores y Cables', d: 'Carga rápida para iPhone y Android. No incluye cable.', p: 450, costo: 210, g: '30 días', f: ['cargador', 'blanco'], u: 14, mas: true, caja: 'reinversion' },
  { k: 'cargador35', n: 'Cargador de 35 W con dos puertos USB-C y cable incluido', c: 'Cargadores y Cables', d: 'Carga dos equipos al mismo tiempo. Incluye cable USB-C de un metro.', p: 1000, antes: 1200, costo: 620, g: '30 días', f: ['cargador', 'blanco', { texto: '35 W', proporcion: '3:4', fondo: 'blanco' }], u: 2 },
  { k: 'cablelight', n: 'Cable USB-C a Lightning trenzado de 1 metro', c: 'Cargadores y Cables', d: 'Resistente a los dobleces. Para iPhone 14 y anteriores.', p: 200, costo: 85, f: ['cable', 'naranja', { proporcion: '4:3' }], o: [['Naranja', ['cable', 'naranja', { proporcion: '4:3' }], 0, 0], ['Negro', ['cable', 'negro', { proporcion: '4:3' }], 0, 0], ['Azul', ['cable', 'azul', { proporcion: '4:3' }], 0, 0]], u: 22, mas: true, caja: 'socio:1' },
  { k: 'cablec', n: 'Cable USB-C a USB-C de 60 W', c: 'Cargadores y Cables', d: 'Para iPhone 15 en adelante, Samsung, tablets y laptops.', p: 150, antes: 200, costo: 60, f: ['cable', 'blanco'], u: 30 },
  { k: 'power20', n: 'Power bank de 20,000 mAh con cables integrados', c: 'Cargadores y Cables', d: 'Carga varios equipos a la vez sin llevar cables aparte. Pantalla que muestra la carga.', p: 1100, antes: 1300, costo: 700, g: '30 días', f: ['powerbank', 'negro', { proporcion: '3:4' }], u: 3, mas: true },
  { k: 'power5', n: 'Power bank magnético de 5,000 mAh', c: 'Cargadores y Cables', d: 'Se pega al teléfono y carga sin cables. Con soporte para ver videos.', p: 1350, costo: 880, g: '30 días', f: ['powerbank', 'celeste', { texto: '5000 mAh', fondo: 'tinte' }], u: 6, nuevo: true, caja: 'socio:1' },
  { k: 'ups', n: 'Mini UPS de 12 V para router wifi', c: 'Cargadores y Cables', d: 'Mantiene tu internet encendido cuando se va la luz.', p: 1200, antes: 1500, costo: 820, g: '30 días', f: ['caja', 'blanco', { texto: 'UPS 12 V' }], u: 2, agotar: true },

  { k: 'cover13', n: 'Cover para iPhone 13, 13 Pro y 13 Pro Max', c: 'Covers y Protectores', d: 'Protege tu iPhone de golpes y rayones. Elige el diseño y dinos tu modelo al hacer el pedido.', p: 300, costo: 110, f: ['cover', 'marino', { proporcion: '3:4' }], porOpcion: true, mas: true, caja: 'reinversion', o: [['Azul marino', ['cover', 'marino', { proporcion: '3:4' }], 4, 0], ['Negro mate', ['cover', 'negro', { proporcion: '3:4' }], 5, 0], ['Vino', ['cover', 'vino', { proporcion: '3:4' }], 2, 0], ['Verde oliva', ['cover', 'oliva', { proporcion: '3:4', estilo: 'franja' }], 1, 0], ['Lila con puntos', ['cover', 'lila', { proporcion: '3:4', estilo: 'puntos', fondo: 'tinte' }], 3, 350], ['Rosado con ondas', ['cover', 'rosado', { proporcion: '3:4', estilo: 'ondas', fondo: 'tinte' }], 0, 350], ['Transparente', ['cover', 'transparente', { proporcion: '3:4', estilo: 'transparente' }], 6, 200], ['Arena con MagSafe', ['cover', 'arena', { proporcion: '3:4', estilo: 'magsafe' }], 2, 450]] },
  { k: 'cover15', n: 'Cover para iPhone 15, 15 Pro y 15 Pro Max', c: 'Covers y Protectores', d: 'Silicona suave por fuera y forro por dentro. Elige el color.', p: 400, costo: 150, f: ['cover', 'verde', { proporcion: '3:4', fondo: 'blanco' }], porOpcion: true, nuevo: true, o: [['Verde', ['cover', 'verde', { proporcion: '3:4', fondo: 'blanco' }], 3, 0], ['Celeste', ['cover', 'celeste', { proporcion: '3:4', fondo: 'blanco' }], 2, 0], ['Amarillo', ['cover', 'amarillo', { proporcion: '3:4', fondo: 'blanco' }], 1, 0], ['Negro', ['cover', 'negro', { proporcion: '3:4', fondo: 'blanco' }], 4, 0], ['Naranja con franja', ['cover', 'naranja', { proporcion: '3:4', estilo: 'franja', fondo: 'blanco' }], 2, 450]] },
  { k: 'covermag', n: 'Cover transparente con MagSafe para iPhone 14', c: 'Covers y Protectores', d: 'No se pone amarillo y funciona con cargadores magnéticos.', p: 500, antes: 600, costo: 210, f: ['cover', 'transparente', { estilo: 'magsafe' }], o: [['iPhone 14', ['cover', 'transparente', { estilo: 'magsafe' }], 0, 0], ['iPhone 14 Pro', ['cover', 'transparente', { estilo: 'magsafe' }], 0, 0], ['iPhone 14 Pro Max', ['cover', 'transparente', { estilo: 'magsafe' }], 0, 0]], u: 8 },
  { k: 'covera15', n: 'Cover para Samsung Galaxy A15', c: 'Covers y Protectores', d: 'Borde elevado para cuidar la cámara y la pantalla.', p: 250, costo: 95, f: ['cover', 'morado'], porOpcion: true, o: [['Morado', ['cover', 'morado'], 2, 0], ['Negro', ['cover', 'negro'], 0, 0], ['Menta', ['cover', 'menta', { fondo: 'tinte' }], 1, 0]] },
  { k: 'protector', n: 'Protector de pantalla de vidrio templado', c: 'Covers y Protectores', d: 'Vidrio 9H con bordes completos. Te lo instalamos gratis si pasas por la tienda.', p: 200, costo: 55, f: ['protector', 'celeste'], o: ['iPhone 11', 'iPhone 12', 'iPhone 13', 'iPhone 14', 'iPhone 15', 'iPhone 16', 'Galaxy A15', 'Galaxy A25', 'Galaxy A55', 'Redmi 13C', 'Redmi Note 13', 'Tecno Spark 20'].map((m) => [m, null, 0, 0]), u: 40, mas: true },
  { k: 'coverairpods', n: 'Cover para AirPods Pro', c: 'Covers y Protectores', d: 'Silicona con gancho para colgar.', p: 200, antes: 250, costo: 70, f: ['audifonos', 'rosado', { fondo: 'tinte' }], o: [['Rosado', ['audifonos', 'rosado', { fondo: 'tinte' }], 0, 0], ['Azul', ['audifonos', 'azul', { fondo: 'tinte' }], 0, 0], ['Negro', ['audifonos', 'negro'], 0, 0], ['Menta', ['audifonos', 'menta', { fondo: 'tinte' }], 0, 0]], u: 11 },

  { k: 'buds', n: 'Audífonos inalámbricos con cancelación de ruido', c: 'Audífonos y Bocinas', d: 'Sonido claro, estuche de carga y control táctil. Funcionan con iPhone y Android.', p: 800, costo: 430, g: '15 días', f: ['audifonos', 'blanco', { fondo: 'blanco' }], u: 2, dest: true, mas: true },
  { k: 'budsgamer', n: 'Audífonos gamer M41 con estuche de carga y luces', c: 'Audífonos y Bocinas', d: 'Baja latencia para jugar y pantalla que muestra la batería.', p: 700, antes: 850, costo: 390, g: '15 días', f: ['audifonos', 'grafito', { fondo: 'noche' }], u: 1 },
  { k: 'diadema', n: 'Audífonos de diadema Bluetooth plegables', c: 'Audífonos y Bocinas', d: 'Hasta 20 horas de música, micrófono para llamadas y entrada para cable.', p: 1250, costo: 760, g: '30 días', f: ['diadema', 'negro'], porOpcion: true, o: [['Negro', ['diadema', 'negro'], 3, 0], ['Azul', ['diadema', 'azul'], 1, 0], ['Rosado', ['diadema', 'rosado', { fondo: 'tinte' }], 2, 0]] },
  { k: 'bocina', n: 'Bocina Bluetooth portátil resistente al agua', c: 'Audífonos y Bocinas', d: 'Sonido fuerte para la playa o la casa. Batería para 10 horas.', p: 1500, costo: 940, g: '30 días', f: ['bocina', 'rojo', { proporcion: '3:4' }], u: 4, nuevo: true },

  { k: 'reloj', n: 'Reloj inteligente con llamadas y pantalla táctil', c: 'Relojes Inteligentes', d: 'Contesta llamadas, mira tus mensajes y lleva la cuenta de tus pasos. Funciona con iPhone y Android.', p: 1300, costo: 760, g: '30 días', f: ['reloj', 'negro', { proporcion: '3:4' }], porOpcion: true, dest: true, o: [['Negro', ['reloj', 'negro', { proporcion: '3:4' }], 3, 0], ['Plateado', ['reloj', 'plateado', { proporcion: '3:4' }], 2, 0], ['Rosado', ['reloj', 'rosado', { proporcion: '3:4', fondo: 'tinte' }], 1, 1400]] },
  { k: 'relojdep', n: 'Reloj inteligente deportivo resistente al agua', c: 'Relojes Inteligentes', d: 'Mide el ritmo cardíaco y el sueño. Batería para una semana.', p: 999, antes: 1300, costo: 610, g: '30 días', f: ['reloj', 'naranja', { hora: '7:30', fondo: 'calido' }], u: 5 },
  { k: 'correa', n: 'Correa de silicona para reloj inteligente', c: 'Relojes Inteligentes', d: 'Para relojes de 42 a 49 mm.', p: 250, costo: 80, f: ['correa', 'azul', { proporcion: '3:4' }], o: [['Azul', ['correa', 'azul', { proporcion: '3:4' }], 0, 0], ['Negro', ['correa', 'negro', { proporcion: '3:4' }], 0, 0], ['Verde', ['correa', 'verde', { proporcion: '3:4' }], 0, 0], ['Lila', ['correa', 'lila', { proporcion: '3:4' }], 0, 0]], u: 12 },

  { k: 'control', n: 'Control inalámbrico para PC, Android y consola', c: 'Gaming', d: 'Conexión Bluetooth, vibración y batería recargable.', p: 1850, antes: 2200, costo: 1250, g: '30 días', f: ['control', 'negro', { proporcion: '4:3', fondo: 'noche' }], u: 3, nuevo: true },
  { k: 'teclado', n: 'Teclado mecánico con luces RGB', c: 'Gaming', d: 'Teclas mecánicas con sonido de clic y luces de colores.', p: 2400, costo: 1700, g: '30 días', f: ['teclado', 'negro', { proporcion: '4:3', fondo: 'noche' }], u: 2 },
  { k: 'diademagamer', n: 'Audífonos gamer con micrófono', c: 'Gaming', d: 'Almohadillas grandes y micrófono que se dobla.', p: 1400, costo: 900, g: '30 días', f: ['diadema', 'rojo', { fondo: 'noche' }], u: 4 },

  { k: 'bombillo', n: 'Bombillo inteligente wifi de colores', c: 'Otros', d: 'Cambia el color y enciéndelo desde el teléfono.', p: 450, costo: 250, f: ['bombillo', 'amarillo', { fondo: 'calido' }], u: 7 },
  { k: 'aro', sinFoto: true, n: 'Trípode con aro de luz de 10 pulgadas', c: 'Otros', d: 'Para videos y fotos con buena luz. Altura ajustable.', p: 1100, costo: 690, f: ['aro', 'negro', { proporcion: '3:4' }], u: 3 },

  { k: 'oculto', n: 'Funda para tablet de 10 pulgadas', c: 'Accesorios', d: 'Guardado como borrador: todavía no se muestra en la tienda.', p: 650, costo: 380, f: ['caja', 'marino', { texto: 'FUNDA' }], u: 4, activo: false },
  { k: 'borrado1', n: 'Cable micro USB de 1 metro', c: 'Cargadores y Cables', d: 'Para equipos anteriores.', p: 100, costo: 40, f: ['cable', 'gris'], u: 0, borradoHace: 6 },
  { k: 'borrado2', n: 'Lápiz táctil para tablet', c: 'Accesorios', d: 'Punta fina para escribir y dibujar.', p: 600, costo: 350, f: ['caja', 'blanco', { texto: 'LÁPIZ' }], u: 0, borradoHace: 21 },
]

const CLIENTES = [
  ['Ana Lucía Pérez', '809-555-0101', 'Ensanche Ozama, Santo Domingo Este', 'Prefiere que le escriban por WhatsApp.'],
  ['José Miguel Rosario', '829-555-0102', 'Villa Mella, Santo Domingo Norte', ''],
  ['Carolina Méndez', '849-555-0103', 'Los Mina, calle 4 casa 12', 'Compra covers para revender.'],
  ['Pedro Antonio Guzmán', '809-555-0104', 'Santiago, Los Jardines', 'Envío por transporte.'],
  ['Yamilet De la Cruz', '829-555-0105', 'San Cristóbal, centro', ''],
  ['Rafael Núñez', '809-555-0106', 'Bávaro, Punta Cana', ''],
  ['Massiel Santana', '849-555-0107', 'Ensanche Luperón', ''],
  ['Wilkin Batista', '829-555-0108', 'Boca Chica', 'Paga por transferencia.'],
  ['Esther Polanco', '809-555-0109', 'La Romana', ''],
  ['Darlin Reyes', '849-555-0110', 'Los Alcarrizos', ''],
  ['Franklin Mateo', '809-555-0111', 'Gazcue', ''],
  ['Nicole Almonte', '829-555-0112', 'San Pedro de Macorís', ''],
]

// [días atrás, cliente, líneas [producto, opción, cantidad], estado, pago, extras]
const PEDIDOS = [
  [0, 2, [['cover13', 'Negro mate', 2], ['protector', 'iPhone 13', 2]], 'Pendiente', 'Pendiente', { hora: 10 }],
  [0, 6, [['buds', '', 1]], 'Pendiente', 'Pendiente', { hora: 9 }],
  [1, 0, [['reloj', 'Rosado', 1], ['correa', 'Lila', 1]], 'Confirmado', 'Pendiente', {}],
  [1, 9, [['cargador20', '', 2], ['cablec', '', 2]], 'Preparando', 'Pagado', {}],
  [2, 3, [['laptophp', '', 1], ['mouse', 'Negro', 1]], 'Enviado', 'Pagado', { notas: 'Enviado por transporte a Santiago.' }],
  [3, 7, [['power20', '', 1]], 'Entregado', 'Pendiente', { notas: 'Quedó en pagar el viernes.' }],
  [4, 1, [['control', '', 1]], 'Entregado', 'Pagado', {}],
  [5, 4, [['cover15', 'Celeste', 1], ['cablec', '', 1]], 'Entregado', 'Pagado', {}],
  [6, 10, [['iphone12', 'Azul', 1], ['cover13', 'Transparente', 1]], 'Entregado', 'Pagado', { descuento: 300, notas: 'Se le rebajó por llevar el cover.' }],
  [8, 5, [['bocina', '', 1]], 'Cancelado', 'Pendiente', { notas: 'El cliente canceló su pedido desde la tienda.' }],
  [9, 2, [['cover13', 'Azul marino', 3], ['cover13', 'Vino', 2], ['cablelight', 'Negro', 4]], 'Entregado', 'Pagado', {}],
  [11, 8, [['relojdep', '', 1]], 'Entregado', 'Pagado', {}],
  [13, 11, [['diadema', 'Rosado', 1], ['coverairpods', 'Rosado', 1]], 'Entregado', 'Pagado', {}],
  [15, 0, [['cargador35', '', 1]], 'Entregado', 'Pagado', {}],
  [17, 6, [['galaxya15', '', 1], ['covera15', 'Negro', 1], ['protector', 'Galaxy A15', 1]], 'Entregado', 'Pagado', {}],
  [19, 9, [['cablelight', 'Naranja', 3], ['cargador20', '', 3]], 'Entregado', 'Pagado', {}],
  [22, 1, [['teclado', '', 1], ['mouse', 'Gris', 1]], 'Entregado', 'Pagado', {}],
  [24, 4, [['power5', '', 2]], 'Entregado', 'Pagado', {}],
  [27, 7, [['buds', '', 2], ['coverairpods', 'Negro', 1]], 'Entregado', 'Pagado', {}],
  [30, 3, [['ssd', '', 1], ['hub', '', 1]], 'Entregado', 'Pagado', {}],
  [33, 10, [['cover15', 'Negro', 2], ['protector', 'iPhone 15', 3]], 'Entregado', 'Pagado', {}],
  [37, 8, [['budsgamer', '', 1], ['diademagamer', '', 1]], 'Entregado', 'Pagado', {}],
  [41, 5, [['reloj', 'Negro', 1], ['cargador20', '', 1]], 'Entregado', 'Pagado', {}],
  [45, 11, [['cablelight', 'Azul', 5], ['cablec', '', 5], ['power20', '', 1]], 'Entregado', 'Pagado', { manual: true, notas: 'Venta registrada a mano en la tienda.' }],
  [50, 2, [['cover13', 'Lila con puntos', 2], ['covermag', 'iPhone 14 Pro', 1]], 'Entregado', 'Pagado', {}],
  [54, 0, [['bombillo', '', 2], ['aro', '', 1]], 'Entregado', 'Pagado', {}],
  [12, 5, [['soporte', '', 1]], 'Pendiente', 'Pendiente', { borradoHace: 3, notas: 'Pedido repetido por error.' }],
]

const j = (valor) => JSON.stringify(valor)

export async function sembrar(db) {
  mkdirSync(carpetaFotos, { recursive: true })
  const insertar = async (tabla, fila) => {
    const columnas = Object.keys(fila)
    const r = await db.query(`insert into "${tabla}" (${columnas.map((c) => `"${c}"`).join(', ')}) values (${columnas.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(fila))
    return r.rows[0].id
  }

  // Las columnas que la tienda agrega sola al arrancar (ver ensureSchema en src/lib/store.ts).
  await db.exec(`
    ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "option_stock" boolean NOT NULL DEFAULT false;
    ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "warranty" text NOT NULL DEFAULT '';
    ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "option" text NOT NULL DEFAULT '';
    ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "fund" text NOT NULL DEFAULT 'capital';
    ALTER TABLE "purchases" ADD COLUMN IF NOT EXISTS "partner_id" integer;
    ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "partner_id" integer;
    ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "partner_amount" integer NOT NULL DEFAULT 0;
    ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "access_token" text NOT NULL DEFAULT '';
    CREATE TABLE IF NOT EXISTS "push_subscriptions" ("id" serial PRIMARY KEY, "endpoint" text NOT NULL UNIQUE, "p256dh" text NOT NULL, "auth" text NOT NULL, "label" text NOT NULL DEFAULT '', "created_at" timestamp NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS "partners" ("id" serial PRIMARY KEY, "name" text NOT NULL, "capital" integer NOT NULL DEFAULT 0, "percent" integer NOT NULL DEFAULT 50, "notes" text NOT NULL DEFAULT '', "active" boolean NOT NULL DEFAULT true, "created_at" timestamp NOT NULL DEFAULT now());
  `)

  const socios = [
    await insertar('partners', { name: 'María Fernández', capital: RD(12000), percent: 50, notes: 'Puso dinero para cables y power banks.', created_at: hace(62) }),
    await insertar('partners', { name: 'Luis Peña', capital: RD(5000), percent: 40, notes: 'Empieza el mes que viene.', created_at: hace(9) }),
  ]

  // Productos y sus compras (lotes). Las unidades de arriba son lo que queda
  // hoy; lo vendido en los pedidos se suma a la compra inicial.
  const vendidas = new Map()
  const clave = (k, opcion) => `${k}|${opcion}`
  for (const [, , lineas, estado, , extras = {}] of PEDIDOS) {
    if (estado === 'Cancelado' || extras.borradoHace) continue
    for (const [k, opcion, cantidad] of lineas) vendidas.set(clave(k, opcion), (vendidas.get(clave(k, opcion)) || 0) + cantidad)
  }

  const porClave = new Map()
  let orden = 0
  for (const p of PRODUCTOS) {
    orden += 1
    const opciones = p.o || []
    const variantes = opciones.map(([nombre, fotoOpcion, unidades, precio]) => ({ option: nombre, image: fotoOpcion ? guardarFoto(fotoOpcion, `${p.k}|${nombre}`) : '', description: '', ...(precio ? { price: RD(precio) } : {}), ...(p.porOpcion ? { stock: unidades } : {}) }))
    const quedan = p.agotar ? 0 : p.porOpcion ? opciones.reduce((s, o) => s + o[2], 0) : p.u ?? 0
    const [caja, socio] = (p.caja || 'capital').split(':')
    const creado = hace(70 - orden, 11)
    const id = await insertar('products', {
      name: p.n, category: p.c, description: p.d, options: opciones.map((o) => o[0]).join(', '), price: RD(p.p), original_price: RD(p.antes || 0),
      stock: quedan, cost: RD(p.costo), image: p.sinFoto ? '' : guardarFoto(p.f, p.k), variant_images: j(variantes), option_stock: Boolean(p.porOpcion),
      featured: Boolean(p.dest), is_new: Boolean(p.nuevo), best_seller: Boolean(p.mas), warranty: p.g || '', active: p.activo !== false,
      created_at: creado, deleted_at: p.borradoHace ? hace(p.borradoHace) : null,
    })
    const lotes = []
    const lote = async (opcion, quedanDelLote, vendidasDelLote, costo, fecha, fondo = caja) => {
      const cantidad = quedanDelLote + vendidasDelLote
      if (cantidad <= 0) return
      const fila = { product_id: id, product_name: p.n, option: opcion, fund: fondo, partner_id: fondo === 'socio' ? socios[Number(socio) - 1] : null, quantity: cantidad, unit_cost: RD(costo), total_cost: RD(costo) * cantidad, remaining_quantity: quedanDelLote, notes: '', created_at: fecha }
      lotes.push({ ...fila, id: await insertar('purchases', fila), vendidas: vendidasDelLote })
    }
    if (p.porOpcion) {
      for (const [nombre, , unidades] of opciones) await lote(nombre, unidades, vendidas.get(clave(p.k, nombre)) || 0, p.costo, creado)
    } else {
      const total = opciones.length ? opciones.reduce((s, o) => s + (vendidas.get(clave(p.k, o[0])) || 0), 0) : vendidas.get(clave(p.k, '')) || 0
      const sobrantes = p.agotar ? (p.u ?? 0) : 0 // unidades que se vendieron "por fuera" hasta agotarse
      await lote('', quedan, total + sobrantes, p.costo, creado)
    }
    porClave.set(p.k, { ...p, id, lotes, sobrantes: p.agotar ? (p.u ?? 0) : 0 })
  }
  // Una segunda compra, más cara y con dinero para reinvertir, que todavía está "en espera".
  const cargador = porClave.get('cargador20')
  await insertar('purchases', { product_id: cargador.id, product_name: cargador.n, option: '', fund: 'reinversion', quantity: 10, unit_cost: RD(235), total_cost: RD(235) * 10, remaining_quantity: 10, notes: 'Subió de precio el suplidor.', created_at: hace(4) })
  await db.query('update products set stock = stock + 10 where id = $1', [cargador.id])

  const clientes = []
  for (const [i, [name, phone, address, notes]] of CLIENTES.entries()) clientes.push(await insertar('customers', { name, phone, address, notes, email: '', created_at: hace(60 - i * 4) }))
  await insertar('customers', { name: 'Cliente de prueba borrado', phone: '809-555-0199', address: '', notes: '', email: '', created_at: hace(40), deleted_at: hace(2) })

  // Cada línea toma su costo del lote correspondiente, como hace la tienda al vender.
  const linea = (k, opcion, cantidad, devolver) => {
    const p = porClave.get(k)
    const lote = p.lotes.find((l) => l.option === opcion) || p.lotes.find((l) => l.option === '')
    const precio = (p.o || []).find((o) => o[0] === opcion)?.[3] || p.p
    const item = { id: p.id, name: opcion ? `${p.n} — ${opcion}` : p.n, price: RD(precio), quantity: cantidad, cost: lote ? lote.unit_cost : RD(p.costo), option: opcion, ...(p.g ? { warranty: p.g } : {}) }
    if (lote && !devolver) {
      if (lote.fund === 'reinversion') Object.assign(item, { reinvCost: lote.unit_cost * cantidad, reinvQty: cantidad })
      if (lote.fund === 'socio') item.partnerShares = [{ partnerId: lote.partner_id, qty: cantidad, cost: lote.unit_cost * cantidad }]
    }
    return item
  }
  let folio = 4100
  const fechaFolio = (iso) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${d.getFullYear()}` }
  const pedido = async (dias, cliente, items, estado, pago, extras = {}) => {
    folio += 37
    const creado = hace(dias, extras.hora || 12 + (dias % 7))
    const [name, phone, address] = cliente == null ? ['Venta en la tienda', '', ''] : CLIENTES[cliente]
    const descuento = RD(extras.descuento || 0)
    await insertar('orders', {
      order_number: `${extras.manual ? 'VTA' : 'PED'}-${fechaFolio(creado)}-${folio}`, customer_id: cliente == null ? null : clientes[cliente], customer_name: name, email: '', phone, address,
      items: j(items), discount: descuento, total: items.reduce((s, i) => s + i.price * i.quantity, 0) - descuento, status: estado, payment_status: pago,
      notes: extras.notas || '', created_at: creado, deleted_at: extras.borradoHace ? hace(extras.borradoHace) : null, access_token: `demo${String(folio).padStart(28, '0')}`,
    })
  }
  for (const [dias, cliente, lineas, estado, pago, extras = {}] of PEDIDOS) {
    const devuelto = estado === 'Cancelado' || Boolean(extras.borradoHace)
    await pedido(dias, cliente, lineas.map(([k, opcion, cantidad]) => linea(k, opcion, cantidad, devuelto)), estado, pago, extras)
  }
  // Ventas hechas en la tienda que dejaron dos productos agotados.
  let dias = 16
  for (const p of porClave.values()) {
    if (!p.sobrantes) continue
    await pedido(dias, null, [linea(p.k, '', p.sobrantes, false)], 'Entregado', 'Pagado', { manual: true, notas: 'Venta registrada a mano en la tienda.' })
    dias += 12
  }

  const gasto = (type, description, pesos, diasAtras, extra = {}) => insertar('expenses', { type, description, amount: RD(pesos), created_at: hace(diasAtras), ...extra })
  await gasto('negocio', 'Fundas y etiquetas para envíos', 850, 48)
  await gasto('negocio', 'Transporte para buscar mercancía', 1200, 36)
  await gasto('negocio', 'Internet de la tienda', 1500, 20)
  await gasto('negocio', 'Publicidad en Instagram', 1000, 7)
  await gasto('personal', 'Retiro para la casa', 2500, 25)
  await gasto('personal', 'Retiro personal', 1500, 5)
  await gasto('socio', 'Pago a María Fernández', 1000, 10, { partner_id: socios[0] })

  const contenido = {
    whatsapp: '18095550123', location: 'Av. Ejemplo 123, Santo Domingo Este', instagram: '@jbtechstore.demo', facebook: 'JB TECH STORE',
    // Tiene que alcanzar para todas las compras de arriba: con la caja en negativo el panel no deja comprar.
    capitalInicial: String(RD(260000)), reinvestPercent: '70', welcomeVoiceMode: 'desactivado',
  }
  for (const [key, value] of Object.entries(contenido)) await db.query('insert into content (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value', [key, value])
}
