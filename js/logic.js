// Lógica pura (sin pantalla ni base de datos). Se prueba en tests.html.

export const CATEGORIAS = {
  saar:        { nombre: 'SAAR',                  color: '#2f6fdf' },
  campo:       { nombre: 'Campo',                 color: '#14958f' },
  salud:       { nombre: 'Salud y gym',           color: '#2e9d55' },
  escuela:     { nombre: 'Escuela',               color: '#7b52d6' },
  casa:        { nombre: 'Casa y familia',        color: '#d9a514' },
  aprendizaje: { nombre: 'Aprendizaje e inversión', color: '#e07a1f' },
  descanso:    { nombre: 'Descanso',              color: '#8a8f98' },
};

const dos = n => String(n).padStart(2, '0');

export function fechaClave(d) {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export function deClave(clave) {
  const [y, m, d] = clave.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** 1 = lunes … 7 = domingo */
export function diaSemana(d) {
  return ((d.getDay() + 6) % 7) + 1;
}

export function aMinutos(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function deMinutos(min) {
  return `${dos(Math.floor(min / 60) % 24)}:${dos(min % 60)}`;
}

function enFecha(base, diasDespues, minutos) {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + diasDespues,
    Math.floor(minutos / 60), minutos % 60);
}

/**
 * Qué bloque toca ahora y cuál sigue. Un bloque cruza la medianoche si fin <= inicio
 * (por ejemplo Dormir 23:00 → 07:00).
 */
export function bloqueActual(bloques, ahora) {
  const hoy = diaSemana(ahora);
  const ayer = hoy === 1 ? 7 : hoy - 1;
  const t = ahora.getHours() * 60 + ahora.getMinutes();

  let actual = null, finActual = null;
  for (const b of bloques) {
    const s = aMinutos(b.inicio), e = aMinutos(b.fin), cruza = e <= s;
    let fin = null;
    if (b.dia === hoy && !cruza && s <= t && t < e) fin = enFecha(ahora, 0, e);
    else if (b.dia === hoy && cruza && t >= s) fin = enFecha(ahora, 1, e);
    else if (b.dia === ayer && cruza && t < e) fin = enFecha(ahora, 0, e);
    if (fin && (!actual || fin < finActual)) { actual = b; finActual = fin; }
  }

  let siguiente = null, inicioSiguiente = null;
  for (let k = 0; k < 7 && !siguiente; k++) {
    const dia = ((hoy - 1 + k) % 7) + 1;
    const candidatos = bloques
      .filter(b => b.dia === dia && (k > 0 || aMinutos(b.inicio) > t))
      .sort((a, b) => aMinutos(a.inicio) - aMinutos(b.inicio));
    if (candidatos.length) {
      siguiente = candidatos[0];
      inicioSiguiente = enFecha(ahora, k, aMinutos(siguiente.inicio));
    }
  }
  return { actual, siguiente, finActual, inicioSiguiente };
}

export function aplicaHabito(habito, fecha) {
  return (habito.dias || [1, 2, 3, 4, 5, 6, 7]).includes(diaSemana(deClave(fecha)));
}

export function habitosDelDia(habitos, fecha) {
  return habitos.filter(h => h.activo !== false && aplicaHabito(h, fecha));
}

export function puntajeDia(habitos, registros, fecha) {
  const aplican = habitosDelDia(habitos, fecha);
  const hechos = aplican.filter(h =>
    registros.some(r => r.fecha === fecha && r.habito_id === h.id && r.hecho)).length;
  const total = aplican.length;
  return { hechos, total, pct: total ? Math.round((hechos / total) * 100) : null };
}

const REGLAS_CATEGORIA = [
  [/^(libre|pausa|dormir|noche libre|cierre)/i, 'descanso'],
  [/^campo/i, 'campo'],
  [/EBC|traslado|regreso/i, 'escuela'],
  [/SAAR/, 'saar'],
  [/lectura|inversi|anki|revisi/i, 'aprendizaje'],
  [/gym|mtb|bici|caminar|despertar|meditar/i, 'salud'],
  [/casa|familia|desayuno|comer|comida|social|cena|bañarse|preparar/i, 'casa'],
];

export function categoriaDe(texto) {
  const t = (texto || '').trim();
  for (const [re, cat] of REGLAS_CATEGORIA) if (re.test(t)) return cat;
  return 'descanso';
}

export function esCierre(texto) {
  return /prioridades|cierre/i.test(texto || '');
}

/** "quedan 1 h 5 min" */
export function duracionTexto(ms) {
  const min = Math.max(0, Math.ceil(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
