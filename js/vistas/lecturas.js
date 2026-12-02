// Lecturas: lista de libros, ficha con las 3 ideas por sesión y repaso espaciado ("ocultas primero").
import { db } from '../api.js';
import { fechaClave, deClave, sumarDias, siguienteRepaso, ideasPendientes, agruparRepaso } from '../logic.js';
import { h, aviso, alSalir } from '../ui.js';

const ESTADOS = ['Leyendo', 'Comprar en la FIL', 'Por leer', 'Terminado'];
const fmtCorta = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' });
const fmtLarga = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long' });
const fechaCorta = k => fmtCorta.format(deClave(k));
const diasHasta = (desde, hasta) => Math.round((deClave(hasta) - deClave(desde)) / 86400000);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export async function render(el, param) {
  if (param === 'repaso') return repaso(el);
  if (param) return ficha(el, Number(param));
  return lista(el);
}

// ───────────── Lista ─────────────
async function lista(el) {
  const hoy = fechaClave(new Date());
  const [libros, ideas] = await Promise.all([
    db.listar('libros', { orden: 'prioridad.asc,titulo.asc' }),
    db.listar('ideas', { select: 'id,libro_id,proximo_repaso,dominada' }),
  ]);

  const pendientes = ideasPendientes(ideas, hoy).length;
  if (pendientes) {
    el.append(h('section', { class: 'tarjeta repaso-aviso' },
      h('h2', {}, 'Repaso de hoy', h('span', { class: 'dato' }, plural(pendientes, 'idea', 'ideas'))),
      h('p', { class: 'vacio' }, 'Primero intenta recordarlas sin ver; luego revisas.'),
      h('div', { class: 'acciones' },
        h('a', { class: 'boton', href: '#lecturas/repaso' }, 'Empezar repaso'))));
  }

  const ideasDe = id => ideas.filter(i => i.libro_id === id).length;
  const porPrioridad = (a, b) => (a.prioridad ?? 9) - (b.prioridad ?? 9) || a.titulo.localeCompare(b.titulo, 'es');
  const grupos = [...ESTADOS, ...new Set(libros.map(l => l.estado).filter(e => !ESTADOS.includes(e)))];
  for (const estado of grupos) {
    const delEstado = libros.filter(l => l.estado === estado).sort(porPrioridad);
    if (!delEstado.length) continue;
    el.append(h('section', { class: 'tarjeta' },
      h('h2', {}, estado, h('span', { class: 'dato' }, delEstado.length)),
      h('ul', { class: 'libros' }, delEstado.map(l => h('li', {},
        h('a', { class: 'fila-libro', href: `#lecturas/${l.id}` },
          h('span', { class: 'titulo-libro' }, l.titulo),
          h('span', { class: 'meta' }, [l.autor, l.prioridad && `P${l.prioridad}`, ideasDe(l.id) && plural(ideasDe(l.id), 'idea', 'ideas')]
            .filter(Boolean).join(' · '))))))));
  }
  if (!libros.length) el.append(h('section', { class: 'tarjeta' }, h('p', { class: 'vacio' }, 'Aún no hay libros. Impórtalos en Ajustes o agrega uno.')));

  // ── Agregar libro ──
  const titulo = h('input', { type: 'text', placeholder: 'Título', 'aria-label': 'Título del libro' });
  const autor = h('input', { type: 'text', placeholder: 'Autor (opcional)', 'aria-label': 'Autor' });
  const form = h('form', { class: 'tarjeta oculto', onsubmit: async e => {
    e.preventDefault();
    if (!titulo.value.trim()) return aviso('Escribe el título.', 'error');
    try {
      const [nuevo] = await db.insertar('libros', [{ titulo: titulo.value.trim(), autor: autor.value.trim() || null, estado: 'Por leer' }]);
      location.hash = `#lecturas/${nuevo.id}`;
    } catch (err) { aviso(/duplicate|unique/i.test(err.message) ? 'Ya tienes un libro con ese título.' : err.message, 'error'); }
  } },
    h('h2', {}, 'Libro nuevo'), titulo, h('div', { style: { height: '8px' } }), autor,
    h('div', { class: 'acciones' }, h('button', { class: 'boton', type: 'submit' }, 'Agregar'),
      h('button', { class: 'boton secundario', type: 'button', onclick: () => { form.classList.add('oculto'); abrir.hidden = false; } }, 'Cancelar')));
  const abrir = h('button', { class: 'boton secundario', onclick: () => { form.classList.remove('oculto'); abrir.hidden = true; titulo.focus(); } }, '+ Libro');
  el.append(form, h('div', { class: 'acciones centro' }, abrir));
}

// ───────────── Ficha de un libro ─────────────
async function ficha(el, id) {
  const hoy = fechaClave(new Date());
  const [libro] = await db.listar('libros', { filtros: { id: `eq.${id}` } });
  if (!libro) { location.hash = '#lecturas'; return; }
  const ideas = await db.listar('ideas', { filtros: { libro_id: `eq.${id}` }, orden: 'fecha.desc,id.asc' });

  const guardar = async cambios => {
    await db.actualizar('libros', { id: `eq.${id}` }, cambios);
    Object.assign(libro, cambios);
  };
  const intentar = async (fn, ok = 'Guardado') => {
    try { await fn(); if (ok) aviso(ok); return true; } catch (e) { aviso(e.message, 'error'); return false; }
  };

  el.append(h('a', { class: 'volver', href: '#lecturas' }, '‹ Lecturas'));

  // ── Datos del libro ──
  const datos = h('section', { class: 'tarjeta' });
  function pintarDatos() {
    const titulo = h('input', { type: 'text', class: 'titulo-grande', value: libro.titulo, 'aria-label': 'Título' });
    alSalir(titulo, async v => { if (!v.trim()) throw new Error('El libro necesita título.'); await guardar({ titulo: v.trim() }); });
    const autor = h('input', { type: 'text', value: libro.autor || '', placeholder: 'Autor', 'aria-label': 'Autor' });
    alSalir(autor, v => guardar({ autor: v.trim() || null }));
    const paraQue = h('textarea', { rows: 2, placeholder: '¿Para qué lo leo?', 'aria-label': 'Para qué lo leo' });
    paraQue.value = libro.para_que || '';
    alSalir(paraQue, v => guardar({ para_que: v.trim() || null }));

    const estados = h('div', { class: 'chips' }, ESTADOS.map(e => h('button', {
      type: 'button', class: 'chip' + (libro.estado === e ? ' activo' : ''),
      onclick: async () => {
        if (libro.estado === e) return;
        const cambios = { estado: e };
        if (e === 'Leyendo' && !libro.inicio) cambios.inicio = hoy;
        if (e === 'Terminado' && !libro.fin) cambios.fin = hoy;
        if (await intentar(() => guardar(cambios))) pintarDatos();
      },
    }, e)));
    const prioridades = h('div', { class: 'chips' }, [1, 2, 3].map(p => h('button', {
      type: 'button', class: 'chip' + (libro.prioridad === p ? ' activo' : ''),
      onclick: async () => {
        const nueva = libro.prioridad === p ? null : p;
        if (await intentar(() => guardar({ prioridad: nueva }))) pintarDatos();
      },
    }, `Prioridad ${p}`)));
    const fecha = campo => {
      const input = h('input', { type: 'date', value: libro[campo] || '', 'aria-label': campo === 'inicio' ? 'Inicio' : 'Fin' });
      input.addEventListener('change', () => intentar(() => guardar({ [campo]: input.value || null })));
      return input;
    };
    datos.replaceChildren(titulo, h('div', { style: { height: '8px' } }), autor,
      h('label', { class: 'etiqueta' }, 'Estado'), estados,
      h('label', { class: 'etiqueta' }, 'Prioridad'), prioridades,
      h('label', { class: 'etiqueta' }, 'Para qué lo leo'), paraQue,
      h('div', { class: 'dos' },
        h('div', {}, h('label', { class: 'etiqueta' }, 'Inicio'), fecha('inicio')),
        h('div', {}, h('label', { class: 'etiqueta' }, 'Fin'), fecha('fin'))));
  }
  pintarDatos();

  // ── 3 ideas de la sesión ──
  const campos = [1, 2, 3].map(n => h('textarea', { rows: 2, placeholder: `Idea ${n}`, 'aria-label': `Idea ${n}` }));
  const botonIdeas = h('button', { class: 'boton', onclick: async () => {
    const textos = campos.map(c => c.value.trim()).filter(Boolean);
    if (!textos.length) return aviso('Escribe al menos una idea.', 'error');
    botonIdeas.disabled = true;
    const ok = await intentar(async () => {
      const nuevas = await db.insertar('ideas', textos.map(texto => ({
        libro_id: id, fecha: hoy, texto, nivel: 0, proximo_repaso: sumarDias(hoy, 1), dominada: false,
      })));
      ideas.unshift(...nuevas);
    }, `${plural(textos.length, 'idea guardada', 'ideas guardadas')}. Primer repaso: mañana.`);
    botonIdeas.disabled = false;
    if (ok) { campos.forEach(c => { c.value = ''; }); pintarIdeas(); }
  } }, 'Guardar ideas');
  el.append(datos, h('section', { class: 'tarjeta' },
    h('h2', {}, '3 ideas de esta sesión'),
    h('p', { class: 'vacio pista-ideas' }, 'De memoria, sin ver el libro. Una idea por cuadro, con tus palabras.'),
    h('div', { class: 'ideas-sesion' }, campos),
    h('div', { class: 'acciones' }, botonIdeas)));

  // ── Ideas guardadas ──
  const tarjetaIdeas = h('section', { class: 'tarjeta' });
  let editando = null;
  const estadoIdea = i => {
    if (i.dominada) return 'Dominada';
    const n = diasHasta(hoy, i.proximo_repaso);
    return n <= 0 ? 'Toca repasar' : n === 1 ? 'Repaso mañana' : `Repaso en ${n} días`;
  };
  function pintarIdeas() {
    const fechas = [...new Set(ideas.map(i => i.fecha))];
    tarjetaIdeas.replaceChildren(h('h2', {}, 'Mis ideas', h('span', { class: 'dato' }, ideas.length || '')),
      ...(ideas.length ? fechas.map(f => h('div', { class: 'sesion' },
        h('div', { class: 'sesion-fecha' }, `Sesión del ${fmtLarga.format(deClave(f))}`),
        h('ul', { class: 'ideas' }, ideas.filter(i => i.fecha === f).map(i => h('li', {},
          editando === i.id ? editorIdea(i) : h('button', { class: 'fila-idea', onclick: () => { editando = i.id; pintarIdeas(); } },
            h('span', {}, i.texto), h('small', {}, estadoIdea(i))))))))
        : [h('p', { class: 'vacio' }, 'Todavía no hay ideas de este libro.')]));
  }
  function editorIdea(i) {
    const texto = h('textarea', { rows: 3, 'aria-label': 'Idea' });
    texto.value = i.texto;
    return h('div', { class: 'editor' }, texto, h('div', { class: 'acciones' },
      h('button', { class: 'boton', onclick: async () => {
        if (!texto.value.trim()) return aviso('La idea no puede quedar vacía.', 'error');
        if (await intentar(async () => { await db.actualizar('ideas', { id: `eq.${i.id}` }, { texto: texto.value.trim() }); i.texto = texto.value.trim(); })) {
          editando = null; pintarIdeas();
        }
      } }, 'Guardar'),
      h('button', { class: 'boton secundario', onclick: () => { editando = null; pintarIdeas(); } }, 'Cancelar'),
      h('button', { class: 'boton peligro', onclick: async () => {
        if (!confirm('¿Borrar esta idea?')) return;
        if (await intentar(() => db.borrar('ideas', { id: `eq.${i.id}` }), 'Borrada')) {
          ideas.splice(ideas.indexOf(i), 1); editando = null; pintarIdeas();
        }
      } }, 'Borrar')));
  }
  pintarIdeas();
  el.append(tarjetaIdeas);

  el.append(h('div', { class: 'acciones centro' }, h('button', { class: 'boton peligro', onclick: async () => {
    const extra = ideas.length ? ` y sus ${plural(ideas.length, 'idea', 'ideas')}` : '';
    if (!confirm(`¿Borrar "${libro.titulo}"${extra}? No se puede deshacer.`)) return;
    if (await intentar(() => db.borrar('libros', { id: `eq.${id}` }), 'Libro borrado')) location.hash = '#lecturas';
  } }, 'Borrar libro')));
}

// ───────────── Repaso ─────────────
async function repaso(el) {
  const hoy = fechaClave(new Date());
  const [ideas, libros] = await Promise.all([
    db.listar('ideas', { filtros: [['dominada', 'eq.false'], ['proximo_repaso', `lte.${hoy}`]] }),
    db.listar('libros', { select: 'id,titulo' }),
  ]);
  const grupos = agruparRepaso(ideasPendientes(ideas, hoy));
  const tituloDe = id => libros.find(l => l.id === id)?.titulo || 'Libro';
  const total = grupos.reduce((n, g) => n + g.ideas.length, 0);

  el.append(h('a', { class: 'volver', href: '#lecturas' }, '‹ Lecturas'));
  const cont = h('div');
  el.append(cont);

  let g = 0, revelado = false, recordadas = 0;
  const marcas = new Map();

  async function marcar(idea, recordo) {
    if (marcas.has(idea.id)) return;
    marcas.set(idea.id, recordo); // bloquea el doble toque
    pintar();
    try {
      const cambios = siguienteRepaso(idea, recordo, hoy);
      await db.actualizar('ideas', { id: `eq.${idea.id}` }, cambios);
      await db.insertar('repasos', [{ idea_id: idea.id, fecha: hoy, recordo }]);
      if (recordo) recordadas++;
    } catch (e) {
      marcas.delete(idea.id);
      aviso(e.message, 'error');
    }
    pintar();
  }

  function pintar() {
    if (!grupos.length) {
      cont.replaceChildren(h('section', { class: 'tarjeta' }, h('p', { class: 'vacio' }, 'No hay ideas por repasar hoy.')));
      return;
    }
    if (g >= grupos.length) {
      cont.replaceChildren(h('section', { class: 'tarjeta fin-repaso' },
        h('div', { class: 'pregunta' }, 'Repaso terminado'),
        h('p', {}, `Recordaste ${recordadas} de ${total}.`),
        total > recordadas && h('p', { class: 'vacio' }, 'Las que no recordaste vuelven mañana.'),
        h('div', { class: 'acciones' }, h('a', { class: 'boton', href: '#lecturas' }, 'Volver a Lecturas'))));
      return;
    }
    const grupo = grupos[g];
    const n = grupo.ideas.length;
    const listo = grupo.ideas.every(i => marcas.has(i.id));
    cont.replaceChildren(
      h('p', { class: 'fecha' }, `Sesión ${g + 1} de ${grupos.length}`),
      h('section', { class: 'tarjeta pista' },
        h('div', { class: 'libro-pista' }, tituloDe(grupo.libro_id)),
        h('div', { class: 'etiqueta-hora' }, `Sesión del ${fmtLarga.format(deClave(grupo.fecha))}`),
        h('div', { class: 'pregunta' }, n === 1 ? '¿Qué idea recuerdas?' : `¿Qué ${n} ideas recuerdas?`),
        !revelado && h('p', { class: 'vacio' }, 'Dilas en voz alta o en tu cabeza, sin ver. Luego toca Mostrar.'),
        !revelado && h('button', { class: 'boton ancho', onclick: () => { revelado = true; pintar(); } }, 'Mostrar'),
        revelado && h('ul', { class: 'ideas-repaso' }, grupo.ideas.map(i => h('li', {},
          h('p', {}, i.texto),
          marcas.has(i.id)
            ? h('div', { class: 'marcada ' + (marcas.get(i.id) ? 'si' : 'no') }, marcas.get(i.id) ? '✓ La recordé' : 'No la recordé · vuelve mañana')
            : h('div', { class: 'botones-repaso' },
              h('button', { class: 'boton si', onclick: () => marcar(i, true) }, 'La recordé'),
              h('button', { class: 'boton secundario', onclick: () => marcar(i, false) }, 'No la recordé'))))),
        revelado && listo && h('div', { class: 'acciones' },
          h('button', { class: 'boton ancho', onclick: () => { g++; revelado = false; pintar(); window.scrollTo(0, 0); } },
            g + 1 < grupos.length ? 'Siguiente' : 'Terminar'))));
  }
  pintar();
}
