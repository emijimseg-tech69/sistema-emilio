// Arranque, navegación y pantallas de acceso.
import { config, guardarConfig, borrarConfig, haySesion, entrar, SesionVencida } from './api.js';
import { h, aviso, ICONOS, icono } from './ui.js';
import * as hoy from './vistas/hoy.js';
import * as rutina from './vistas/rutina.js';
import * as habitos from './vistas/habitos.js';
import * as ajustes from './vistas/ajustes.js';
import * as lecturas from './vistas/lecturas.js';
import * as semana from './vistas/semana.js';

const proximamente = (titulo, fase, nombreIcono) => ({
  titulo,
  render: el => el.append(h('div', { class: 'proximamente' },
    icono(nombreIcono), h('p', {}, `${titulo} llega en la Fase ${fase}.`))),
});

const VISTAS = {
  hoy: { titulo: 'Hoy', ...hoy },
  rutina: { titulo: 'Rutina', ...rutina },
  habitos: { titulo: 'Hábitos', ...habitos },
  lecturas: { titulo: 'Lecturas', ...lecturas },
  inversion: proximamente('Inversión', 3, 'inversion'),
  semana: { titulo: 'Semana', ...semana },
  ajustes: { titulo: 'Ajustes', ...ajustes },
};

const vista = document.getElementById('vista');
const titulo = document.getElementById('titulo');
let limpiar = null;

// ── Tema ──
export function aplicarTema() {
  const t = localStorage.getItem('se.tema') || 'auto';
  if (t === 'auto') delete document.documentElement.dataset.tema;
  else document.documentElement.dataset.tema = t;
}

// ── Pantallas de acceso ──
function marca(subtitulo) {
  return h('div', { class: 'marca' },
    h('img', { src: 'icons/icon-192.png', alt: '' }),
    h('div', {}, h('h2', {}, 'Sistema de Emilio'), h('p', {}, subtitulo)));
}

function pantallaConectar() {
  const url = h('input', { type: 'url', id: 'url', placeholder: 'https://xxxx.supabase.co', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const llave = h('input', { type: 'text', id: 'llave', placeholder: 'eyJhbGciOi… o sb_publishable_…', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const guardar = () => {
    try { guardarConfig({ url: url.value, llave: llave.value }); mostrar(); }
    catch (e) { aviso(e.message, 'error'); }
  };
  vista.append(h('div', { class: 'acceso' },
    marca('Conectar con tu base de datos'),
    h('div', { class: 'tarjeta' },
      h('p', {}, 'Esto se hace una sola vez en cada aparato. Los dos datos están en Supabase → Project Settings → API.'),
      h('label', { class: 'etiqueta', for: 'url' }, 'Project URL'), url,
      h('label', { class: 'etiqueta', for: 'llave' }, 'Llave pública (anon o publishable)'), llave,
      h('button', { class: 'boton ancho', onclick: guardar }, 'Guardar')),
    h('button', { class: 'enlace', onclick: () => { guardarConfig({ url: 'demo' }); mostrar(); } },
      'Probar sin conexión (modo demo, los datos se quedan en este aparato)')));
}

function pantallaEntrar() {
  const correo = h('input', { type: 'email', id: 'correo', autocomplete: 'username', placeholder: 'tu@correo.com' });
  const clave = h('input', { type: 'password', id: 'clave', autocomplete: 'current-password' });
  const boton = h('button', { class: 'boton ancho', type: 'submit' }, 'Entrar');
  const form = h('form', { class: 'tarjeta', onsubmit: async e => {
    e.preventDefault();
    boton.disabled = true; boton.textContent = 'Entrando…';
    try { await entrar(correo.value, clave.value); location.hash = '#hoy'; mostrar(); }
    catch (err) { aviso(err.message, 'error'); boton.disabled = false; boton.textContent = 'Entrar'; }
  } },
    h('label', { class: 'etiqueta', for: 'correo' }, 'Correo'), correo,
    h('label', { class: 'etiqueta', for: 'clave' }, 'Contraseña'), clave, boton);
  vista.append(h('div', { class: 'acceso' }, marca(new URL(config().url).host), form,
    h('button', { class: 'enlace', onclick: () => { borrarConfig(); mostrar(); } }, 'Cambiar conexión')));
}

// ── Navegación ──
async function mostrar() {
  if (limpiar) { limpiar(); limpiar = null; }
  vista.replaceChildren();
  document.body.classList.remove('cargando');

  const sinSesion = !config() || !haySesion();
  document.body.classList.toggle('sin-sesion', sinSesion);
  if (!config()) { titulo.textContent = ''; return pantallaConectar(); }
  if (!haySesion()) { titulo.textContent = ''; return pantallaEntrar(); }

  // Rutas: #hoy, #lecturas, #lecturas/12 (el número es un parámetro para la vista)
  const [ruta, param] = (location.hash.slice(1) || 'hoy').split('/');
  const v = VISTAS[ruta] || VISTAS.hoy;
  titulo.textContent = v.titulo;
  document.querySelectorAll('.tabs a').forEach(a =>
    a.classList.toggle('activa', a.dataset.ruta === ruta || (ruta === 'rutina' && a.dataset.ruta === 'hoy')));
  window.scrollTo(0, 0);
  try {
    limpiar = (await v.render(vista, param)) || null;
  } catch (e) {
    console.error(e);
    if (e instanceof SesionVencida) { aviso(e.message, 'error'); return mostrar(); }
    vista.append(h('div', { class: 'tarjeta' }, h('p', { class: 'vacio' }, e.message)));
  }
}

// ── Inicio ──
aplicarTema();
document.querySelectorAll('[data-icono]').forEach(s => { s.innerHTML = ICONOS[s.dataset.icono]; });
document.getElementById('btn-ajustes').innerHTML = ICONOS.ajustes;
window.addEventListener('hashchange', mostrar);
window.addEventListener('se:recargar', mostrar);
// Al volver a la app desde segundo plano, Hoy se refresca (si no estás escribiendo).
document.addEventListener('visibilitychange', () => {
  const escribiendo = document.activeElement?.matches('input, textarea, select');
  if (document.visibilityState === 'visible' && (location.hash || '#hoy') === '#hoy' && !escribiendo) mostrar();
});
mostrar();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
