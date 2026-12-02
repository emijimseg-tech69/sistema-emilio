// Ajustes: importar la hoja, exportar, recordatorios, tema y cuenta.
import { db, config, esDemo, correoSesion, salir, borrarConfig } from '../api.js';
import { leerLibro } from '../importar.js';
import { fechaClave, filasExport, nombresDeBloques, CATEGORIAS } from '../logic.js';
import * as D from '../datos.js';
import * as Avisos from '../avisos.js';
import { h, aviso, DIAS_LARGOS } from '../ui.js';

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

// ───────────── Recordatorios ─────────────
function tarjetaRecordatorios() {
  const estado = h('div', { class: 'estado-avisos' });
  const lista = h('div');

  const ocupado = (boton, fn) => async () => {
    boton.disabled = true;
    try { await fn(); } catch (e) { aviso(e.message, 'error'); }
    boton.disabled = false;
  };

  async function pintarEstado() {
    if (esDemo()) {
      estado.replaceChildren(h('p', { class: 'vacio texto-chico' }, 'En modo demo los avisos no llegan. Puedes elegir los bloques; los avisos funcionan conectado a Supabase.'));
      return;
    }
    if (!Avisos.soporta()) {
      estado.replaceChildren(h('p', { class: 'vacio texto-chico' }, 'Para recibir avisos en el iPhone, abre la app desde su ícono en tu pantalla de inicio (iOS 16.4 o más).'));
      return;
    }
    if (Avisos.permisoNegado()) {
      estado.replaceChildren(h('p', { class: 'vacio texto-chico' }, 'Los avisos están bloqueados para esta app. En el iPhone: Configuración → Notificaciones → Sistema de Emilio. En la compu: el candado junto a la dirección de la página.'));
      return;
    }
    let sub = await Avisos.suscripcionActual();
    if (sub) {
      // El aparato cree que está activo: confirmar que Supabase también lo tiene (si no, se repara solo).
      try { await Avisos.asegurarRegistro(sub); }
      catch (e) { aviso(e.message, 'error'); await sub.unsubscribe().catch(() => {}); sub = null; }
    }
    if (sub) {
      const probar = h('button', { class: 'boton secundario' }, 'Mandar aviso de prueba');
      probar.onclick = ocupado(probar, async () => {
        const n = await Avisos.probar();
        aviso(n ? 'Listo: el aviso va en camino.' : 'El aviso no salió. Toca "Desactivar aquí" y luego "Activar" otra vez.', n ? undefined : 'error');
      });
      const quitar = h('button', { class: 'boton peligro' }, 'Desactivar aquí');
      quitar.onclick = ocupado(quitar, async () => { await Avisos.desactivar(); aviso('Avisos desactivados en este aparato'); await pintarEstado(); });
      estado.replaceChildren(h('p', { class: 'activos' }, '✓ Avisos activos en este aparato'), h('div', { class: 'acciones', style: { marginTop: '6px' } }, probar, quitar));
    } else {
      const activar = h('button', { class: 'boton' }, 'Activar avisos en este aparato');
      activar.onclick = ocupado(activar, async () => { await Avisos.activar(); aviso('Avisos activados'); await pintarEstado(); });
      estado.replaceChildren(h('div', { class: 'acciones', style: { marginTop: 0 } }, activar));
    }
  }

  async function pintarLista() {
    let bloques, guardados;
    try { [bloques, guardados] = await Promise.all([D.bloques(), db.listar('recordatorios')]); }
    catch (e) {
      const faltaTabla = /recordatorios/.test(e.message) && /(find|exist)/i.test(e.message);
      lista.replaceChildren(h('p', { class: 'vacio texto-chico' }, faltaTabla
        ? 'Falta preparar Supabase para los recordatorios (el archivo recordatorios.sql).' : e.message));
      return;
    }
    const prendidos = new Set(guardados.filter(r => r.activo).map(r => r.nombre));
    const nombres = nombresDeBloques(bloques);
    if (!nombres.length) { lista.replaceChildren(h('p', { class: 'vacio texto-chico' }, 'Primero importa tu rutina.')); return; }
    lista.replaceChildren(h('ul', { class: 'interruptores' }, nombres.map(n => {
      const casilla = h('input', { type: 'checkbox', role: 'switch', checked: prendidos.has(n.nombre), 'aria-label': `Aviso de ${n.nombre}` });
      casilla.addEventListener('change', async () => {
        try { await db.upsert('recordatorios', [{ nombre: n.nombre, activo: casilla.checked }], 'user_id,nombre'); }
        catch (e) { casilla.checked = !casilla.checked; aviso(e.message, 'error'); }
      });
      return h('li', {}, h('label', {},
        h('i', { style: { '--color': CATEGORIAS[n.categoria]?.color || 'var(--descanso)' } }),
        h('span', {}, h('b', {}, n.nombre), h('small', {}, n.resumen)),
        casilla));
    })));
  }

  pintarEstado().catch(e => aviso(e.message, 'error'));
  pintarLista();
  return h('section', { class: 'tarjeta' },
    h('h2', {}, 'Recordatorios'),
    h('p', { class: 'vacio texto-chico' }, 'Un aviso 5 minutos antes del bloque. Prende solo los que quieras.'),
    estado, lista);
}

// ───────────── Exportar ─────────────
// [hoja, tabla, orden]
const SECCIONES = [
  ['Rutina', 'rutina_bloques', 'dia.asc,inicio.asc'],
  ['Reglas', 'reglas', 'orden.asc'],
  ['Hábitos', 'habitos', 'orden.asc'],
  ['Registro de hábitos', 'registros_habitos', 'fecha.asc,id.asc'],
  ['Días', 'dias', 'fecha.asc'],
  ['Libros', 'libros', 'id.asc'],
  ['Ideas', 'ideas', 'fecha.asc,id.asc'],
  ['Repasos', 'repasos', 'fecha.asc,id.asc'],
  ['Operaciones', 'operaciones', 'fecha.asc,id.asc'],
  ['Símbolos', 'simbolos', 'id.asc'],
  ['Precios', 'precios_semanales', 'fecha.asc,id.asc'],
  ['Estacionalidad', 'estacionalidad', 'id.asc'],
  ['Revisiones', 'revisiones', 'semana.asc'],
  ['Recordatorios', 'recordatorios', 'nombre.asc'],
];

/** Todas las filas de una tabla (Supabase entrega máximo 1000 por vez). */
async function todas(tabla, orden) {
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const parte = await db.listar(tabla, { orden, extra: esDemo() ? {} : { limit: '1000', offset: String(desde) } });
    filas.push(...parte);
    if (esDemo() || parte.length < 1000) return filas;
  }
}

/** { hoja: filas listas para Excel }. Las referencias se cambian por nombres. */
async function datosParaExportar(soloHoja) {
  const elegidas = SECCIONES.filter(([hoja]) => !soloHoja || hoja === soloHoja);
  const crudo = {};
  for (const [, tabla, orden] of elegidas) {
    try { crudo[tabla] = await todas(tabla, orden); }
    catch (e) { if (tabla === 'recordatorios') crudo[tabla] = []; else throw e; } // aún sin crear en Supabase
  }
  const mapa = async (tabla, campo) => Object.fromEntries((crudo[tabla] || await todas(tabla, 'id.asc')).map(x => [x.id, x[campo]]));
  const dias = Object.fromEntries(DIAS_LARGOS.map((d, i) => [i + 1, d]));
  const cambios = {
    rutina_bloques: { dia: ['dia', dias] },
    registros_habitos: crudo.registros_habitos && { habito_id: ['habito', await mapa('habitos', 'nombre')] },
    ideas: crudo.ideas && { libro_id: ['libro', await mapa('libros', 'titulo')] },
    repasos: crudo.repasos && { idea_id: ['idea', await mapa('ideas', 'texto')] },
  };
  return Object.fromEntries(elegidas.map(([hoja, tabla]) => [hoja, filasExport(crudo[tabla], cambios[tabla] || {})]));
}

function descargar(blob, nombre) {
  const a = h('a', { href: URL.createObjectURL(blob), download: nombre });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

function tarjetaExportar() {
  const hoy = fechaClave(new Date());
  const conBoton = (boton, fn) => async () => {
    const texto = boton.textContent;
    boton.disabled = true; boton.textContent = 'Preparando…';
    try { await fn(); } catch (e) { aviso(e.message, 'error'); }
    boton.disabled = false; boton.textContent = texto;
  };
  const excel = h('button', { class: 'boton' }, 'Descargar Excel');
  excel.onclick = conBoton(excel, async () => {
    const [XLSX, datos] = await Promise.all([cargarXLSX(), datosParaExportar()]);
    const libro = XLSX.utils.book_new();
    for (const [hoja, filas] of Object.entries(datos)) XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filas), hoja);
    XLSX.writeFile(libro, `sistema-emilio-${hoy}.xlsx`);
  });
  const seccion = h('select', { 'aria-label': 'Sección para CSV' }, SECCIONES.map(([hoja]) => h('option', { value: hoja }, hoja)));
  const csv = h('button', { class: 'boton secundario' }, 'Descargar CSV');
  csv.onclick = conBoton(csv, async () => {
    const [XLSX, datos] = await Promise.all([cargarXLSX(), datosParaExportar(seccion.value)]);
    const texto = XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(datos[seccion.value]));
    const nombre = seccion.value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-');
    descargar(new Blob(['﻿' + texto], { type: 'text/csv;charset=utf-8' }), `sistema-emilio-${nombre}-${hoy}.csv`);
  });
  return h('section', { class: 'tarjeta' },
    h('h2', {}, 'Exportar'),
    h('p', { class: 'vacio texto-chico' }, 'Todos tus datos en un archivo de Excel, una hoja por sección. O una sola sección en CSV.'),
    h('div', { class: 'acciones', style: { marginTop: 0 } }, excel),
    h('div', { class: 'fila-csv' }, seccion, csv));
}

export async function render(el) {
  el.append(tarjetaRecordatorios());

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

  el.append(tarjetaExportar());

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

  el.append(h('p', { class: 'pie' }, 'Sistema de Emilio'));
}
