// Pantalla Hoy: qué toca ahora, prioridades y hábitos del día.
import * as D from '../datos.js';
import {
  bloqueActual, fechaClave, puntajeDia, habitosDelDia, esCierre, duracionTexto, aMinutos, CATEGORIAS,
} from '../logic.js';
import { h, aviso, fechaLarga, alSalir, ICONOS } from '../ui.js';

const colorDe = b => CATEGORIAS[b?.categoria]?.color || CATEGORIAS.descanso.color;

export function tarjetaPrioridades(titulo, fecha, dia) {
  const campos = [1, 2, 3].map(n => {
    const input = h('input', {
      type: 'text', value: dia[`prioridad${n}`] || '', placeholder: `Prioridad ${n}`, enterkeyhint: n < 3 ? 'next' : 'done',
      'aria-label': `${titulo}: prioridad ${n}`,
    });
    alSalir(input, v => D.guardarDia(fecha, { [`prioridad${n}`]: v.trim() || null }));
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
    return h('div', { class: 'prioridad' }, h('span', { class: 'num' }, n), input);
  });
  return h('section', { class: 'tarjeta' }, h('h2', {}, titulo), h('div', { class: 'prioridades' }, campos));
}

/** Lista de hábitos que se marcan con un toque. Devuelve el nodo; llama a alCambiar() tras cada cambio. */
export function listaHabitos(habitos, registros, fecha, alCambiar) {
  const estaHecho = id => registros.some(r => r.fecha === fecha && r.habito_id === id && r.hecho);
  return h('ul', { class: 'lista-habitos' }, habitos.map(hab => {
    const boton = h('button', { class: 'habito' + (estaHecho(hab.id) ? ' hecho' : ''), 'aria-pressed': String(estaHecho(hab.id)) },
      h('span', { class: 'caja', html: ICONOS.check }), h('span', { class: 'nombre' }, hab.nombre));
    boton.addEventListener('click', async () => {
      const nuevo = !estaHecho(hab.id);
      const fijar = valor => {
        const r = registros.find(x => x.fecha === fecha && x.habito_id === hab.id);
        if (r) r.hecho = valor; else registros.push({ fecha, habito_id: hab.id, hecho: valor });
        boton.classList.toggle('hecho', valor);
        boton.setAttribute('aria-pressed', String(valor));
        alCambiar?.();
      };
      fijar(nuevo);
      try { await D.marcarHabito(fecha, hab.id, nuevo); }
      catch (e) { fijar(!nuevo); aviso(e.message, 'error'); }
    });
    return h('li', {}, boton);
  }));
}

export function campoNota(fecha, dia) {
  const nota = h('input', { type: 'text', class: 'nota-dia', value: dia.nota || '', placeholder: 'Nota corta del día (opcional)', 'aria-label': 'Nota del día' });
  alSalir(nota, v => D.guardarDia(fecha, { nota: v.trim() || null }));
  nota.addEventListener('keydown', e => { if (e.key === 'Enter') nota.blur(); });
  return nota;
}

export async function render(el) {
  const ahora = new Date();
  const hoyK = fechaClave(ahora);
  const mananaK = fechaClave(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1));
  const [bloques, habitos, registros, dias] = await Promise.all([
    D.bloques(), D.habitos(), D.registrosEntre(hoyK, hoyK), D.diasEntre(hoyK, mananaK),
  ]);
  const diaHoy = dias.find(d => d.fecha === hoyK) || {};
  const diaManana = dias.find(d => d.fecha === mananaK) || {};

  el.append(h('p', { class: 'fecha' }, fechaLarga(ahora)));

  // ── Ahora y lo que sigue ──
  const tarjetaAhora = h('section', {
    class: 'tarjeta ahora', role: 'link', tabindex: '0', 'aria-label': 'Ver rutina de la semana',
    onclick: () => { location.hash = '#rutina'; },
    onkeydown: e => { if (e.key === 'Enter') location.hash = '#rutina'; },
  });
  el.append(tarjetaAhora);

  function pintarAhora() {
    const t = new Date();
    tarjetaAhora.replaceChildren();
    if (!bloques.length) {
      tarjetaAhora.append(h('div', { class: 'bloque' }, 'Aún no hay rutina'),
        h('p', { class: 'vacio' }, 'Importa tu hoja en Ajustes (el engrane de arriba).'));
      return;
    }
    const { actual, siguiente, finActual, inicioSiguiente } = bloqueActual(bloques, t);
    tarjetaAhora.style.setProperty('--color', colorDe(actual));
    if (actual) {
      const dur = ((aMinutos(actual.fin) - aMinutos(actual.inicio) + 1440) % 1440 || 1440) * 60000;
      const avance = Math.min(100, Math.max(0, 100 - ((finActual - t) / dur) * 100));
      tarjetaAhora.append(
        h('div', { class: 'etiqueta-hora' }, `Ahora · ${actual.inicio}–${actual.fin}`),
        h('div', { class: 'bloque' }, actual.texto),
        h('div', { class: 'progreso' }, h('div', { style: { width: `${avance}%` } })),
        h('div', { class: 'resta' }, `Quedan ${duracionTexto(finActual - t)}`));
    } else {
      tarjetaAhora.append(h('div', { class: 'etiqueta-hora' }, 'Ahora'), h('div', { class: 'bloque' }, 'Sin bloque'));
    }
    if (siguiente) {
      tarjetaAhora.append(h('div', { class: 'sigue', style: { '--color': colorDe(siguiente) } },
        h('span', { class: 'punto' }),
        h('span', {}, h('b', {}, siguiente.inicio), ' · ', siguiente.texto),
        h('span', { class: 'cuando' }, `en ${duracionTexto(inicioSiguiente - t)}`)));
    }
  }
  pintarAhora();
  const reloj = setInterval(pintarAhora, 30_000);

  // ── Cierre del día: prioridades de mañana ──
  const { actual } = bloqueActual(bloques, ahora);
  if ((actual && esCierre(actual.texto)) || ahora.getHours() >= 21) {
    el.append(tarjetaPrioridades('Prioridades de mañana', mananaK, diaManana));
  }

  // ── Prioridades de hoy ──
  el.append(tarjetaPrioridades('Mis 3 prioridades', hoyK, diaHoy));

  // ── Hábitos de hoy ──
  const aplican = habitosDelDia(habitos, hoyK);
  const dato = h('span', { class: 'dato' });
  const pintarPuntaje = () => {
    const p = puntajeDia(habitos, registros, hoyK);
    dato.textContent = p.total ? `${p.hechos}/${p.total} · ${p.pct} %` : '';
  };
  pintarPuntaje();
  el.append(h('section', { class: 'tarjeta' },
    h('h2', {}, 'Hábitos de hoy', dato),
    aplican.length
      ? listaHabitos(aplican, registros, hoyK, pintarPuntaje)
      : h('p', { class: 'vacio' }, habitos.length ? 'Hoy no aplica ningún hábito.' : 'Aún no hay hábitos. Impórtalos en Ajustes.'),
    campoNota(hoyK, diaHoy)));

  return () => clearInterval(reloj);
}
