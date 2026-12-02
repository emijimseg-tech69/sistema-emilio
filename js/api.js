// Conexión con Supabase por REST (sin librerías) + modo demo en el aparato.
// La URL y la llave pública se capturan en pantalla; nunca viven en el código.

const K_CONFIG = 'se.config';
const K_SESION = 'se.sesion';

export class SesionVencida extends Error {
  constructor() { super('Tu sesión terminó. Vuelve a entrar.'); }
}

// ───────────── Configuración ─────────────
export function config() {
  try { return JSON.parse(localStorage.getItem(K_CONFIG)); } catch { return null; }
}

export function guardarConfig({ url, llave }) {
  url = (url || '').trim().replace(/\/+$/, '');
  if (url !== 'demo') {
    if (!/^https:\/\/[^\s/]+$/.test(url)) throw new Error('La URL debe verse así: https://algo.supabase.co');
    if (!(llave || '').trim()) throw new Error('Falta la llave pública.');
  }
  localStorage.setItem(K_CONFIG, JSON.stringify({ url, llave: (llave || '').trim() }));
}

export function borrarConfig() {
  localStorage.removeItem(K_CONFIG);
  localStorage.removeItem(K_SESION);
}

export const esDemo = () => config()?.url === 'demo';

// ───────────── Sesión ─────────────
const leerSesion = () => { try { return JSON.parse(localStorage.getItem(K_SESION)); } catch { return null; } };

function guardarSesion(r) {
  const expira = r.expires_at ? r.expires_at * 1000 : Date.now() + (r.expires_in || 3600) * 1000;
  localStorage.setItem(K_SESION, JSON.stringify({
    access_token: r.access_token, refresh_token: r.refresh_token, expira, correo: r.user?.email,
  }));
}

export function haySesion() {
  return esDemo() || !!leerSesion()?.refresh_token;
}

export const correoSesion = () => (esDemo() ? 'modo demo' : leerSesion()?.correo || '');

async function pedir(url, opciones) {
  try { return await fetch(url, opciones); }
  catch { throw new Error('Sin conexión a internet. No se pudo guardar ni cargar.'); }
}

async function auth(tipo, cuerpo) {
  const { url, llave } = config();
  return pedir(`${url}/auth/v1/token?grant_type=${tipo}`, {
    method: 'POST',
    headers: { apikey: llave, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
}

export async function entrar(correo, clave) {
  const r = await auth('password', { email: correo.trim(), password: clave });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 400) throw new Error('Correo o contraseña incorrectos.');
    throw new Error(datos.msg || datos.error_description || `Supabase respondió ${r.status}.`);
  }
  guardarSesion(datos);
}

export async function salir() {
  const s = leerSesion();
  localStorage.removeItem(K_SESION);
  if (!s || esDemo()) return;
  const { url, llave } = config();
  fetch(`${url}/auth/v1/logout`, {
    method: 'POST', headers: { apikey: llave, Authorization: `Bearer ${s.access_token}` },
  }).catch(() => {});
}

async function renovar() {
  const s = leerSesion();
  if (!s) throw new SesionVencida();
  const r = await auth('refresh_token', { refresh_token: s.refresh_token });
  if (r.status === 400 || r.status === 401) { localStorage.removeItem(K_SESION); throw new SesionVencida(); }
  if (!r.ok) throw new Error(`Supabase respondió ${r.status}.`);
  guardarSesion(await r.json());
}

async function token(forzar = false) {
  const s = leerSesion();
  if (!s) throw new SesionVencida();
  if (forzar || s.expira - Date.now() < 60_000) await renovar();
  return leerSesion().access_token;
}

// ───────────── Datos (REST) ─────────────
// Filtros: { col: 'eq.x' } o, para repetir columna, [['fecha','gte.x'], ['fecha','lte.y']]
const pares = f => (Array.isArray(f) ? f : Object.entries(f || {}));

function consulta({ filtros = {}, orden, select = '*', extra = {} } = {}) {
  const p = new URLSearchParams({ select, ...extra });
  for (const [col, cond] of pares(filtros)) p.append(col, cond);
  if (orden) p.set('order', orden);
  return p.toString();
}

async function rest(metodo, ruta, cuerpo, prefer) {
  const { url, llave } = config();
  const hacer = async forzar => pedir(`${url}/rest/v1/${ruta}`, {
    method: metodo,
    headers: {
      apikey: llave,
      Authorization: `Bearer ${await token(forzar)}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  let r = await hacer(false);
  if (r.status === 401) r = await hacer(true);
  if (r.status === 401) { localStorage.removeItem(K_SESION); throw new SesionVencida(); }
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(`No se pudo guardar: ${e.message || r.status}`);
  }
  const texto = await r.text();
  return texto ? JSON.parse(texto) : [];
}

/** Llama a una Edge Function de Supabase con la sesión de Emilio. */
export async function llamarFuncion(nombre, cuerpo) {
  const { url, llave } = config();
  const r = await pedir(`${url}/functions/v1/${nombre}`, {
    method: 'POST',
    headers: { apikey: llave, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (r.status === 404) throw new Error('Falta configurar los avisos en Supabase (la función "recordatorios").');
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.error || `La función respondió ${r.status}.`);
  return datos;
}

const remoto = {
  listar: (tabla, op) => rest('GET', `${tabla}?${consulta(op)}`),
  insertar: (tabla, filas) => rest('POST', tabla, filas, 'return=representation'),
  upsert: (tabla, filas, conflicto) =>
    rest('POST', `${tabla}?on_conflict=${conflicto}`, filas, 'resolution=merge-duplicates,return=representation'),
  actualizar: (tabla, filtros, cambios) =>
    rest('PATCH', `${tabla}?${consulta({ filtros })}`, cambios, 'return=representation'),
  borrar: (tabla, filtros) => {
    if (!Object.keys(filtros || {}).length) throw new Error('Borrar sin filtro no está permitido.');
    return rest('DELETE', `${tabla}?${consulta({ filtros })}`);
  },
};

// ───────────── Modo demo (localStorage) ─────────────
const clave = t => `se.demo.${t}`;
const leerTabla = t => JSON.parse(localStorage.getItem(clave(t)) || '[]');
const escribirTabla = (t, filas) => localStorage.setItem(clave(t), JSON.stringify(filas));
function nuevoId() {
  const n = Number(localStorage.getItem('se.demo.__id') || 0) + 1;
  localStorage.setItem('se.demo.__id', String(n));
  return n;
}

function cumple(fila, col, cond) {
  const v = fila[col];
  if (cond === 'is.null') return v === null || v === undefined;
  if (cond === 'not.is.null') return v !== null && v !== undefined;
  const i = cond.indexOf('.');
  const op = cond.slice(0, i), valor = cond.slice(i + 1);
  if (op === 'in') return valor.replace(/^\(|\)$/g, '').split(',').includes(String(v));
  const a = typeof v === 'number' ? v : String(v);
  const b = typeof v === 'number' ? Number(valor) : valor;
  return { eq: a === b, neq: a !== b, gte: a >= b, lte: a <= b, gt: a > b, lt: a < b }[op];
}

const filtrar = (filas, filtros) =>
  filas.filter(f => pares(filtros).every(([c, cond]) => cumple(f, c, cond)));

function ordenar(filas, orden) {
  if (!orden) return filas;
  const reglas = orden.split(',').map(s => s.split('.'));
  return [...filas].sort((x, y) => {
    for (const [col, dir] of reglas) {
      if (x[col] < y[col]) return dir === 'desc' ? 1 : -1;
      if (x[col] > y[col]) return dir === 'desc' ? -1 : 1;
    }
    return 0;
  });
}

const copia = o => JSON.parse(JSON.stringify(o));
const conId = (t, f) => (['dias', 'ajustes'].includes(t) ? { ...f } : { id: nuevoId(), ...f });

const demo = {
  async listar(tabla, { filtros, orden } = {}) { return copia(ordenar(filtrar(leerTabla(tabla), filtros), orden)); },
  async insertar(tabla, filas) {
    const todas = leerTabla(tabla), nuevas = filas.map(f => conId(tabla, f));
    escribirTabla(tabla, [...todas, ...nuevas]);
    return copia(nuevas);
  },
  async upsert(tabla, filas, conflicto) {
    const cols = conflicto.split(',').filter(c => c !== 'user_id');
    const todas = leerTabla(tabla), salida = [];
    for (const f of filas) {
      const existente = todas.find(x => cols.every(c => String(x[c]) === String(f[c])));
      if (existente) { Object.assign(existente, f); salida.push(existente); }
      else { const n = conId(tabla, f); todas.push(n); salida.push(n); }
    }
    escribirTabla(tabla, todas);
    return copia(salida);
  },
  async actualizar(tabla, filtros, cambios) {
    const todas = leerTabla(tabla), tocadas = filtrar(todas, filtros);
    tocadas.forEach(f => Object.assign(f, cambios));
    escribirTabla(tabla, todas);
    return copia(tocadas);
  },
  async borrar(tabla, filtros) {
    if (!Object.keys(filtros || {}).length) throw new Error('Borrar sin filtro no está permitido.');
    const quedan = leerTabla(tabla).filter(f => !filtrar([f], filtros).length);
    escribirTabla(tabla, quedan);
    return [];
  },
};

/** Acceso a datos: usa Supabase o el modo demo según la configuración. */
export const db = new Proxy({}, { get: (_, nombre) => (esDemo() ? demo : remoto)[nombre] });
