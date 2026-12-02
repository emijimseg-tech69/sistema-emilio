// Pantalla Hábitos: calendario del mes, detalle del día y edición de hábitos.
import * as D from '../datos.js';
import { db } from '../api.js';
import { fechaClave, deClave, diaSemana, puntajeDia, habitosDelDia } from '../logic.js';
import { h, aviso, fechaLarga, mesLargo, alSalir, DIAS_CORTOS, DIAS_LARGOS, ICONOS } from '../ui.js';
import { listaHabitos, campoNota } from './hoy.js';

const masDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const promedio = xs => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const pctTexto = p => (p === null ? '—' : `${p} %`);

export async function render(el) {
  const hoyK = fechaClave(new Date());
  let mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let sel = hoyK;
  let editar = false;
  const habitos = await D.habitos();
  let registros = [], dias = [];

  const cont = h('div');
  el.append(cont);

  const rango = () => {
    const inicio = masDias(mes, 1 - diaSemana(mes));
    const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0);
    const fin = masDias(ultimo, 7 - diaSemana(ultimo));
    return [inicio, fin];
  };

  async function cargar() {
    const [a, b] = rango();
    [registros, dias] = await Promise.all([
      D.registrosEntre(fechaClave(a), fechaClave(b)), D.diasEntre(fechaClave(a), fechaClave(b)),
    ]);
  }

  /** % del día, o null si ese día no se registró nada. */
  const pctDe = k => (registros.some(r => r.fecha === k) ? puntajeDia(habitos, registros, k).pct : null);

  function calendario() {
    const [inicio, fin] = rango();
    const celdas = [...DIAS_CORTOS.map(d => h('div', { class: 'cab' }, d)), h('div', { class: 'cab' }, 'Sem')];
    for (let lunes = inicio; lunes <= fin; lunes = masDias(lunes, 7)) {
      const semana = [];
      for (let i = 0; i < 7; i++) {
        const d = masDias(lunes, i), k = fechaClave(d);
        if (d.getMonth() !== mes.getMonth()) { celdas.push(h('div', { class: 'hueco' })); continue; }
        const p = k <= hoyK ? pctDe(k) : null;
        if (p !== null) semana.push(p);
        const clases = ['dia', p !== null && 'con-dato', p >= 60 && 'alto', k > hoyK && 'futuro',
          k === hoyK && 'hoy', k === sel && 'elegido'].filter(Boolean).join(' ');
        celdas.push(h('button', {
          class: clases, style: p !== null ? { '--p': `${15 + p * 0.85}%` } : null, disabled: k > hoyK,
          'aria-label': `${fechaLarga(d)}: ${pctTexto(p)}`,
          onclick: () => { sel = k; pintar(); },
        }, d.getDate()));
      }
      const prom = promedio(semana);
      celdas.push(h('div', { class: 'sem' }, prom === null ? '' : `${prom}%`));
    }
    return h('div', { class: 'calendario' }, celdas);
  }

  function resumenMes() {
    const valores = [];
    for (let d = new Date(mes); d.getMonth() === mes.getMonth(); d = masDias(d, 1)) {
      const k = fechaClave(d);
      if (k > hoyK) break;
      const p = pctDe(k);
      if (p !== null) valores.push(p);
    }
    return h('div', { class: 'resumen' },
      h('div', {}, h('small', {}, 'Promedio del mes'), h('b', {}, pctTexto(promedio(valores)))),
      h('div', {}, h('small', {}, 'Días registrados'), h('b', {}, valores.length)));
  }

  function detalleDia() {
    const aplican = habitosDelDia(habitos, sel);
    const dato = h('span', { class: 'dato' });
    const repintar = () => {
      const p = puntajeDia(habitos, registros, sel);
      dato.textContent = p.total ? `${p.hechos}/${p.total} · ${p.pct} %` : '';
    };
    repintar();
    return h('section', { class: 'tarjeta' },
      h('h2', {}, sel === hoyK ? 'Hoy' : fechaLarga(deClave(sel)), dato),
      aplican.length
        ? listaHabitos(aplican, registros, sel, () => { repintar(); refrescarCalendario(); })
        : h('p', { class: 'vacio' }, 'Ese día no aplica ningún hábito.'),
      campoNota(sel, dias.find(d => d.fecha === sel) || {}));
  }

  function editorHabitos() {
    const filas = habitos.map(hab => {
      const nombre = h('input', { type: 'text', value: hab.nombre, 'aria-label': 'Nombre del hábito' });
      alSalir(nombre, async v => {
        if (!v.trim()) throw new Error('El hábito necesita nombre.');
        await db.actualizar('habitos', { id: `eq.${hab.id}` }, { nombre: v.trim() });
        hab.nombre = v.trim();
      });
      const botonesDias = h('div', { class: 'dias-habito' }, DIAS_CORTOS.map((letra, i) => {
        const dia = i + 1;
        return h('button', {
          class: hab.dias.includes(dia) ? 'activo' : '', 'aria-pressed': String(hab.dias.includes(dia)),
          'aria-label': `${DIAS_LARGOS[i]}`,
          onclick: async () => {
            const antes = hab.dias;
            hab.dias = antes.includes(dia) ? antes.filter(x => x !== dia) : [...antes, dia].sort();
            pintar();
            try { await db.actualizar('habitos', { id: `eq.${hab.id}` }, { dias: hab.dias }); }
            catch (e) { hab.dias = antes; pintar(); aviso(e.message, 'error'); }
          },
        }, letra);
      }));
      const quitar = h('button', { class: 'boton peligro', onclick: async () => {
        if (!confirm(`¿Quitar "${hab.nombre}"? Su historial se conserva, pero ya no aparecerá.`)) return;
        try {
          await db.actualizar('habitos', { id: `eq.${hab.id}` }, { activo: false });
          habitos.splice(habitos.indexOf(hab), 1);
          pintar();
        } catch (e) { aviso(e.message, 'error'); }
      } }, 'Quitar');
      return h('div', { class: 'editar-habito' }, h('div', { class: 'fila' }, nombre, quitar), botonesDias);
    });
    const agregar = h('button', { class: 'boton secundario', onclick: async () => {
      try {
        const n = habitos.length + 1;
        const [nuevo] = await db.insertar('habitos', [{
          nombre: `Hábito nuevo ${n}`, orden: Math.max(0, ...habitos.map(x => x.orden || 0)) + 1, dias: [1, 2, 3, 4, 5, 6, 7],
        }]);
        habitos.push(nuevo);
        pintar();
        cont.querySelector('.editar-habito:last-of-type input')?.select();
      } catch (e) { aviso(e.message, 'error'); }
    } }, '+ Agregar hábito');
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Mis hábitos'),
      h('p', { class: 'vacio', style: { fontSize: '14px', marginBottom: '4px' } },
        'Marca los días en que aplica cada uno. Los días que no aplica no cuentan para tu %.'),
      filas, h('div', { class: 'acciones' }, agregar,
        h('button', { class: 'boton', onclick: () => { editar = false; pintar(); } }, 'Listo')));
  }

  const tarjetaMes = h('section', { class: 'tarjeta' });
  function refrescarCalendario() {
    tarjetaMes.replaceChildren(
      h('div', { class: 'mes-nav' },
        h('button', { 'aria-label': 'Mes anterior', html: ICONOS.atras, onclick: () => cambiarMes(-1) }),
        h('strong', {}, mesLargo(mes)),
        h('button', { 'aria-label': 'Mes siguiente', html: ICONOS.adelante, onclick: () => cambiarMes(1) })),
      resumenMes(), calendario());
    tarjetaMes.querySelectorAll('.mes-nav svg').forEach(s => { s.setAttribute('width', 20); s.setAttribute('height', 20); s.style.cssText = 'fill:none;stroke:currentColor;stroke-width:2'; });
  }

  async function cambiarMes(delta) {
    mes = new Date(mes.getFullYear(), mes.getMonth() + delta, 1);
    try { await cargar(); } catch (e) { aviso(e.message, 'error'); }
    pintar();
  }

  function pintar() {
    refrescarCalendario();
    cont.replaceChildren(tarjetaMes,
      habitos.length ? detalleDia() : h('section', { class: 'tarjeta' }, h('p', { class: 'vacio' }, 'Aún no hay hábitos. Impórtalos en Ajustes o agrégalos aquí.')),
      editar ? editorHabitos()
        : h('div', { class: 'acciones', style: { justifyContent: 'center' } },
          h('button', { class: 'boton secundario', onclick: () => { editar = true; pintar(); } }, 'Editar hábitos')));
  }

  await cargar();
  pintar();
}
