# Contexto para trabajar en JB Tech Store

Las reglas, el estado actual y el mapa de temas están en `AGENTS.md` (se carga aquí abajo). El detalle de cada tema **no** se carga solo: abre su archivo de `docs/notas/` antes de tocarlo.

@AGENTS.md

## Comandos para publicar (Termux)
- Sube tus cambios a la rama que te indique la sesión (`claude/…`), nunca directo a `main`.
- Al terminar, dale al desarrollador este comando completo, con el nombre real de la rama:
  ```
  cd ~/jb-tech-store && git fetch origin && git checkout main && git pull origin main && git merge --no-edit origin/<rama> && git push origin main
  ```
  (La carpeta en Termux se llama como el repositorio; si no existe, primero `git clone https://github.com/SRALEXANDERGADR/jb-tech-store.git ~/jb-tech-store`.)
- Cada push a `main` hace que Cloudflare publique solo (1 a 3 minutos) en https://jbtechstore.com (y jb-tech-store.gadrnet.workers.dev).
- Si no puedes subir a GitHub, prepara el cambio como parche (`git diff`) y dale los comandos para aplicarlo en `~/jb-tech-store`.

## Trabajar desde Windows
- Copias en `C:\Proyectos\jb-tech-store` y otras carpetas de trabajo. Otros chats pueden tener ahí cambios sin guardar: mira `git status` antes de editar.
- Prueba local con datos inventados: `node demo/iniciar.mjs` (tienda en `http://127.0.0.1:3100`, panel en `/admin`). Pruebas: `node demo/probar.mjs`.
- PowerShell 5.1 no acepta `&&`: corre los comandos uno por uno.
