// Pantalla Rutina: la semana bloque por bloque (editable) y las reglas.
import * as D from '../datos.js';
import { db } from '../api.js';
import { bloqueActual, diaSemana, aMinutos, deMinutos, CATEGORIAS } from '../logic.js';
import { h, aviso, DIAS_CORTOS, DIAS_LARGOS } from '../ui.js';

export async function render(el) {
  const [bloques, reglas] = await Promise.all([D.bloques(), D.reglas()]);
  const hoy = diaSemana(new Date());
  let diaSel = hoy;
  let editando = null;      // id del bloque, 'nuevo' o null
  let editandoRegla = null; // id de la regla, 'nueva' o null

  const cont = h('div');
  el.append(cont);

  const ordenados = () => bloques.filter(b => b.dia === diaSel).sort((a, b) => aMinutos(a.inicio) - aMinutos(b.inicio));

  async function intentar(fn) {
    try { await fn(); return true; } catch (e) { aviso(e.message, 'error'); return false; }
  }

  function editorBloque(b) {
    const del = ordenados().filter(x => aMinutos(x.fin) > aMinutos(x.inicio));
    const sugerido = del.length ? del[del.length - 1].fin : '07:00';
    const inicio = h('input', { type: 'time', value: b?.inicio || sugerido, 'aria-label': 'Hora de inicio' });
    const fin = h('input', { type: 'time', value: b?.fin || deMinutos((aMinutos(sugerido) + 60) % 1440), 'aria-label': 'Hora de fin' });
    const texto = h('textarea', { rows: 2, placeholder: '¿Qué toca en este bloque?', 'aria-label': 'Actividad' });
    texto.value = b?.texto || '';
    let categoria = b?.categoria || 'saar';
    const chips = h('div', { class: 'chips' });
    const pintarChips = () => chips.replaceChildren(...Object.entries(CATEGORIAS).map(([k, c]) =>
      h('button', { type: 'button', class: 'chip' + (k === categoria ? ' activo' : ''), style: { '--color': c.color },
        onclick: () => { categoria = k; pintarChips(); } }, h('span', { class: 'punto' }), c.nombre)));
    pintarChips();

    const guardar = async () => {
      if (!texto.value.trim() || !inicio.value || !fin.value) return aviso('Falta la hora o la actividad.', 'error');
      const cambios = { inicio: inicio.value, fin: fin.value, texto: texto.value.trim(), categoria };
      const ok = await intentar(async () => {
        if (b) { await db.actualizar('rutina_bloques', { id: `eq.${b.id}` }, cambios); Object.assign(b, cambios); }
        else { const [nuevo] = await db.insertar('rutina_bloques', [{ dia: diaSel, ...cambios }]); bloques.push(nuevo); }
      });
      if (ok) { editando = null; aviso('Guardado'); pintar(); }
    };
    const borrar = async () => {
      if (!confirm('¿Borrar este bloque?')) return;
      const ok = await intentar(() => db.borrar('rutina_bloques', { id: `eq.${b.id}` }));
      if (ok) { bloques.splice(bloques.indexOf(b), 1); editando = null; pintar(); }
    };
    return h('div', { class: 'editor' },
      h('div', { class: 'dos' },
        h('div', {}, h('label', { class: 'etiqueta' }, 'Empieza'), inicio),
        h('div', {}, h('label', { class: 'etiqueta' }, 'Termina'), fin)),
      h('label', { class: 'etiqueta' }, 'Actividad'), texto,
      h('label', { class: 'etiqueta' }, 'Tipo'), chips,
      h('div', { class: 'acciones' },
        h('button', { class: 'boton', onclick: guardar }, 'Guardar'),
        h('button', { class: 'boton secundario', onclick: () => { editando = null; pintar(); } }, 'Cancelar'),
        b && h('button', { class: 'boton peligro', onclick: borrar }, 'Borrar')));
  }

  function editorRegla(r) {
    const texto = h('textarea', { rows: 3, 'aria-label': 'Regla' });
    texto.value = r?.texto || '';
    const guardar = async () => {
      if (!texto.value.trim()) return aviso('Escribe la regla.', 'error');
      const ok = await intentar(async () => {
        if (r) { await db.actualizar('reglas', { id: `eq.${r.id}` }, { texto: texto.value.trim() }); r.texto = texto.value.trim(); }
        else {
          const orden = Math.max(0, ...reglas.map(x => x.orden || 0)) + 1;
          const [nueva] = await db.insertar('reglas', [{ orden, texto: texto.value.trim() }]);
          reglas.push(nueva);
        }
      });
      if (ok) { editandoRegla = null; aviso('Guardado'); pintar(); }
    };
    const borrar = async () => {
      if (!confirm('¿Borrar esta regla?')) return;
      const ok = await intentar(() => db.borrar('reglas', { id: `eq.${r.id}` }));
      if (ok) { reglas.splice(reglas.indexOf(r), 1); editandoRegla = null; pintar(); }
    };
    return h('div', { class: 'editor' }, texto,
      h('div', { class: 'acciones' },
        h('button', { class: 'boton', onclick: guardar }, 'Guardar'),
        h('button', { class: 'boton secundario', onclick: () => { editandoRegla = null; pintar(); } }, 'Cancelar'),
        r && h('button', { class: 'boton peligro', onclick: borrar }, 'Borrar')));
  }

  function pintar() {
    const actual = diaSel === hoy ? bloqueActual(bloques, new Date()).actual : null;
    const lista = ordenados();

    const dias = h('div', { class: 'dias', role: 'tablist' }, DIAS_CORTOS.map((letra, i) =>
      h('button', {
        class: (i + 1 === diaSel ? 'activo' : '') + (i + 1 === hoy ? ' hoy' : ''), role: 'tab',
        'aria-selected': String(i + 1 === diaSel), 'aria-label': DIAS_LARGOS[i],
        onclick: () => { diaSel = i + 1; editando = null; pintar(); },
      }, letra)));

    const leyenda = h('div', { class: 'leyenda' }, Object.values(CATEGORIAS).map(c =>
      h('span', { style: { '--color': c.color } }, h('i'), c.nombre)));

    const filas = lista.map(b => h('li', {},
      editando === b.id ? editorBloque(b) : h('button', {
        class: 'fila-bloque' + (b === actual ? ' actual' : ''), style: { '--color': CATEGORIAS[b.categoria]?.color },
        onclick: () => { editando = b.id; pintar(); },
      }, h('span', { class: 'barra' }), h('span', { class: 'horas' }, `${b.inicio}–${b.fin}`), h('span', { class: 'texto' }, b.texto))));
    if (editando === 'nuevo') filas.push(h('li', {}, editorBloque(null)));

    const tarjetaBloques = h('section', { class: 'tarjeta' },
      h('h2', {}, DIAS_LARGOS[diaSel - 1]),
      filas.length ? h('ul', { class: 'bloques' }, filas) : h('p', { class: 'vacio' }, 'No hay bloques este día.'),
      editando !== 'nuevo' && h('div', { class: 'acciones' },
        h('button', { class: 'boton secundario', onclick: () => { editando = 'nuevo'; pintar(); } }, '+ Bloque')));

    const filasReglas = reglas.map(r => h('li', {},
      editandoRegla === r.id ? editorRegla(r)
        : h('button', { class: 'fila-regla', onclick: () => { editandoRegla = r.id; pintar(); } }, r.texto)));
    if (editandoRegla === 'nueva') filasReglas.push(h('li', {}, editorRegla(null)));

    const tarjetaReglas = h('section', { class: 'tarjeta' },
      h('h2', {}, 'Mis reglas'),
      filasReglas.length ? h('ol', { class: 'reglas' }, filasReglas) : h('p', { class: 'vacio' }, 'Aún no hay reglas.'),
      editandoRegla !== 'nueva' && h('div', { class: 'acciones' },
        h('button', { class: 'boton secundario', onclick: () => { editandoRegla = 'nueva'; pintar(); } }, '+ Regla')));

    cont.replaceChildren(dias, leyenda, tarjetaBloques, tarjetaReglas);
  }
  pintar();
}
