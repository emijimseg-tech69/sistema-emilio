// Convierte las filas de la hoja "Sistema de Emilio" en datos para la app.
// Recibe { nombreHoja: filas[][] } tal como sale de XLSX.utils.sheet_to_json(ws, {header:1, raw:true}).
import { categoriaDe } from './logic.js';

const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const dos = n => String(n).padStart(2, '0');
const vacio = v => v === null || v === undefined || String(v).trim() === '' || /^[—–-]+$/.test(String(v).trim());

export function serialAFecha(n) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
  return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}`;
}

export function fraccionAHora(f) {
  const min = Math.round((f % 1) * 1440) % 1440;
  return `${dos(Math.floor(min / 60))}:${dos(min % 60)}`;
}

function aFecha(v) {
  if (typeof v === 'number') return serialAFecha(v);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  return null;
}

function horasDe(v) {
  if (typeof v === 'number') return [fraccionAHora(v)];
  if (typeof v !== 'string') return [];
  return [...v.matchAll(/(\d{1,2}):(\d{2})/g)].map(m => `${dos(m[1])}:${m[2]}`);
}

function hoja(hojas, nombre) {
  const clave = Object.keys(hojas).find(k => norm(k) === norm(nombre));
  return clave ? hojas[clave] : [];
}

const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];

function leerRutina(filas) {
  const bloques = [], reglas = [];
  const encabezado = filas[0] || [];
  const columnas = []; // [indiceColumna, dia]
  encabezado.forEach((h, i) => { const d = DIAS.indexOf(norm(h)); if (d >= 0) columnas.push([i, d + 1]); });

  const rangos = [];
  for (const fila of filas.slice(1)) {
    if (!fila || !fila.length) continue;
    const primera = fila[0];
    const regla = typeof primera === 'string' && primera.match(/^\s*\d+\.\s*(.+)$/);
    if (regla) { reglas.push({ orden: reglas.length + 1, texto: regla[1].trim() }); continue; }
    const horas = horasDe(primera);
    if (horas.length) rangos.push({ inicio: horas[0], fin: horas[1] || null, fila });
  }

  const primeraHora = rangos[0]?.inicio || '07:00';
  for (const r of rangos) {
    for (const [i, dia] of columnas) {
      const texto = r.fila[i];
      if (vacio(texto)) continue;
      const t = String(texto).trim();
      bloques.push({ dia, inicio: r.inicio, fin: r.fin || primeraHora, texto: t, categoria: categoriaDe(t) });
    }
  }
  return { bloques, reglas };
}

function diasDeHabito(nombre) {
  if (/SAAR|gym/i.test(nombre)) return [1, 2, 3, 4, 5, 6];
  if (/lectura/i.test(nombre)) return [1, 2, 3, 4, 5, 7];
  if (/inversi/i.test(nombre)) return [1, 2, 3, 4, 5];
  return [1, 2, 3, 4, 5, 6, 7];
}

function leerHabitos(filas) {
  const encabezado = filas[0] || [];
  const iFecha = encabezado.findIndex(h => norm(h) === 'fecha');
  const iNotas = encabezado.findIndex(h => norm(h).startsWith('notas'));
  const cols = [];
  encabezado.forEach((h, i) => {
    if (i === iFecha || i === iNotas || norm(h) === 'puntaje' || vacio(h)) return;
    cols.push([i, String(h).trim()]);
  });
  const habitos = cols.map(([, nombre], k) => ({ nombre, orden: k + 1, dias: diasDeHabito(nombre) }));

  const registros = [], notas = [];
  for (const fila of filas.slice(1)) {
    const fecha = fila && aFecha(fila[iFecha]);
    if (!fecha) continue;
    for (const [i, nombre] of cols) if (fila[i] === true) registros.push({ fecha, nombre });
    if (iNotas >= 0 && !vacio(fila[iNotas])) notas.push({ fecha, nota: String(fila[iNotas]).trim() });
  }
  return { habitos, registros, notas };
}

function leerLibros(filas) {
  const encabezado = (filas[0] || []).map(norm);
  const col = prefijo => encabezado.findIndex(h => h.startsWith(prefijo));
  const c = {
    titulo: col('libro'), autor: col('autor'), estado: col('estado'), para_que: col('para que'),
    prioridad: col('prioridad'), inicio: col('inicio'), fin: col('fin'),
  };
  const libros = [];
  for (const fila of filas.slice(1)) {
    if (!fila || vacio(fila[c.titulo])) continue;
    const texto = i => (i >= 0 && !vacio(fila[i]) ? String(fila[i]).trim() : null);
    const prioridad = Number(fila[c.prioridad]);
    libros.push({
      titulo: texto(c.titulo),
      autor: texto(c.autor),
      estado: texto(c.estado) || 'Por leer',
      para_que: texto(c.para_que),
      prioridad: Number.isFinite(prioridad) && fila[c.prioridad] !== null && fila[c.prioridad] !== undefined && fila[c.prioridad] !== '' ? prioridad : null,
      inicio: c.inicio >= 0 ? aFecha(fila[c.inicio]) : null,
      fin: c.fin >= 0 ? aFecha(fila[c.fin]) : null,
    });
  }
  return libros;
}

export function leerLibro(hojas) {
  const { bloques, reglas } = leerRutina(hoja(hojas, 'Rutina'));
  const { habitos, registros, notas } = leerHabitos(hoja(hojas, 'Hábitos'));
  const libros = leerLibros(hoja(hojas, 'Lecturas'));
  return { bloques, reglas, habitos, registros, notas, libros };
}
