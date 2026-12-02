# Sistema de Emilio

App personal (PWA) de Emilio para su rutina, hábitos, lecturas con repaso espaciado, diario de trading virtual y revisión semanal. Reemplaza su hoja "Sistema de Emilio". Diseño completo: [docs/diseno.md](docs/diseno.md).

## Cómo trabajar con Emilio
- No programa. Siempre en español sencillo; explica cada término técnico en una línea.
- Claude toma las decisiones técnicas. Si Emilio debe decidir: 2–3 opciones con pros y contras, y una recomendación.
- Por fases: al terminar cada una, explicar qué se hizo, cómo probarlo paso a paso y qué sigue. Esperar su visto bueno.
- Preguntar antes de algo de paga, de crear cuentas, de borrar archivos o de publicar.
- Nunca poner llaves ni contraseñas en el código. La URL y la llave pública de Supabase se capturan en la pantalla de configuración de la app.
- La hoja de Emilio tiene datos personales: nunca va al repositorio (ver `.gitignore`).
- Commit después de cada paso que funcione. Git está en `D:\Git\cmd\git.exe` (no está en el PATH).

## Tecnología
- HTML, CSS y JavaScript sin compilar. PWA instalable en iPhone desde Safari.
- Datos en Supabase (Auth con correo y contraseña, registros nuevos desactivados, RLS en todas las tablas).
- Código publicado en GitHub Pages (cuenta emijimseg-tech69, aprobado). Mismo método que `../boutique-app`.

## Cómo correrla
- Local: preview `sistema-emilio` en `.claude/launch.json` (`python servidor.py`, puerto 5173, sin caché para ver siempre el código nuevo). Abre `http://localhost:5173`.
- Rutas: `#hoy`, `#rutina`, `#habitos`, `#lecturas`, `#lecturas/<id>`, `#lecturas/repaso`, `#inversion`, `#inversion/fuerza`, `#inversion/estacionalidad`, `#semana`, `#ajustes`. La parte después de `/` llega como `param` a `render(el, param)`.
- Modo demo: en la pantalla "Conectar", liga "Probar sin conexión". Guarda en localStorage (`se.demo.*`) y no pide login. Sirve para probar sin Supabase.
- Pruebas: `http://localhost:5173/tests.html` (no hay Node en esta máquina; las pruebas corren en el navegador).
- Base de datos: `supabase/esquema.sql` se pega en el SQL Editor de Supabase. Se puede correr más de una vez. Recordatorios: `supabase/recordatorios.sql` (tablas, `push_config` y el reloj pg_cron de cada minuto).
- Función de avisos: `supabase/functions/recordatorios/index.ts`, pegada en Supabase → Edge Functions (editor del panel) con "Verify JWT" apagado. Si cambias `horaMexico`/`avisosQueTocan` en `js/logic.js`, cambia también su copia en la función y vuelve a publicarla en el panel.
- Al publicar cambios, sube `CACHE` en `sw.js` (el service worker usa la red primero, así que no es crítico).

## Archivos
- `js/logic.js`: lógica pura (bloque actual, puntaje, categorías). `js/importar.js`: hoja → datos.
- `js/api.js`: Supabase por REST (sin librería) + modo demo. `js/datos.js`: consultas comunes.
- `js/vistas/*.js`: una pantalla por archivo. `js/app.js`: navegación, conectar y entrar.
- `js/avisos.js`: activar/desactivar/probar avisos en el aparato. `sw.js` muestra el aviso (`push`) y abre la app al tocarlo.
- SheetJS se carga desde cdn.sheetjs.com solo al importar o exportar.

## Estado
- [x] Fase 0: plan y diseño (2026-12-01). Emilio eligió Supabase desde la Fase 1, tiene iPhone y aprobó publicar en GitHub.
- [x] Fase 1 (2026-12-01): Hoy, Rutina y Hábitos con login de Supabase. Hoja importada. Publicada en https://emijimseg-tech69.github.io/sistema-emilio/ (repo emijimseg-tech69/sistema-emilio, Pages desde main /root). Funciona en el iPhone de Emilio.
  - Proyecto Supabase: `sistema-emilio`, región us-east-1. Registros nuevos desactivados.
  - Para subir cambios: `git push` (credential.helper=manager en la config local; usa la sesión guardada de GitHub).
- [x] Fase 2 (2026-12-01): Lecturas (lista por estado, ficha, 3 ideas por sesión), Repaso "ocultas primero" (`#lecturas/repaso`) y Revisión semanal con gráfica de 12 semanas (tres filas pequeñas, cada una con su escala). Probada en modo demo y publicada.
- [x] Fase 3 (2026-12-01): Inversión con tres secciones. Bitácora: resumen con capital virtual, tesis y stop obligatorios, riesgo en vivo, cerrar con lección. Fuerza relativa: los 11 ETFs de Carr contra SPY, captura semanal manual (se pueden capturar fechas pasadas), tabla a 1/3/6 meses. Estacionalidad: patrones por mes y otros ciclos. Probada en modo demo y publicada.
- [x] Fase 4 (2026-12-02): Exportar (Excel con una hoja por sección, o CSV) y Recordatorios (un interruptor por nombre de bloque, aviso 5 min antes, vía pg_cron + Edge Function + Web Push). Emilio corrió `recordatorios.sql`, publicó la función y el aviso de prueba le llegó al iPhone.
  - Ojo: en este proyecto de Supabase las tablas nuevas no dan permisos solos; hay que hacer `grant` explícito a `authenticated` y a `service_role`.

## Decisiones
- 2026-12-01: Supabase desde el inicio en lugar de guardar solo en el aparato (lo pidió Emilio, para tener los mismos datos en el iPhone y en la compu).
- 2026-12-01: Los hábitos que no aplican ese día no cuentan para el % (ver diseño, punto 8).
- 2026-12-01: Sin guardado sin conexión en la Fase 1.
- 2026-12-01: En el calendario, un día sin ningún registro sale vacío y no cuenta para los promedios (no se pinta como 0 %).
- 2026-12-01: Repaso con la idea oculta primero (opción B, la eligió Emilio): pista de libro + sesión, luego "Mostrar" y se marca cada idea.
- 2026-12-01: Las fechas de ideas y repasos se mandan desde el aparato (no se usa `current_date` de Supabase, que va en UTC).
- 2026-12-01: La regla de categoría "escuela" (EBC/traslado/regreso) va antes que SAAR, porque "EBC · en recesos: … SAAR ligero" es escuela.
- 2026-12-01: Universo de fuerza relativa = 11 ETFs sectoriales de EE. UU. contra SPY (opción A, la eligió Emilio). Lista editable.
- 2026-12-01: Si el stop está arriba de la entrada, la operación es una venta en corto: el resultado se invierte (gana si baja) y se marca "Corto".
- 2026-12-01: Sin alertas de precios. Fuera del bloque de inversión de la rutina solo se muestra una línea discreta con su horario.
- 2026-12-02: Recordatorios por notificaciones de la app vía Supabase (opción A, la eligió Emilio). Un interruptor por nombre de bloque, todos apagados al inicio, aviso 5 min antes. Las llaves VAPID las genera la función y viven en `push_config` (sin acceso desde la app).
