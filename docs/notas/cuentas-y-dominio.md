# Cuentas en uso y dominio jbtechstore.com

Lee esto antes de tocar el dominio, el puente de Cloudflare, los secretos, Neon o cualquier repositorio de Yeilin.

## ⚠️ MUY IMPORTANTE: qué cuenta está en uso
Hay dos cuentas. **La que funciona es la VIEJA.** La nueva (de Yeilin) está en pausa.

**En uso (trabaja aquí):**
- GitHub: `SRALEXANDERGADR/jb-tech-store`, rama `main`. Cada push a main hace que Cloudflare publique solo (1 a 3 minutos).
- Cloudflare Worker `jb-tech-store` en la cuenta vieja → `jb-tech-store.gadrnet.workers.dev`.
  - Secretos del Worker: `DATABASE_URL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `GITHUB_TOKEN` (y `RESEND_API_KEY` si se usa el correo).
  - En `wrangler.jsonc` están `GITHUB_REPO`, `GITHUB_BRANCH` (`main`) y `GITHUB_UPLOAD_PATH` (`public/uploads`). `GITHUB_REPO` tiene que ser `SRALEXANDERGADR/jb-tech-store` (de ahí se suben y borran las fotos). No lo cambies.
- Neon: proyecto "JB Tech Store" `cool-boat-36837022`. Ahí están los datos reales. **Desde el 20 de diciembre de 2026 está en la cuenta de Neon de Yeilin**; la conexión (`DATABASE_URL`) no cambió. Ojo: en esa cuenta hay otro proyecto con el mismo nombre, `rough-firefly-15636381`, que es la copia vieja.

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
