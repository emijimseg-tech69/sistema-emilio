// Revisión semanal: lo automático (hábitos, operaciones, libros), lo que escribe Emilio y la evolución.
import { db } from '../api.js';
import * as D from '../datos.js';
import { fechaClave, deClave, sumarDias, lunesDe, promedioSemana } from '../logic.js';
import { h, aviso, alSalir, ICONOS } from '../ui.js';

const SEMANAS_GRAFICA = 12;
const fmtCorta = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' });
const corta = k => fmtCorta.format(deClave(k)).replace('.', '');
const rangoTexto = lunes => `${corta(lunes)} – ${corta(sumarDias(lunes, 6))}`;
const dinero = n => n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 });
const SVG = 'http://www.w3.org/2000/svg';

function s(tag, attrs = {}, ...hijos) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  el.append(...hijos);
  return el;
}

/** Barra con las esquinas de arriba redondeadas, apoyada en la base. */
function barra(x, base, ancho, alto) {
  const r = Math.min(4, alto, ancho / 2);
  const y = base - alto;
  return `M${x},${base} V${y + r} Q${x},${y} ${x + r},${y} H${x + ancho - r} Q${x + ancho},${y} ${x + ancho},${y + r} V${base} Z`;
}

export async function render(el) {
  const hoy = fechaClave(new Date());
  const lunesHoy = lunesDe(hoy);
  const primera = sumarDias(lunesHoy, -7 * (SEMANAS_GRAFICA - 1));
  let lunes = lunesHoy;

  const [habitos, registros, revisiones] = await Promise.all([
    D.habitos(),
    D.registrosEntre(primera, sumarDias(lunesHoy, 6)),
    db.listar('revisiones', { filtros: { semana: `gte.${primera}` } }),
  ]);
  const revisionDe = l => revisiones.find(r => r.semana === l) || null;

  const cont = h('div');
  el.append(cont);

  async function pintar() {
    const domingo = sumarDias(lunes, 6);
    const entre = col => [[col, `gte.${lunes}`], [col, `lte.${domingo}`]];
    let abiertas = [], cerradas = [], ideas = [], libros = [];
    try {
      [abiertas, cerradas, ideas, libros] = await Promise.all([
        db.listar('operaciones', { filtros: entre('fecha') }),
        db.listar('operaciones', { filtros: entre('fecha_salida') }),
        db.listar('ideas', { filtros: entre('fecha'), select: 'id,libro_id' }),
        db.listar('libros', { select: 'id,titulo,inicio,fin' }),
      ]);
    } catch (e) { aviso(e.message, 'error'); }

    cont.replaceChildren(navegacion(), automatico(abiertas, cerradas, ideas, libros), formulario(), evolucion());
  }

  function navegacion() {
    const ir = delta => { lunes = sumarDias(lunes, 7 * delta); pintar(); };
    const boton = (dir, etiqueta, deshabilitado) => h('button', {
      'aria-label': etiqueta, html: ICONOS[dir], disabled: deshabilitado, onclick: () => ir(dir === 'atras' ? -1 : 1),
    });
    return h('section', { class: 'tarjeta' }, h('div', { class: 'mes-nav' },
      boton('atras', 'Semana anterior', false),
      h('strong', {}, lunes === lunesHoy ? `Esta semana · ${rangoTexto(lunes)}` : rangoTexto(lunes)),
      boton('adelante', 'Semana siguiente', lunes >= lunesHoy)));
  }

  function automatico(abiertas, cerradas, ideas, libros) {
    const prom = promedioSemana(habitos, registros, lunes, hoy);
    const resultado = cerradas.filter(o => o.precio_salida != null)
      .reduce((t, o) => t + (o.precio_salida - o.precio_entrada) * o.cantidad, 0);

    const domingo = sumarDias(lunes, 6);
    const enSemana = f => f && f >= lunes && f <= domingo;
    const porLibro = new Map();
    for (const i of ideas) porLibro.set(i.libro_id, (porLibro.get(i.libro_id) || 0) + 1);
    const filasLibros = libros
      .filter(l => porLibro.has(l.id) || enSemana(l.inicio) || enSemana(l.fin))
      .map(l => h('li', {}, h('span', {}, l.titulo), h('small', {}, [
        porLibro.has(l.id) && `${porLibro.get(l.id)} ${porLibro.get(l.id) === 1 ? 'idea' : 'ideas'}`,
        enSemana(l.inicio) && 'empezado', enSemana(l.fin) && 'terminado ✓',
      ].filter(Boolean).join(' · '))));

    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Se llena solo'),
      h('div', { class: 'resumen' },
        h('div', {}, h('small', {}, 'Promedio de hábitos'), h('b', {}, prom.pct === null ? '—' : `${prom.pct} %`),
          h('small', {}, prom.dias ? `${prom.dias} ${prom.dias === 1 ? 'día registrado' : 'días registrados'}` : 'sin registros')),
        h('div', {}, h('small', {}, 'Operaciones'), h('b', {}, abiertas.length + cerradas.length ? `${abiertas.length} / ${cerradas.length}` : '—'),
          h('small', {}, abiertas.length + cerradas.length ? `abiertas / cerradas${cerradas.length ? ` · ${dinero(resultado)}` : ''}` : 'sin operaciones'))),
      h('div', { class: 'sub' }, 'Libros'),
      filasLibros.length ? h('ul', { class: 'lista-simple' }, filasLibros)
        : h('p', { class: 'vacio' }, 'Sin ideas ni libros nuevos esta semana.'));
  }

  function formulario() {
    const rev = revisionDe(lunes) || {};
    const guardar = async cambios => {
      const [fila] = await db.upsert('revisiones', [{ semana: lunes, ...cambios }], 'user_id,semana');
      const i = revisiones.findIndex(r => r.semana === lunes);
      if (i >= 0) Object.assign(revisiones[i], fila || cambios); else revisiones.push(fila || { semana: lunes, ...cambios });
    };
    const horas = h('input', { type: 'number', inputmode: 'decimal', min: '0', step: '0.5', value: rev.horas_saar ?? '', placeholder: '0', 'aria-label': 'Horas reales en SAAR' });
    alSalir(horas, async v => { await guardar({ horas_saar: v === '' ? null : Number(v) }); refrescarGrafica(); });
    const texto = (campo, etiqueta, ayuda) => {
      const t = h('textarea', { rows: 2, placeholder: ayuda, 'aria-label': etiqueta });
      t.value = rev[campo] || '';
      alSalir(t, v => guardar({ [campo]: v.trim() || null }));
      return [h('label', { class: 'etiqueta' }, etiqueta), t];
    };
    const animo = h('div', { class: 'animo', role: 'radiogroup', 'aria-label': 'Ánimo del 1 al 10' });
    const pintarAnimo = () => animo.replaceChildren(...Array.from({ length: 10 }, (_, k) => {
      const n = k + 1;
      return h('button', {
        class: (revisionDe(lunes)?.animo === n ? 'activo' : ''), role: 'radio', 'aria-checked': String(revisionDe(lunes)?.animo === n),
        onclick: async () => {
          try { await guardar({ animo: n }); pintarAnimo(); refrescarGrafica(); aviso('Guardado'); }
          catch (e) { aviso(e.message, 'error'); }
        },
      }, n);
    }));
    pintarAnimo();
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Tu revisión'),
      h('label', { class: 'etiqueta' }, 'Horas reales en SAAR'), horas,
      ...texto('funciono', '¿Qué funcionó?', 'Lo que salió bien esta semana'),
      ...texto('no_funciono', '¿Qué no funcionó?', 'Lo que se atoró'),
      ...texto('ajuste', 'Ajuste para la próxima semana', 'Un cambio concreto'),
      h('label', { class: 'etiqueta' }, 'Ánimo (1 a 10)'), animo);
  }

  // ── Evolución: tres filas pequeñas, cada una con su propia escala ──
  const tarjetaGrafica = h('section', { class: 'tarjeta' });
  function refrescarGrafica() { tarjetaGrafica.replaceChildren(...contenidoGrafica()); }
  function evolucion() { refrescarGrafica(); return tarjetaGrafica; }

  function contenidoGrafica() {
    const semanas = Array.from({ length: SEMANAS_GRAFICA }, (_, k) => sumarDias(primera, 7 * k));
    const filas = [
      { nombre: 'Hábitos', color: 'var(--salud)', max: 100, fmt: v => `${v} %`,
        valor: l => promedioSemana(habitos, registros, l, hoy).pct },
      { nombre: 'Ánimo', color: 'var(--aprendizaje)', max: 10, fmt: v => `${v}/10`,
        valor: l => revisionDe(l)?.animo ?? null },
      { nombre: 'Horas SAAR', color: 'var(--saar)', fmt: v => `${v} h`,
        valor: l => (revisionDe(l)?.horas_saar != null ? Number(revisionDe(l).horas_saar) : null) },
    ];
    const W = 300, H = 44, base = H - 1, slot = W / SEMANAS_GRAFICA, ancho = 14;
    const contenido = filas.map(f => {
      const valores = semanas.map(l => ({ l, v: f.valor(l) }));
      const max = f.max || Math.max(10, ...valores.map(x => x.v ?? 0));
      const elegido = valores.find(x => x.l === lunes)?.v;
      const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'mini', role: 'img',
        'aria-label': `${f.nombre}, últimas ${SEMANAS_GRAFICA} semanas: ` +
          valores.map(x => `${rangoTexto(x.l)} ${x.v == null ? 'sin dato' : f.fmt(x.v)}`).join('; ') });
      svg.append(s('line', { x1: 0, x2: W, y1: base + 0.5, y2: base + 0.5, class: 'base' }));
      valores.forEach((x, i) => {
        const cx = i * slot + (slot - ancho) / 2;
        const g = s('g', { class: 'barra' + (x.l === lunes ? ' elegida' : ''), onclick: () => { lunes = x.l; pintar(); } },
          s('title', {}, `${rangoTexto(x.l)}: ${x.v == null ? 'sin dato' : f.fmt(x.v)}`),
          s('rect', { x: i * slot, y: 0, width: slot, height: H, fill: 'transparent' }));
        if (x.v != null && x.v > 0) {
          g.append(s('path', { d: barra(cx, base, ancho, Math.max(2, (x.v / max) * (H - 4))), style: `fill:${f.color}` }));
        }
        svg.append(g);
      });
      return h('div', { class: 'fila-grafica' },
        h('div', { class: 'fila-titulo' }, h('span', {}, f.nombre), h('b', {}, elegido == null ? '—' : f.fmt(elegido))),
        svg);
    });
    return [
      h('h2', {}, 'Evolución', h('span', { class: 'dato' }, `${SEMANAS_GRAFICA} semanas`)),
      ...contenido,
      h('div', { class: 'eje' }, h('span', {}, corta(primera)), h('span', {}, 'Toca una barra para ver esa semana'), h('span', {}, 'Esta')),
    ];
  }

  await pintar();
}
