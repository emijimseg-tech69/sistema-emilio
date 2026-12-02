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
(Se llena en la Fase 1.)

## Estado
- [x] Fase 0: plan y diseño (2026-12-01). Emilio eligió Supabase desde la Fase 1, tiene iPhone y aprobó publicar en GitHub.
- [ ] Fase 1: Supabase + login + importar hoja + Hoy + Rutina + Hábitos
- [ ] Fase 2: Lecturas + repaso espaciado + Revisión semanal
- [ ] Fase 3: Inversión
- [ ] Fase 4: Recordatorios + exportar

## Decisiones
- 2026-12-01: Supabase desde el inicio en lugar de guardar solo en el aparato (lo pidió Emilio, para tener los mismos datos en el iPhone y en la compu).
- 2026-12-01: Los hábitos que no aplican ese día no cuentan para el % (ver diseño, punto 8).
- 2026-12-01: Sin guardado sin conexión en la Fase 1.
