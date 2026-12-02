// Inversión (dinero virtual): bitácora, fuerza relativa por sector (Carr) y estacionalidad (Cava).
// No se conecta a ningún bróker ni manda alertas.
import { db } from '../api.js';
import * as D from '../datos.js';
import {
  fechaClave, deClave, diaSemana, aMinutos, sumarDias, numero,
  resultadoOperacion, riesgoOperacion, resumenBitacora, fuerzaRelativa, esCorto,
} from '../logic.js';
import { h, aviso, alSalir } from '../ui.js';

const SECTORES = ['Financiero', 'Consumo básico', 'Consumo discrecional', 'Industrial', 'Materiales', 'Energía',
  'Tecnología', 'Comunicaciones', 'Telecomunicaciones', 'Salud', 'FIBRAs / bienes raíces', 'Servicios públicos'];

const ETFS_CARR = [
  { simbolo: 'SPY', nombre: 'S&P 500', sector: null, es_indice: true },
  { simbolo: 'XLK', nombre: 'Technology Select Sector', sector: 'Tecnología' },
  { simbolo: 'XLF', nombre: 'Financial Select Sector', sector: 'Financiero' },
  { simbolo: 'XLV', nombre: 'Health Care Select Sector', sector: 'Salud' },
  { simbolo: 'XLY', nombre: 'Consumer Discretionary Select Sector', sector: 'Consumo discrecional' },
  { simbolo: 'XLP', nombre: 'Consumer Staples Select Sector', sector: 'Consumo básico' },
  { simbolo: 'XLE', nombre: 'Energy Select Sector', sector: 'Energía' },
  { simbolo: 'XLI', nombre: 'Industrial Select Sector', sector: 'Industrial' },
  { simbolo: 'XLB', nombre: 'Materials Select Sector', sector: 'Materiales' },
  { simbolo: 'XLU', nombre: 'Utilities Select Sector', sector: 'Servicios públicos' },
  { simbolo: 'XLRE', nombre: 'Real Estate Select Sector', sector: 'FIBRAs / bienes raíces' },
  { simbolo: 'XLC', nombre: 'Communication Services Select Sector', sector: 'Comunicaciones' },
];

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const fmtCorta = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' });
const corta = k => fmtCorta.format(deClave(k)).replace('.', '');
const dinero = n => (n === null || n === undefined ? '—'
  : `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const conSigno = (n, sufijo = '') => (n === null || n === undefined ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('es-MX', { maximumFractionDigits: 2 })}${sufijo}`);
const decimal = (valor, etiqueta, placeholder = '') =>
  h('input', { type: 'text', inputmode: 'decimal', value: valor ?? '', placeholder, 'aria-label': etiqueta });

async function intentar(fn, ok = 'Guardado') {
  try { await fn(); if (ok) aviso(ok); return true; } catch (e) { aviso(e.message, 'error'); return false; }
}

export async function render(el, param) {
  const seccion = ['fuerza', 'estacionalidad'].includes(param) ? param : 'bitacora';
  el.append(h('nav', { class: 'segmentos seg-links', 'aria-label': 'Secciones de inversión' },
    [['bitacora', 'Bitácora', '#inversion'], ['fuerza', 'Fuerza relativa', '#inversion/fuerza'], ['estacionalidad', 'Estacionalidad', '#inversion/estacionalidad']]
      .map(([k, nombre, href]) => h('a', { href, class: k === seccion ? 'activo' : '', 'aria-current': k === seccion ? 'page' : null }, nombre))));
  await lineaBloque(el);
  if (seccion === 'fuerza') return fuerza(el);
  if (seccion === 'estacionalidad') return estacionalidad(el);
  return bitacora(el);
}

/** Recordatorio discreto: esto se revisa en el bloque de inversión. Nada de alertas. */
async function lineaBloque(el) {
  try {
    const ahora = new Date(), hoy = diaSemana(ahora), t = ahora.getHours() * 60 + ahora.getMinutes();
    const bloque = (await D.bloques()).find(b => b.dia === hoy && b.categoria === 'aprendizaje' && /inversi/i.test(b.texto));
    let texto = null;
    if (!bloque) texto = 'Hoy no tienes bloque de inversión en tu rutina.';
    else if (t < aMinutos(bloque.inicio) || t >= aMinutos(bloque.fin)) texto = `Tu bloque de inversión es de ${bloque.inicio} a ${bloque.fin}.`;
    if (texto) el.append(h('p', { class: 'linea-bloque' }, texto));
  } catch { /* si no carga la rutina, no pasa nada */ }
}

// ───────────── Bitácora ─────────────
async function bitacora(el) {
  const hoy = fechaClave(new Date());
  const [ops, ajustes] = await Promise.all([
    db.listar('operaciones', { orden: 'fecha.desc,id.desc' }),
    db.listar('ajustes'),
  ]);
  let capital = ajustes[0]?.capital_inicial ?? null;
  let abierto = null; // 'nueva' | `editar-${id}` | `cerrar-${id}`

  const cont = h('div');
  el.append(cont);

  function resumen() {
    const r = resumenBitacora(ops, capital);
    const inputCapital = decimal(capital, 'Capital inicial virtual', 'Escríbelo');
    alSalir(inputCapital, async v => {
      const n = numero(v);
      if (v.trim() && n === null) throw new Error('Escribe solo números.');
      await db.upsert('ajustes', [{ capital_inicial: n }], 'user_id');
      capital = n;
      pintar();
    });
    const caja = (titulo, valor, clase = '') => h('div', {}, h('small', {}, titulo), h('b', { class: clase }, valor));
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Resumen'),
      h('label', { class: 'etiqueta', style: { marginTop: 0 } }, 'Capital inicial (el que te dio La Bolsa Virtual)'), inputCapital,
      h('div', { class: 'resumen', style: { marginTop: '12px' } },
        caja('Resultado', dinero(r.resultado), r.resultado > 0 ? 'pos' : r.resultado < 0 ? 'neg' : ''),
        caja('Capital actual', dinero(r.capitalActual))),
      h('div', { class: 'resumen tres' },
        caja('% ganadoras', r.pctGanadoras === null ? '—' : `${r.pctGanadoras} %`),
        caja('Cerradas', r.cerradas),
        caja('Abiertas', r.abiertas)));
  }

  /** Formulario de operación. modo: 'nueva' | 'editar' | 'cerrar'. */
  function formulario(op, modo) {
    const v = op || { fecha: hoy };
    const fecha = h('input', { type: 'date', value: v.fecha || hoy, 'aria-label': 'Fecha' });
    const sector = h('select', { 'aria-label': 'Sector' },
      h('option', { value: '' }, 'Elige el sector'),
      SECTORES.map(s => h('option', { value: s, selected: v.sector === s }, s)));
    const emisora = h('input', { type: 'text', value: v.emisora || '', placeholder: 'Ej. XLK, WALMEX', autocapitalize: 'characters', 'aria-label': 'Emisora o ETF' });
    const tesis = h('textarea', { rows: 3, placeholder: '¿Por qué este sector ahora?', 'aria-label': 'Tesis' });
    tesis.value = v.tesis || '';
    const entrada = decimal(v.precio_entrada, 'Precio de entrada', '0.00');
    const cantidad = decimal(v.cantidad, 'Cantidad', '0');
    const stop = decimal(v.stop, 'Stop', '0.00');
    const salida = decimal(v.precio_salida, 'Precio de salida', '0.00');
    const fechaSalida = h('input', { type: 'date', value: v.fecha_salida || hoy, 'aria-label': 'Fecha de salida' });
    const leccion = h('textarea', { rows: 2, placeholder: '¿Qué aprendiste?', 'aria-label': 'Lección aprendida' });
    leccion.value = v.leccion || '';
    const info = h('p', { class: 'info-op' });

    const actualizarInfo = () => {
      const e = numero(entrada.value), c = numero(cantidad.value), s = numero(stop.value);
      const partes = [];
      if (modo !== 'cerrar' && e && c) partes.push(`Monto: ${dinero(e * c)}`);
      if (modo !== 'cerrar' && e && c && s) {
        const actual = resumenBitacora(ops, capital).capitalActual;
        const r = riesgoOperacion({ precio_entrada: e, cantidad: c, stop: s }, actual);
        partes.push(`Si toca el stop pierdes ${dinero(r.pesos)}${r.pct !== null ? ` (${r.pct} % del capital)` : ''}`);
      }
      const sal = numero(salida.value);
      if (modo !== 'nueva' && e && c && sal) {
        const r = resultadoOperacion({ precio_entrada: e, cantidad: c, stop: s, precio_salida: sal });
        partes.push(`Resultado: ${dinero(r.pesos)} (${conSigno(r.pct, ' %')})`);
      }
      info.textContent = partes.join(' · ');
    };
    [entrada, cantidad, stop, salida].forEach(i => i.addEventListener('input', actualizarInfo));
    actualizarInfo();

    const guardar = async () => {
      const e = numero(entrada.value), c = numero(cantidad.value), s = numero(stop.value), sal = numero(salida.value);
      if (modo === 'cerrar') {
        if (!sal) return aviso('Escribe el precio de salida.', 'error');
        const ok = await intentar(async () => {
          const cambios = { precio_salida: sal, fecha_salida: fechaSalida.value || hoy, leccion: leccion.value.trim() || null };
          await db.actualizar('operaciones', { id: `eq.${op.id}` }, cambios);
          Object.assign(op, cambios);
        }, 'Operación cerrada');
        if (ok) { abierto = null; pintar(); }
        return;
      }
      if (!emisora.value.trim()) return aviso('Falta la emisora o ETF.', 'error');
      if (!tesis.value.trim()) return aviso('La tesis es obligatoria: ¿por qué este sector ahora?', 'error');
      if (!e || e <= 0 || !c || c <= 0) return aviso('Revisa el precio de entrada y la cantidad.', 'error');
      if (!s || s <= 0) return aviso('El stop es obligatorio: ¿en qué precio sales si te equivocas?', 'error');
      if (s >= e && !confirm('El stop está arriba de la entrada. ¿Es una venta en corto?')) return;
      const datos = {
        fecha: fecha.value || hoy, sector: sector.value || null, emisora: emisora.value.trim().toUpperCase(),
        tesis: tesis.value.trim(), precio_entrada: e, cantidad: c, stop: s,
      };
      if (modo === 'editar' && op.precio_salida != null) {
        if (!sal) return aviso('Escribe el precio de salida (o borra la operación).', 'error');
        Object.assign(datos, { precio_salida: sal, fecha_salida: fechaSalida.value || hoy, leccion: leccion.value.trim() || null });
      }
      const ok = await intentar(async () => {
        if (modo === 'nueva') { const [n] = await db.insertar('operaciones', [datos]); ops.unshift(n); }
        else { await db.actualizar('operaciones', { id: `eq.${op.id}` }, datos); Object.assign(op, datos); }
      });
      if (ok) { abierto = null; pintar(); }
    };
    const borrar = async () => {
      if (!confirm(`¿Borrar la operación de ${op.emisora}? No se puede deshacer.`)) return;
      if (await intentar(() => db.borrar('operaciones', { id: `eq.${op.id}` }), 'Borrada')) {
        ops.splice(ops.indexOf(op), 1); abierto = null; pintar();
      }
    };

    const camposSalida = [
      h('div', { class: 'dos' },
        h('div', {}, h('label', { class: 'etiqueta' }, 'Precio de salida'), salida),
        h('div', {}, h('label', { class: 'etiqueta' }, 'Fecha de salida'), fechaSalida)),
      h('label', { class: 'etiqueta' }, 'Lección aprendida'), leccion,
    ];
    const cuerpo = modo === 'cerrar' ? camposSalida : [
      h('div', { class: 'dos' },
        h('div', {}, h('label', { class: 'etiqueta' }, 'Fecha'), fecha),
        h('div', {}, h('label', { class: 'etiqueta' }, 'Emisora / ETF'), emisora)),
      h('label', { class: 'etiqueta' }, 'Sector'), sector,
      h('label', { class: 'etiqueta' }, 'Tesis (obligatoria)'), tesis,
      h('div', { class: 'tres-campos' },
        h('div', {}, h('label', { class: 'etiqueta' }, 'Entrada'), entrada),
        h('div', {}, h('label', { class: 'etiqueta' }, 'Cantidad'), cantidad),
        h('div', {}, h('label', { class: 'etiqueta' }, 'Stop'), stop)),
      ...(modo === 'editar' && op.precio_salida != null ? camposSalida : []),
    ];
    return h('div', { class: 'editor' }, ...cuerpo, info,
      h('div', { class: 'acciones' },
        h('button', { class: 'boton', onclick: guardar }, modo === 'cerrar' ? 'Cerrar operación' : 'Guardar'),
        h('button', { class: 'boton secundario', onclick: () => { abierto = null; pintar(); } }, 'Cancelar'),
        modo === 'editar' && h('button', { class: 'boton peligro', onclick: borrar }, 'Borrar')));
  }

  function filaAbierta(op) {
    if (abierto === `editar-${op.id}`) return h('li', {}, formulario(op, 'editar'));
    const r = riesgoOperacion(op, resumenBitacora(ops, capital).capitalActual);
    return h('li', { class: 'op' },
      h('div', { class: 'op-cab' }, h('b', {}, op.emisora), h('span', { class: 'meta' }, [esCorto(op) && 'Corto', op.sector, corta(op.fecha)].filter(Boolean).join(' · '))),
      h('div', { class: 'op-datos' },
        `Entrada ${dinero(Number(op.precio_entrada))} × ${Number(op.cantidad)} = ${dinero(op.precio_entrada * op.cantidad)} · Stop ${dinero(Number(op.stop))} · Riesgo ${dinero(r.pesos)}`),
      h('p', { class: 'op-tesis' }, op.tesis),
      abierto === `cerrar-${op.id}` ? formulario(op, 'cerrar') : h('div', { class: 'acciones' },
        h('button', { class: 'boton', onclick: () => { abierto = `cerrar-${op.id}`; pintar(); } }, 'Cerrar'),
        h('button', { class: 'boton secundario', onclick: () => { abierto = `editar-${op.id}`; pintar(); } }, 'Editar')));
  }

  function filaCerrada(op) {
    if (abierto === `editar-${op.id}`) return h('li', {}, formulario(op, 'editar'));
    const r = resultadoOperacion(op);
    return h('li', {}, h('button', { class: 'op op-cerrada', onclick: () => { abierto = `editar-${op.id}`; pintar(); } },
      h('div', { class: 'op-cab' }, h('b', {}, op.emisora),
        h('span', { class: r.pesos > 0 ? 'pos' : r.pesos < 0 ? 'neg' : '' }, `${dinero(r.pesos)} (${conSigno(r.pct, ' %')})`)),
      h('span', { class: 'meta' }, [esCorto(op) && 'Corto', op.sector, `${corta(op.fecha)} → ${op.fecha_salida ? corta(op.fecha_salida) : '—'}`].filter(Boolean).join(' · ')),
      op.leccion && h('span', { class: 'op-tesis' }, `Lección: ${op.leccion}`)));
  }

  function pintar() {
    const abiertas = ops.filter(o => o.precio_salida == null);
    const cerradas = ops.filter(o => o.precio_salida != null);
    cont.replaceChildren(
      resumen(),
      abierto === 'nueva'
        ? h('section', { class: 'tarjeta' }, h('h2', {}, 'Operación nueva'), formulario(null, 'nueva'))
        : h('div', { class: 'acciones centro', style: { marginBottom: '14px' } },
          h('button', { class: 'boton', onclick: () => { abierto = 'nueva'; pintar(); } }, '+ Operación')),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Abiertas', h('span', { class: 'dato' }, abiertas.length || '')),
        abiertas.length ? h('ul', { class: 'ops' }, abiertas.map(filaAbierta)) : h('p', { class: 'vacio' }, 'No tienes operaciones abiertas.')),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Cerradas', h('span', { class: 'dato' }, cerradas.length || '')),
        cerradas.length ? h('ul', { class: 'ops' }, cerradas.map(filaCerrada)) : h('p', { class: 'vacio' }, 'Aún no cierras ninguna operación.')));
  }
  pintar();
}

// ───────────── Fuerza relativa ─────────────
async function fuerza(el) {
  const hoy = fechaClave(new Date());
  let [simbolos, precios] = await Promise.all([
    db.listar('simbolos', { orden: 'id.asc' }),
    db.listar('precios_semanales', { filtros: { fecha: `gte.${sumarDias(hoy, -230)}` }, orden: 'fecha.asc' }),
  ]);
  let editarLista = false;
  const cont = h('div');
  el.append(cont);

  async function cargarCarr() {
    const ok = await intentar(async () => {
      simbolos = await db.upsert('simbolos', ETFS_CARR.map(s => ({ es_indice: false, ...s })), 'user_id,simbolo');
    }, 'Listo: SPY y los 11 sectores');
    if (ok) pintar();
  }

  function tabla() {
    const r = fuerzaRelativa(simbolos, precios);
    const fmt = v => (v === null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`);
    const faltan = r.fecha ? simbolos.filter(s => !precios.some(p => p.fecha === r.fecha && p.simbolo === s.simbolo)).map(s => s.simbolo) : [];
    let fuertes = 0;
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Del más fuerte al más débil', h('span', { class: 'dato' }, r.fecha ? `al ${corta(r.fecha)}` : '')),
      r.faltaIndice && r.fecha && h('p', { class: 'nota aviso-fr' }, 'Falta el precio del índice (SPY) en la última captura.'),
      !r.faltaIndice && faltan.length > 0 && h('p', { class: 'nota aviso-fr' }, `En la captura del ${corta(r.fecha)} faltan: ${faltan.join(', ')}.`),
      h('div', { class: 'tabla-scroll' }, h('table', { class: 'fr' },
        h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', { class: 'izq' }, 'ETF'), h('th', {}, '1m'), h('th', {}, '3m'), h('th', {}, '6m'), h('th', {}, 'Prom.'))),
        h('tbody', {}, r.filas.map((f, i) => {
          const fuerte = f.promedio !== null && fuertes++ < 3;
          return h('tr', { class: fuerte ? 'fuerte' : '' },
            h('td', {}, f.promedio === null ? '' : i + 1),
            h('td', { class: 'izq' }, h('b', {}, f.simbolo), h('small', {}, f.sector || f.nombre || '')),
            h('td', {}, fmt(f.fr[1])), h('td', {}, fmt(f.fr[3])), h('td', {}, fmt(f.fr[6])),
            h('td', { class: 'prom' }, fmt(f.promedio)));
        })))),
      h('p', { class: 'nota' },
        'Cifras en puntos porcentuales contra SPY: arriba de 0, el sector le gana al S&P 500. ',
        'Para 1 mes necesitas capturas de hace 4 semanas; para 3 meses, de hace 13; para 6 meses, de hace 26. ',
        'Puedes capturar fechas pasadas (por ejemplo, de Yahoo Finance) para llenar el historial.'));
  }

  function captura() {
    const fecha = h('input', { type: 'date', value: hoy, max: hoy, 'aria-label': 'Fecha de los precios' });
    const campos = simbolos.map(s => ({ s, input: decimal(null, `Precio de ${s.simbolo}`, '0.00') }));
    const rellenar = () => campos.forEach(({ s, input }) => {
      const p = precios.find(x => x.fecha === fecha.value && x.simbolo === s.simbolo);
      input.value = p ? String(p.precio) : '';
    });
    fecha.addEventListener('change', rellenar);
    rellenar();
    const guardar = async () => {
      const filas = campos.map(({ s, input }) => ({ fecha: fecha.value, simbolo: s.simbolo, precio: numero(input.value) }))
        .filter(f => f.precio && f.precio > 0);
      if (!fecha.value) return aviso('Elige la fecha.', 'error');
      if (!filas.length) return aviso('Escribe al menos un precio.', 'error');
      const ok = await intentar(async () => {
        const guardadas = await db.upsert('precios_semanales', filas, 'user_id,fecha,simbolo');
        precios = precios.filter(p => !(p.fecha === fecha.value && filas.some(f => f.simbolo === p.simbolo)));
        precios.push(...(guardadas.length ? guardadas : filas));
      }, `${filas.length} precios guardados`);
      if (ok) pintar();
    };
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Captura semanal'),
      h('p', { class: 'vacio pista-ideas' }, 'Una vez por semana, en tu bloque de inversión: el precio de cierre de cada uno.'),
      h('label', { class: 'etiqueta', style: { marginTop: 0 } }, 'Fecha'), fecha,
      h('div', { class: 'precios' }, campos.map(({ s, input }) =>
        h('label', { class: 'precio' }, h('span', {}, s.simbolo, s.es_indice && h('small', {}, ' índice')), input))),
      h('div', { class: 'acciones' }, h('button', { class: 'boton', onclick: guardar }, 'Guardar precios')));
  }

  function lista() {
    const simbolo = h('input', { type: 'text', placeholder: 'Símbolo (ej. XLK)', autocapitalize: 'characters', 'aria-label': 'Símbolo' });
    const sector = h('select', { 'aria-label': 'Sector' }, h('option', { value: '' }, 'Sector'), SECTORES.map(s => h('option', { value: s }, s)));
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Mi lista'),
      h('ul', { class: 'lista-simple' }, simbolos.map(s => h('li', {},
        h('span', {}, h('b', {}, s.simbolo), ' ', h('small', {}, s.es_indice ? 'índice' : s.sector || '')),
        !s.es_indice && h('button', { class: 'enlace', onclick: async () => {
          if (!confirm(`¿Quitar ${s.simbolo} de la lista? Sus precios guardados se conservan.`)) return;
          if (await intentar(() => db.borrar('simbolos', { id: `eq.${s.id}` }), 'Quitado')) { simbolos = simbolos.filter(x => x !== s); pintar(); }
        } }, 'Quitar')))),
      h('div', { class: 'dos', style: { marginTop: '10px' } }, simbolo, sector),
      h('div', { class: 'acciones' },
        h('button', { class: 'boton secundario', onclick: async () => {
          const sim = simbolo.value.trim().toUpperCase();
          if (!sim) return aviso('Escribe el símbolo.', 'error');
          if (await intentar(async () => {
            const [n] = await db.insertar('simbolos', [{ simbolo: sim, nombre: sim, sector: sector.value || null, es_indice: false }]);
            simbolos.push(n);
          }, 'Agregado')) pintar();
        } }, '+ Agregar'),
        h('button', { class: 'boton', onclick: () => { editarLista = false; pintar(); } }, 'Listo')));
  }

  function pintar() {
    if (!simbolos.length) {
      cont.replaceChildren(h('section', { class: 'tarjeta' },
        h('h2', {}, 'Fuerza relativa por sector'),
        h('p', {}, 'Compara cada sector contra el S&P 500 a 1, 3 y 6 meses, como en el libro de Michael Carr.'),
        h('div', { class: 'acciones' }, h('button', { class: 'boton', onclick: cargarCarr }, 'Cargar los 11 ETFs de Carr'))));
      return;
    }
    cont.replaceChildren(tabla(), captura(), editarLista ? lista()
      : h('div', { class: 'acciones centro' }, h('button', { class: 'boton secundario', onclick: () => { editarLista = true; pintar(); } }, 'Editar lista')));
  }
  pintar();
}

// ───────────── Estacionalidad ─────────────
async function estacionalidad(el) {
  const patrones = await db.listar('estacionalidad', { orden: 'id.asc' });
  const mesActual = MESES[new Date().getMonth()];
  let abierto = null; // 'nuevo' | id
  const cont = h('div');
  el.append(cont);

  function editor(p) {
    const esMes = !p || MESES.includes(p.cuando);
    const cuando = h('select', { 'aria-label': 'Cuándo' },
      MESES.map(m => h('option', { value: m, selected: p ? p.cuando === m : m === mesActual }, m)),
      h('option', { value: '__otro', selected: !esMes }, 'Otro ciclo…'));
    const otro = h('input', { type: 'text', value: esMes ? '' : p.cuando, placeholder: 'Ej. "Noviembre a abril", "año preelectoral"', 'aria-label': 'Otro ciclo' });
    otro.hidden = esMes;
    cuando.addEventListener('change', () => { otro.hidden = cuando.value !== '__otro'; });
    const patron = h('textarea', { rows: 3, placeholder: '¿Qué suele pasar?', 'aria-label': 'Patrón' });
    patron.value = p?.patron || '';
    const fuente = h('input', { type: 'text', value: p?.fuente || '', placeholder: 'El arte de especular, p. …', 'aria-label': 'Fuente' });
    const notas = h('textarea', { rows: 2, placeholder: 'Notas (opcional)', 'aria-label': 'Notas' });
    notas.value = p?.notas || '';
    const guardar = async () => {
      const c = cuando.value === '__otro' ? otro.value.trim() : cuando.value;
      if (!c) return aviso('Escribe cuándo ocurre.', 'error');
      if (!patron.value.trim()) return aviso('Describe el patrón.', 'error');
      const datos = { cuando: c, patron: patron.value.trim(), fuente: fuente.value.trim() || null, notas: notas.value.trim() || null };
      if (await intentar(async () => {
        if (p) { await db.actualizar('estacionalidad', { id: `eq.${p.id}` }, datos); Object.assign(p, datos); }
        else { const [n] = await db.insertar('estacionalidad', [datos]); patrones.push(n); }
      })) { abierto = null; pintar(); }
    };
    return h('div', { class: 'editor' },
      h('label', { class: 'etiqueta', style: { marginTop: 0 } }, 'Cuándo'), cuando, otro,
      h('label', { class: 'etiqueta' }, 'Patrón'), patron,
      h('label', { class: 'etiqueta' }, 'Fuente'), fuente,
      h('label', { class: 'etiqueta' }, 'Notas'), notas,
      h('div', { class: 'acciones' },
        h('button', { class: 'boton', onclick: guardar }, 'Guardar'),
        h('button', { class: 'boton secundario', onclick: () => { abierto = null; pintar(); } }, 'Cancelar'),
        p && h('button', { class: 'boton peligro', onclick: async () => {
          if (!confirm('¿Borrar este patrón?')) return;
          if (await intentar(() => db.borrar('estacionalidad', { id: `eq.${p.id}` }), 'Borrado')) {
            patrones.splice(patrones.indexOf(p), 1); abierto = null; pintar();
          }
        } }, 'Borrar')));
  }

  const fila = p => h('li', {}, abierto === p.id ? editor(p)
    : h('button', { class: 'fila-idea', onclick: () => { abierto = p.id; pintar(); } },
      h('span', {}, p.patron), (p.fuente || p.notas) && h('small', {}, [p.fuente, p.notas].filter(Boolean).join(' · '))));

  function pintar() {
    const delMes = m => patrones.filter(p => p.cuando === m);
    const otros = patrones.filter(p => !MESES.includes(p.cuando));
    const meses = MESES.filter(m => m !== mesActual && delMes(m).length);
    cont.replaceChildren(...[
      h('section', { class: 'tarjeta este-mes' },
        h('h2', {}, `Este mes · ${mesActual}`),
        delMes(mesActual).length ? h('ul', { class: 'ideas' }, delMes(mesActual).map(fila))
          : h('p', { class: 'vacio' }, `Aún no anotas patrones para ${mesActual.toLowerCase()}.`)),
      abierto === 'nuevo'
        ? h('section', { class: 'tarjeta' }, h('h2', {}, 'Patrón nuevo'), editor(null))
        : h('div', { class: 'acciones centro', style: { marginBottom: '14px' } },
          h('button', { class: 'boton', onclick: () => { abierto = 'nuevo'; pintar(); } }, '+ Patrón')),
      meses.length > 0 && h('section', { class: 'tarjeta' }, h('h2', {}, 'Resto del año'),
        meses.map(m => h('div', { class: 'sesion' }, h('div', { class: 'sesion-fecha' }, m), h('ul', { class: 'ideas' }, delMes(m).map(fila))))),
      otros.length > 0 && h('section', { class: 'tarjeta' }, h('h2', {}, 'Otros ciclos'),
        otros.map(p => h('div', { class: 'sesion' }, h('div', { class: 'sesion-fecha' }, p.cuando), h('ul', { class: 'ideas' }, fila(p))))),
      !patrones.length && h('p', { class: 'nota centro' }, 'Anota aquí las fechas y patrones estacionales que vayas aprendiendo de El arte de especular.'),
    ].filter(Boolean));
  }
  pintar();
}
