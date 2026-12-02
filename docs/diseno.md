# Sistema de Emilio — Documento de diseño

Fecha: 2026-12-01 · Estado: **pendiente de aprobación de Emilio**

## 1. Para qué existe

Emilio (estudiante de Finanzas y Banca, cofundador de SAAR) lleva su rutina, hábitos, lecturas y aprendizaje de trading en una hoja de cálculo. Quiere una app personal, solo para él, que use en el iPhone y en la computadora, y que le **quite distracción**: se abre, le dice qué toca y se cierra.

## 2. Metas, no-metas y anti-metas

**Metas**
- Ver qué bloque de la rutina toca ahora, cuál sigue y cuánto falta.
- Marcar un hábito o registrar algo en menos de 10 segundos.
- Los mismos datos en el iPhone y en la computadora.
- Exportar todo a Excel/CSV cuando quiera.

**No-metas (no se construye)**
- Conexión con brókers, dinero real o ejecución de operaciones.
- Funciones sociales, compartir o feeds.
- Inteligencia artificial dentro de la app (por ahora).

**Anti-metas (si pasa esto, fracasó aunque funcione)**
- Rachas, medallas, confeti o cualquier cosa que genere ansiedad o enganche.
- Alertas de precios o notificaciones que no pidió.
- Pantallas de más. Ante la duda, no se agrega y se le pregunta.

## 3. Restricciones

- Emilio no programa: todo se le explica en español sencillo, por fases, con su visto bueno entre cada una.
- Gratis o casi gratis. Preguntar antes de cualquier cosa de paga, de crear cuentas, de borrar archivos o de publicar.
- Ninguna contraseña ni llave dentro del código.
- La hoja contiene información muy personal: **nunca va dentro del código ni del repositorio**. Entra a la app por la pantalla de importar.
- iPhone: se instala desde Safari ("Compartir → Agregar a pantalla de inicio"). Las notificaciones web en iPhone solo funcionan con la app instalada (iOS 16.4 o más).

## 4. Enfoques considerados

| Enfoque | Gana | Pierde |
|---|---|---|
| A. Todo guardado en el aparato (como Mi Boutique) | Gratis, sin cuentas, funciona sin internet | Celular y compu no comparten datos |
| **B. Supabase (elegido por Emilio)** | Mismos datos en los dos aparatos, respaldo automático, inicio de sesión con contraseña desde el día 1 | Cuenta gratuita en Supabase; necesita internet para guardar; el proyecto gratuito se pausa si pasa 7 días sin uso |
| C. Google Sheets como base de datos | Los datos se quedan en su hoja | Lento y frágil |

Elegido: **B, desde la Fase 1**. Con esto, el punto de "privada con contraseña" de la Fase 4 queda resuelto desde el inicio.

## 5. Cómo está hecha

- **App:** página web instalable (PWA) en HTML, CSS y JavaScript, sin herramientas de compilación. Mismo estilo de trabajo que Mi Boutique.
- **Dónde vive el código:** GitHub Pages, en la cuenta de GitHub de Emilio (aprobado por él). El código es público, pero no contiene datos.
- **Dónde viven los datos:** Supabase (base de datos Postgres + inicio de sesión).
  - Inicio de sesión con correo y contraseña. Se **desactivan los registros nuevos**, para que nadie más pueda crear cuenta.
  - Cada tabla tiene una regla de seguridad (RLS): solo el usuario dueño puede leer o escribir sus filas.
  - La dirección del proyecto y la llave pública de Supabase **no van en el código**. La app las pide una sola vez en cada aparato, en una pantalla de configuración, y las guarda ahí mismo.
  - Las tablas se crean con un archivo SQL (`supabase/esquema.sql`) que Emilio pega en el editor SQL de Supabase, siguiendo pasos guiados.
- **Sin internet:** la app muestra lo último que cargó y avisa con claridad que no pudo guardar. *(Decisión de Claude: guardar sin conexión y sincronizar después queda fuera, para mantenerlo simple.)*
- **Hora:** la del aparato (Guadalajara).
- **Excel:** importar y exportar con la librería gratuita SheetJS, incluida en el proyecto.

## 6. Pantallas

Barra inferior con 5 botones, más un engrane arriba:

1. **Hoy:** bloque actual con color y cuenta regresiva, el bloque siguiente, las 3 prioridades del día y la lista de hábitos del día con el % al momento. Al tocar el bloque se abre la **Rutina**: la semana editable y las reglas. En el bloque de "Cierre del día" aparece la caja para escribir las 3 prioridades de mañana.
2. **Hábitos:** el día de hoy con nota corta, y un calendario del mes con cada día pintado según su % (más intenso = más alto). Al tocar un día, se ve o se corrige.
3. **Lecturas:** lista por estado (Leyendo / Por leer / Comprar en la FIL / Terminado). En cada libro: escribir las 3 ideas de la sesión. Arriba, "Repaso de hoy (N)" cuando hay ideas pendientes.
4. **Inversión (Fase 3):** bitácora con su resumen, fuerza relativa y estacionalidad.
5. **Semana:** la revisión del domingo, con una parte automática y otra que escribe Emilio, más la gráfica de su evolución.
6. **Engrane (Ajustes):** importar la hoja, exportar, modo claro/oscuro/automático, cerrar sesión y, en la Fase 4, recordatorios.

**Colores por tipo:** azul = SAAR · verde azulado = campo · verde = salud/gym · morado = escuela · amarillo = casa/familia · naranja = aprendizaje/inversión · gris = descanso.

## 7. Datos (tablas en Supabase)

Todas llevan `user_id` (el dueño) y la regla de seguridad.

- `rutina_bloques`: día (1=lunes … 7=domingo), hora inicio, hora fin, texto, categoría (color).
- `reglas`: orden, texto.
- `habitos`: nombre, orden, días en que aplica, activo.
- `registros_habitos`: fecha, hábito, hecho (una fila por hábito y día).
- `dias`: fecha, nota, prioridad 1, 2 y 3.
- `libros`: título, autor, estado, para qué, prioridad, fecha de inicio, fecha de fin.
- `ideas`: libro, fecha, texto, nivel de repaso, próximo repaso, dominada.
- `repasos`: idea, fecha, recordó sí/no (historial).
- `operaciones`: fecha, sector, emisora/ETF, tesis, precio de entrada, cantidad, stop, precio de salida, fecha de salida, lección.
- `ajustes`: capital inicial virtual, tema.
- `simbolos` y `precios_semanales`: para la fuerza relativa (Fase 3).
- `estacionalidad`: mes o fecha, patrón, fuente (página del libro), notas (Fase 3).
- `revisiones`: lunes de la semana, horas reales en SAAR, qué funcionó, qué no, ajuste, ánimo 1–10.

## 8. Reglas de cálculo

- **Puntaje de hábitos del día** = hábitos cumplidos ÷ hábitos que aplican ese día. *(Decisión de Claude, basada en la rutina de la hoja; editable en la app.)*
  - Lunes a viernes aplican los 10.
  - Sábado no aplican Lectura ni Inversión + Anki (ese día toca social/familia).
  - Domingo no aplican SAAR bloque 1, SAAR bloque 2/campo, Gym ni Inversión + Anki.
- **Cómo se repasa (decisión de Emilio, 2026-12-01: opción B, "ocultas primero"):** la app no muestra la idea. Primero da la pista: libro + fecha de la sesión + cuántas ideas toca recordar. Emilio intenta recordarlas sin ver, toca "Mostrar" y marca cada idea como "la recordé" o "no la recordé".
- **Repaso espaciado:** al guardar una idea, el primer repaso es en 1 día. Si la recuerda, pasa al siguiente intervalo (1 → 3 → 7 → 14 → 30 días). Si la recuerda en el de 30 días, queda "dominada" y ya no vuelve. Si no la recuerda, regresa a 1 día. *(Decisión de Claude.)*
- **Bitácora de operaciones:**
  - Monto = precio de entrada × cantidad.
  - Resultado $ = (salida − entrada) × cantidad.
  - Resultado % = salida ÷ entrada − 1.
  - Tesis y stop son obligatorios.
  - Si el stop está arriba de la entrada, es una venta en corto: el resultado se invierte (se gana si el precio baja). *(Decisión de Claude, 2026-12-01.)*
  - Resumen: capital actual = capital inicial + suma de resultados cerrados. % ganadoras = cerradas con ganancia ÷ cerradas.
- **Fuerza relativa (Fase 3):** con los precios que Emilio captura cada semana, para 1, 3 y 6 meses: FR = (1 + rendimiento del sector) ÷ (1 + rendimiento del índice) − 1. Se ordena del más fuerte al más débil según el promedio de los tres periodos. *(Decisión de Claude; se revisa contra el libro de Carr en la Fase 3.)* **Universo (decisión de Emilio, 2026-12-01: opción A):** los 11 ETFs sectoriales de EE. UU. contra SPY (S&P 500), como en el libro de Carr: XLK, XLF, XLV, XLY, XLP, XLE, XLI, XLB, XLU, XLRE y XLC. La lista se puede editar después. La Bolsa Virtual cubre EE. UU., México, España y otros mercados con CFDs.
  - Periodos: 1 mes = 4 semanas, 3 meses = 13 y 6 meses = 26. Para cada uno se usa la captura más cercana a esa fecha, con 7 días de tolerancia. Si no hay captura, sale "—".
  - Se pueden capturar fechas pasadas para llenar el historial de golpe.
- **Riesgo de cada operación** = (entrada − stop) × cantidad, y su % del capital actual. Se muestra al registrarla, para ver cuánto pierdes si toca el stop. *(Decisión de Claude, siguiendo el manejo de riesgo de Carr.)*
- **Bloque de inversión:** fuera del bloque de inversión de la rutina, la pantalla Inversión muestra una línea discreta: "Tu bloque de inversión es a las 15:00". No hay alertas ni notificaciones. *(Decisión de Claude.)*
- **Revisión semanal:** la semana va de lunes a domingo. Se llenan solos el promedio de hábitos, las operaciones de la semana y los libros con ideas esa semana, o empezados o terminados en ella (según sus fechas de inicio y fin).
- **Fechas de libros:** al pasar un libro a "Leyendo", se pone hoy como inicio si no tenía; al pasarlo a "Terminado", se pone hoy como fin si no tenía. *(Decisión de Claude.)*

## 9. Importar la hoja

- **Rutina:** cada rango de hora × día se vuelve un bloque. La categoría se deduce del texto (SAAR → azul, Campo → verde azulado, Gym/MTB/bici/caminar → verde, EBC/traslado → morado, Casa/familia/comer/social → amarillo, Lectura/Inversión → naranja, Libre/Pausa/Dormir/Descanso → gris). Se puede corregir a mano. Los bloques con "—" se omiten.
- **Reglas:** las 7 de "Reglas con costo".
- **Hábitos:** los 10 de la pestaña Hábitos, con los días en que aplican del punto 8. Las marcas de diciembre están vacías, así que no se importan registros.
- **Lecturas:** los 14 libros con estado, autor, prioridad y para qué.
- **Trading y Revisión semanal:** están vacías; solo se importan si tienen filas.
- Importar dos veces no duplica: pregunta si reemplazar.

## 10. Fases

- **Fase 1:** cuenta de Supabase, tablas, inicio de sesión, importar la hoja, Hoy + Rutina + Hábitos, instalable en el iPhone, publicada en GitHub Pages.
- **Fase 2:** Lecturas + repaso espaciado + Revisión semanal.
- **Fase 3:** Inversión (bitácora, fuerza relativa con captura manual, estacionalidad).
- **Fase 4** (diseño detallado en `docs/superpowers/specs/2026-12-01-fase-4-design.md`)**:** recordatorios por bloque, cada uno con su interruptor (notificaciones web de la app instalada, enviadas por una función programada de Supabase; se confirma con Emilio antes de crear cualquier cosa), y exportar a Excel/CSV.

## 11. Lo que decide quien lo construye

- Tipografía, espaciados y diseño visual dentro de lo "limpio y sobrio".
- Estructura de archivos, nombres y detalles del SQL.
- Pruebas: Claude prueba las pantallas con datos de prueba en la computadora. El inicio de sesión real lo prueba Emilio, porque Claude no escribe sus contraseñas.
