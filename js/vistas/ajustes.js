// Ajustes: importar la hoja, tema y cuenta.
import { db, config, esDemo, correoSesion, salir, borrarConfig } from '../api.js';
import { leerLibro } from '../importar.js';
import { h, aviso } from '../ui.js';

const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';

function cargarXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = SHEETJS;
    s.onload = () => ok(window.XLSX);
    s.onerror = () => mal(new Error('No se pudo cargar el lector de Excel. Revisa tu conexión.'));
    document.head.append(s);
  });
}

export async function leerArchivo(archivo) {
  const XLSX = await cargarXLSX();
  const libro = XLSX.read(await archivo.arrayBuffer());
  const hojas = {};
  for (const nombre of libro.SheetNames) {
    hojas[nombre] = XLSX.utils.sheet_to_json(libro.Sheets[nombre], { header: 1, raw: true, defval: null });
  }
  return leerLibro(hojas);
}

const enTrozos = (xs, n = 200) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Escribe lo importado. Rutina y reglas se reemplazan; hábitos y libros se actualizan por nombre o título. */
export async function guardarImportacion(datos, paso = () => {}) {
  paso('Rutina…');
  if (datos.bloques.length) {
    await db.borrar('rutina_bloques', { id: 'not.is.null' });
    for (const t of enTrozos(datos.bloques)) await db.insertar('rutina_bloques', t);
  }
  paso('Reglas…');
  if (datos.reglas.length) {
    await db.borrar('reglas', { id: 'not.is.null' });
    await db.insertar('reglas', datos.reglas);
  }
  paso('Hábitos…');
  if (datos.habitos.length) {
    await db.upsert('habitos', datos.habitos.map(x => ({ ...x, activo: true })), 'user_id,nombre');
  }
  const ids = Object.fromEntries((await db.listar('habitos')).map(x => [x.nombre, x.id]));
  const registros = datos.registros.filter(r => ids[r.nombre])
    .map(r => ({ fecha: r.fecha, habito_id: ids[r.nombre], hecho: true }));
  for (const t of enTrozos(registros)) await db.upsert('registros_habitos', t, 'user_id,fecha,habito_id');
  for (const t of enTrozos(datos.notas)) await db.upsert('dias', t, 'user_id,fecha');
  paso('Libros…');
  for (const t of enTrozos(datos.libros)) await db.upsert('libros', t, 'user_id,titulo');
}

export async function render(el) {
  // ── Importar ──
  const archivo = h('input', { type: 'file', accept: '.xlsx,.xls', class: 'campo', 'aria-label': 'Archivo de Excel' });
  const resumen = h('div');
  archivo.addEventListener('change', async () => {
    resumen.replaceChildren(h('p', { class: 'vacio' }, 'Leyendo…'));
    try {
      const datos = await leerArchivo(archivo.files[0]);
      mostrarResumen(datos);
    } catch (e) { resumen.replaceChildren(); aviso(e.message, 'error'); }
  });

  function mostrarResumen(datos) {
    const boton = h('button', { class: 'boton ancho' }, 'Importar');
    boton.addEventListener('click', async () => {
      const yaHay = (await db.listar('rutina_bloques', { extra: { limit: '1' } })).length > 0;
      if (yaHay && !confirm('Ya tienes una rutina guardada. ¿Reemplazar la rutina y las reglas con las de la hoja? Tus hábitos marcados no se borran.')) return;
      boton.disabled = true;
      try {
        await guardarImportacion(datos, t => { boton.textContent = `Guardando ${t}`; });
        aviso('¡Listo! Tu hoja quedó importada.');
        location.hash = '#hoy';
      } catch (e) { aviso(e.message, 'error'); boton.disabled = false; boton.textContent = 'Importar'; }
    });
    resumen.replaceChildren(
      h('ul', { class: 'resumen-import' },
        h('li', {}, `${datos.bloques.length} bloques de rutina`),
        h('li', {}, `${datos.reglas.length} reglas`),
        h('li', {}, `${datos.habitos.length} hábitos${datos.registros.length ? ` y ${datos.registros.length} marcas` : ''}`),
        h('li', {}, `${datos.libros.length} libros`)),
      h('div', { class: 'acciones' }, boton));
  }

  el.append(h('section', { class: 'tarjeta' },
    h('h2', {}, 'Importar mi hoja'),
    h('p', { class: 'vacio', style: { fontSize: '14px', marginBottom: '10px' } },
      'Elige el archivo de Excel "Sistema de Emilio". Trae tu rutina, reglas, hábitos y libros.'),
    archivo, resumen));

  // ── Apariencia ──
  const temas = [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']];
  const segmentos = h('div', { class: 'segmentos', role: 'radiogroup', 'aria-label': 'Apariencia' });
  const pintarTemas = () => {
    const actual = localStorage.getItem('se.tema') || 'auto';
    segmentos.replaceChildren(...temas.map(([k, nombre]) => h('button', {
      class: k === actual ? 'activo' : '', role: 'radio', 'aria-checked': String(k === actual),
      onclick: () => {
        localStorage.setItem('se.tema', k);
        if (k === 'auto') delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = k;
        pintarTemas();
      },
    }, nombre)));
  };
  pintarTemas();
  el.append(h('section', { class: 'tarjeta' }, h('h2', {}, 'Apariencia'), segmentos));

  // ── Cuenta ──
  const destino = esDemo() ? 'Modo demo: los datos viven solo en este aparato.' : `Conectado a ${new URL(config().url).host}`;
  el.append(h('section', { class: 'tarjeta' },
    h('h2', {}, 'Cuenta'),
    h('p', { class: 'vacio' }, destino),
    !esDemo() && h('p', { class: 'vacio' }, correoSesion()),
    h('div', { class: 'acciones' },
      !esDemo() && h('button', { class: 'boton secundario', onclick: async () => { await salir(); location.hash = ''; window.dispatchEvent(new Event('se:recargar')); } }, 'Cerrar sesión'),
      h('button', { class: 'boton peligro', onclick: () => {
        if (!confirm('¿Cambiar la conexión? Tendrás que volver a capturar la URL y la llave.')) return;
        borrarConfig(); location.hash = ''; window.dispatchEvent(new Event('se:recargar'));
      } }, 'Cambiar conexión'))));

  el.append(h('p', { class: 'pie' }, 'Sistema de Emilio · Fase 1'));
}
