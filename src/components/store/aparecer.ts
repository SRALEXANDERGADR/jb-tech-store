import { useEffect } from 'react'

/* Animación de entrada de la tienda: cada producto y cada texto aparece cuando
   llega a la pantalla, una sola vez.

   - Lo que ya se ve al abrir no se esconde nunca (esa parte la anima
     store.css), así que la página no parpadea ni tarda más en enseñar algo.
   - Si el JavaScript falla o el navegador es viejo, todo queda visible.
   - Con «reducir movimiento» en el aparato no se anima nada.
   - Solo se mueven transform, opacity y clip-path, que no recolocan la página. */

type Entrada = { cuadros: Keyframe[]; ms: number }

const SUAVE = 'cubic-bezier(0.22, 1, 0.36, 1)'

// Los títulos se descubren con el corte inclinado de las letras del logo.
const TITULO: Entrada = {
  ms: 620,
  cuadros: [
    { opacity: 0, transform: 'translateX(-18px)', clipPath: 'polygon(0 -20%, 0% -20%, -12% 120%, 0 120%)' },
    { opacity: 1, transform: 'none', clipPath: 'polygon(0 -20%, 114% -20%, 102% 120%, 0 120%)' },
  ],
}
// Solo se escribe el cuadro inicial (offset: 0, porque un cuadro suelto cuenta
// como final): el navegador termina en el estilo propio de cada elemento.
const TEXTO: Entrada = { ms: 520, cuadros: [{ offset: 0, opacity: 0, transform: 'translateY(14px)' }] }
const PIEZA: Entrada = { ms: 560, cuadros: [{ offset: 0, opacity: 0, transform: 'translateY(26px) scale(0.97)' }] }
const FOTO: Keyframe[] = [{ offset: 0, transform: 'scale(1.14)' }]

const GRUPOS: [string, Entrada][] = [
  ['.store .sec-head h2, .store .contact-main h2, .pd-related > h3', TITULO],
  ['.store .sec-head p, .store .contact-main p, .store .contact-main .btn, .store .contact-info > div, .store .faq-more, .store .more, .store .ftr-brand, .store .ftr-links, .store .ftr-bottom, .store .tabs, .store .toolbar, .store .cat-chips', TEXTO],
  ['.pcard, .store .how-steps > li, .store .benefits-list > li, .store .faq-list > details', PIEZA],
]
const TODO = GRUPOS.map(([selector]) => selector).join(', ')
const entradaDe = (el: Element) => GRUPOS.find(([selector]) => el.matches(selector))?.[1] ?? TEXTO

export function useAparecer() {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !Element.prototype.animate) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const vistos = new WeakSet<Element>()

    const observador = new IntersectionObserver((avisos) => {
      const llegan = avisos.filter((aviso) => aviso.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
      llegan.forEach(({ target }, i) => {
        observador.unobserve(target)
        target.removeAttribute('data-espera')
        const { cuadros, ms } = entradaDe(target)
        // Los que llegan juntos entran uno detrás del otro, sin pasar de un tercio de segundo.
        const delay = Math.min(i * 55, 330)
        target.animate(cuadros, { duration: ms, delay, easing: SUAVE, fill: 'backwards' })
        if (target.classList.contains('pcard')) {
          target.querySelector('.pcard-photo, .gal-track')?.animate(FOTO, { duration: ms + 260, delay, easing: SUAVE, fill: 'backwards' })
        }
      })
    })

    const preparar = (el: Element, alAbrir: boolean) => {
      if (vistos.has(el)) return
      vistos.add(el)
      // Al abrir la página solo esperan los que están más abajo de lo que se ve.
      if (alAbrir && el.getBoundingClientRect().top < window.innerHeight) return
      el.setAttribute('data-espera', '')
      observador.observe(el)
    }
    document.querySelectorAll(TODO).forEach((el) => preparar(el, true))

    // Lo que llega después: «Ver más», filtros, pestañas de ofertas y fichas.
    const cambios = new MutationObserver((lista) => {
      for (const cambio of lista) for (const nodo of cambio.addedNodes) {
        if (!(nodo instanceof Element)) continue
        if (nodo.matches(TODO)) preparar(nodo, false)
        nodo.querySelectorAll(TODO).forEach((el) => preparar(el, false))
      }
    })
    cambios.observe(document.body, { childList: true, subtree: true })

    return () => {
      cambios.disconnect()
      observador.disconnect()
      document.querySelectorAll('[data-espera]').forEach((el) => el.removeAttribute('data-espera'))
    }
  }, [])
}
