# Fase 4 — Recordatorios y exportar — Diseño

Fecha: 2026-12-01 · Estado: **pendiente de aprobación de Emilio**

## Para qué

- **Recordatorios:** que la app le avise con suavidad cuando va a empezar un bloque de su rutina, para no tener que estar viendo el reloj ni abrir la app. Solo los bloques que él elija.
- **Exportar:** que sus datos sean suyos: poder sacarlos a Excel o CSV cuando quiera.

## Metas, no-metas y anti-metas

**Metas**
- Un aviso 5 minutos antes de cada bloque que tenga el interruptor prendido, aunque la app esté cerrada.
- Si cambia su rutina, los avisos siguen la rutina nueva sin hacer nada más.
- Exportar todo en un solo archivo de Excel, o una sección en CSV.

**No-metas**
- Avisos de precios, de hábitos sin marcar o de repasos pendientes.
- Elegir minutos distintos por bloque o sonidos.
- Cuentas o servicios nuevos (todo vive en su Supabase actual).

**Anti-metas (si pasa esto, fracasó aunque funcione)**
- Avisos repetidos, insistentes o que regañan ("no hiciste…"), contadores rojos en el ícono.
- Avisos prendidos sin que él los haya elegido.

## Restricciones

- iPhone: las notificaciones web solo funcionan con la app **instalada** en la pantalla de inicio y con iOS 16.4 o más. El permiso se pide al tocar un botón.
- Ninguna llave dentro del código ni del repositorio. Emilio no tiene que copiar llaves secretas a mano.
- Gratis: dentro del plan gratuito de Supabase (Edge Functions: 500 mil llamadas al mes; esto usa ~45 mil).
- Hora de Guadalajara (`America/Mexico_City`, sin horario de verano desde 2022).

## Enfoques considerados

| Enfoque | Gana | Pierde |
|---|---|---|
| **A. Notificaciones de la app vía Supabase (elegido por Emilio, 2026-12-01)** | Interruptores dentro de la app; sigue sola a la rutina; gratis; sin cuenta nueva | ~15 min de pasos guiados en Supabase; más piezas |
| B. Archivo de calendario para el iPhone | Muy simple y confiable | Hay que reimportar cada vez que cambia la rutina; llena el Calendario |
| C. Avisos solo con la app abierta | Nada que configurar | En iPhone no sirve: la app cerrada no avisa |

## Cómo funciona (A)

1. **En el aparato (iPhone o compu):** en Ajustes, "Activar avisos en este aparato" pide permiso y registra el aparato (una "suscripción": la dirección a la que se le pueden mandar avisos). Se guarda en Supabase. Cada aparato se activa por separado.
2. **Interruptores:** en Ajustes, una lista con un interruptor por **nombre de bloque** (por ejemplo "Gym" vale para todos los días con gym), con su color y sus días/horas. **Todos apagados al inicio.** Se guardan en Supabase, así que valen para todos sus aparatos.
3. **En Supabase:** cada minuto, un reloj programado (pg_cron) llama a una función (`recordatorios`). La función ve qué bloques empiezan dentro de 4–5 minutos en hora de Guadalajara, revisa sus interruptores y manda el aviso a sus aparatos registrados.
4. **El aviso:** título = nombre del bloque ("Inversión + Anki"); texto = "Empieza a las 15:00". Al tocarlo se abre la app en Hoy. Un aviso por bloque, nunca se repite.
5. **Probar:** botón "Mandar aviso de prueba" que llega a los aparatos activados en unos segundos.

### Piezas en Supabase (las crea Emilio con pasos guiados)
- **SQL** (`supabase/recordatorios.sql`, se pega en el SQL Editor):
  - `recordatorios` (user_id, nombre, activo; único por user_id+nombre), con RLS como las demás tablas.
  - `suscripciones_push` (user_id, endpoint único, p256dh, auth, aparato, creado), con RLS.
  - `avisos_enviados` (user_id, bloque_id, fecha; único) para no mandar dos veces el mismo aviso.
  - `push_config` (una fila: dirección del proyecto, clave del reloj generada al azar, llaves de notificación). **Sin acceso** para la app: solo la función y la base de datos la leen.
  - El reloj de cada minuto (pg_cron + pg_net). Llama a la función solo cuando `push_config` ya tiene la dirección del proyecto, y manda la clave del reloj en un encabezado.
- **Función** `recordatorios` (se pega el código en Edge Functions → editor del panel, con "Verify JWT" apagado; ella misma revisa quién la llama):
  - Llamada del reloj con la clave correcta → manda los avisos que tocan.
  - Llamada de la app con la sesión de Emilio:
    - "llave pública" → la primera vez genera las llaves de notificación (VAPID: el par de llaves que identifica al que manda los avisos) y guarda la dirección del proyecto en `push_config`; luego solo devuelve la llave pública.
    - "prueba" → manda un aviso de prueba a sus aparatos.
  - Si un aparato ya no existe (respuesta 404/410), borra su suscripción.
  - Borra `avisos_enviados` de más de 7 días.
  - Librería: `jsr:@negrel/webpush` (gratis, hecha para Deno).

### En la app
- `sw.js`: escucha `push` (muestra el aviso) y `notificationclick` (abre la app en `#hoy`).
- Ajustes, tarjeta **Recordatorios**:
  - Estado del aparato: "Avisos activos en este aparato" / botón "Activar avisos en este aparato" / "Desactivar".
  - Si el navegador no soporta avisos: "Para recibir avisos en el iPhone, abre la app desde el ícono de tu pantalla de inicio (iOS 16.4 o más)."
  - Si la función aún no existe: mensaje corto que remite a los pasos de configuración.
  - Lista de interruptores por nombre de bloque, en orden de la hora en que aparece por primera vez, con su color y un resumen ("L–V · 15:00").
  - Botón "Mandar aviso de prueba".
- Modo demo: la tarjeta muestra los interruptores (se guardan en el aparato) y explica que los avisos solo funcionan conectado a Supabase.

## Exportar

En Ajustes, tarjeta **Exportar**:
- **"Descargar Excel"**: `sistema-emilio-AAAA-MM-DD.xlsx` con una hoja por sección: Rutina, Reglas, Hábitos, Registro de hábitos, Días, Libros, Ideas, Repasos, Operaciones, Fuerza (símbolos y precios), Estacionalidad, Revisiones, Recordatorios.
- **CSV**: elegir una sección y "Descargar CSV" (un archivo).
- Sin columnas internas (`user_id`, `id`). Donde hay referencias se pone el nombre: hábito en el registro, título del libro en ideas, texto de la idea en repasos.
- Usa SheetJS, que ya se carga solo al importar.

## Casos a cuidar
- Bloque que empieza a las 00:03 → el aviso sale 23:58 del día anterior (se calcula con la hora objetivo, no con la de ahora).
- El reloj se retrasa un minuto → la ventana de 4–5 minutos y `avisos_enviados` evitan perder o repetir avisos.
- Emilio desactiva un aparato → se borra su suscripción; los otros siguen.
- Renombra un bloque en la rutina → el nombre nuevo aparece apagado; el viejo desaparece de la lista (su fila queda guardada sin efecto).

## Decisiones de Claude (Emilio puede corregirlas)
- Un interruptor por nombre de bloque, aviso 5 minutos antes, todos apagados al inicio (Emilio lo vio y no objetó).
- La tarjeta va en Ajustes; no se agrega pantalla nueva.
- La función genera y guarda sus propias llaves, para que Emilio no copie secretos a mano.
- La compu también puede activarse, pero solo avisa con el navegador abierto.

## Lo que decide quien lo construye
- Nombres de columnas, diseño visual de las tarjetas, textos exactos de los mensajes.
- Detalles del SQL y de la función, siempre con RLS y sin llaves en el repositorio.
