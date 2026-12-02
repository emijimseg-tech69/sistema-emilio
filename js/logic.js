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

// ───────────── Repaso espaciado ─────────────
export const INTERVALOS = [1, 3, 7, 14, 30];

export function sumarDias(clave, n) {
  const d = deClave(clave);
  return fechaClave(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

export const lunesDe = clave => sumarDias(clave, 1 - diaSemana(deClave(clave)));

/** Nuevo estado de una idea después de repasarla. nivel 0..4 = el repaso que acaba de hacer (1, 3, 7, 14, 30 días). */
export function siguienteRepaso(idea, recordo, hoy) {
  if (!recordo) return { nivel: 0, proximo_repaso: sumarDias(hoy, INTERVALOS[0]), dominada: false };
  const nivel = (idea.nivel || 0) + 1;
  if (nivel >= INTERVALOS.length) {
    return { nivel: INTERVALOS.length - 1, proximo_repaso: idea.proximo_repaso || hoy, dominada: true };
  }
  return { nivel, proximo_repaso: sumarDias(hoy, INTERVALOS[nivel]), dominada: false };
}

export const ideasPendientes = (ideas, hoy) => ideas.filter(i => !i.dominada && i.proximo_repaso <= hoy);

/** Agrupa por libro y sesión (fecha), la sesión más antigua primero. */
export function agruparRepaso(ideas) {
  const grupos = new Map();
  for (const i of ideas) {
    const k = `${i.fecha}|${i.libro_id}`;
    if (!grupos.has(k)) grupos.set(k, { libro_id: i.libro_id, fecha: i.fecha, ideas: [] });
    grupos.get(k).ideas.push(i);
  }
  return [...grupos.values()].sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.libro_id - b.libro_id));
}

// ───────────── Semana ─────────────
/** Promedio de hábitos de lunes a domingo, solo con días registrados y que ya pasaron. */
export function promedioSemana(habitos, registros, lunes, hoy) {
  const pcts = [];
  for (let k = 0; k < 7; k++) {
    const dia = sumarDias(lunes, k);
    if (dia > hoy || !registros.some(r => r.fecha === dia)) continue;
    const p = puntajeDia(habitos, registros, dia).pct;
    if (p !== null) pcts.push(p);
  }
  return { pct: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null, dias: pcts.length };
}

// ───────────── Inversión ─────────────
const redondea = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

/** Convierte lo que se escribe en un campo a número. Acepta coma decimal ("12,5"). */
export function numero(texto) {
  if (texto === null || texto === undefined) return null;
  const t = String(texto).trim().replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Venta en corto si el stop está arriba de la entrada: ahí se gana cuando el precio baja. */
export const esCorto = op => Number(op.stop) > Number(op.precio_entrada);

export function resultadoOperacion(op) {
  if (op.precio_salida === null || op.precio_salida === undefined) return null;
  const entrada = Number(op.precio_entrada), salida = Number(op.precio_salida), cantidad = Number(op.cantidad);
  const signo = esCorto(op) ? -1 : 1;
  return { pesos: redondea(signo * (salida - entrada) * cantidad, 2), pct: redondea(signo * (salida / entrada - 1) * 100, 2) };
}

/** Lo que se pierde si el precio toca el stop. */
export function riesgoOperacion(op, capital) {
  const pesos = redondea(Math.abs(Number(op.precio_entrada) - Number(op.stop)) * Number(op.cantidad), 2);
  return { pesos, pct: capital ? redondea((pesos / capital) * 100, 2) : null };
}

export function resumenBitacora(ops, capitalInicial) {
  const resultados = ops.map(resultadoOperacion).filter(Boolean);
  const resultado = redondea(resultados.reduce((t, r) => t + r.pesos, 0), 2);
  const ganadoras = resultados.filter(r => r.pesos > 0).length;
  const tieneCapital = capitalInicial !== null && capitalInicial !== undefined && capitalInicial !== '';
  return {
    resultado,
    capitalActual: tieneCapital ? redondea(Number(capitalInicial) + resultado, 2) : null,
    cerradas: resultados.length,
    abiertas: ops.length - resultados.length,
    ganadoras,
    pctGanadoras: resultados.length ? Math.round((ganadoras / resultados.length) * 100) : null,
  };
}

const PERIODOS = { 1: 4, 3: 13, 6: 26 }; // meses → semanas

/**
 * Fuerza relativa de cada sector contra el índice (Carr): (1 + r_sector) / (1 + r_índice) − 1, en %.
 * Usa la captura más reciente y, para cada periodo, la captura más cercana a esa fecha (±7 días).
 */
export function fuerzaRelativa(simbolos, precios) {
  const indice = simbolos.find(s => s.es_indice);
  const fechas = [...new Set(precios.map(p => p.fecha))].sort();
  const actual = fechas.length ? fechas[fechas.length - 1] : null;
  const precio = (sim, f) => {
    const p = precios.find(x => x.simbolo === sim && x.fecha === f);
    return p ? Number(p.precio) : null;
  };
  const referencia = semanas => {
    const objetivo = deClave(sumarDias(actual, -7 * semanas));
    let mejor = null, distancia = Infinity;
    for (const f of fechas) {
      if (f >= actual) continue;
      const d = Math.abs(deClave(f) - objetivo) / 86400000;
      if (d <= 7 && d < distancia) { mejor = f; distancia = d; }
    }
    return mejor;
  };
  const refs = actual ? Object.fromEntries(Object.entries(PERIODOS).map(([m, s]) => [m, referencia(s)])) : {};

  const filas = simbolos.filter(s => !s.es_indice).map(s => {
    const fr = {};
    for (const m of Object.keys(PERIODOS)) {
      const ref = refs[m];
      const v = indice && ref ? [precio(s.simbolo, actual), precio(s.simbolo, ref), precio(indice.simbolo, actual), precio(indice.simbolo, ref)] : [];
      fr[m] = v.length && v.every(x => x) ? redondea(((v[0] / v[1]) / (v[2] / v[3]) - 1) * 100) : null;
    }
    const valores = Object.values(fr).filter(x => x !== null);
    const promedio = valores.length ? redondea(valores.reduce((a, b) => a + b, 0) / valores.length) : null;
    return { simbolo: s.simbolo, nombre: s.nombre, sector: s.sector, fr, promedio };
  });
  filas.sort((a, b) => (a.promedio === null) - (b.promedio === null) || (b.promedio ?? 0) - (a.promedio ?? 0) || a.simbolo.localeCompare(b.simbolo));
  return { fecha: actual, faltaIndice: !indice || Boolean(actual && precio(indice.simbolo, actual) === null), filas };
}

// ───────────── Recordatorios ─────────────
// OJO: horaMexico y avisosQueTocan están copiadas en supabase/functions/recordatorios/index.ts.
// Si cambias una, cambia la otra.
const fmtMexico = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** Fecha, día (1 = lunes) y minuto del día en Guadalajara, sin importar la zona del aparato o del servidor. */
export function horaMexico(date) {
  const p = Object.fromEntries(fmtMexico.formatToParts(date).map(x => [x.type, x.value]));
  const fecha = `${p.year}-${p.month}-${p.day}`;
  return { fecha, dia: diaSemana(deClave(fecha)), minutos: Number(p.hour) * 60 + Number(p.minute) };
}

export const MINUTOS_AVISO = 5;

/** Bloques con interruptor prendido que empiezan dentro de 4 a 5 minutos (la ventana tolera un reloj retrasado). */
export function avisosQueTocan(bloques, activos, ahora) {
  const salida = [];
  for (const k of [MINUTOS_AVISO - 1, MINUTOS_AVISO]) {
    const t = ahora.minutos + k, otroDia = t >= 1440;
    const dia = otroDia ? (ahora.dia % 7) + 1 : ahora.dia;
    const fecha = otroDia ? sumarDias(ahora.fecha, 1) : ahora.fecha;
    for (const b of bloques) {
      const texto = (b.texto || '').trim();
      if (b.dia === dia && aMinutos(b.inicio) === t % 1440 && activos.has(texto)) {
        salida.push({ bloque_id: b.id, texto, inicio: b.inicio, fecha });
      }
    }
  }
  return salida;
}

const LETRAS_DIA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function diasCompactos(dias) {
  const ds = [...new Set(dias)].sort((a, b) => a - b), grupos = [];
  for (const d of ds) {
    const g = grupos[grupos.length - 1];
    if (g && d === g[1] + 1) g[1] = d; else grupos.push([d, d]);
  }
  return grupos.flatMap(([a, b]) => (b - a >= 2 ? [`${LETRAS_DIA[a - 1]}–${LETRAS_DIA[b - 1]}`]
    : Array.from({ length: b - a + 1 }, (_, i) => LETRAS_DIA[a - 1 + i]))).join(', ');
}

/** Un renglón por nombre de bloque, en el orden de su hora más temprana, con "L–V · 15:00". */
export function nombresDeBloques(bloques) {
  const grupos = new Map();
  for (const b of bloques) {
    const nombre = (b.texto || '').trim();
    if (!nombre) continue;
    if (!grupos.has(nombre)) grupos.set(nombre, { nombre, categoria: b.categoria, dias: [], horas: new Set(), min: Infinity });
    const g = grupos.get(nombre);
    g.dias.push(b.dia); g.horas.add(b.inicio); g.min = Math.min(g.min, aMinutos(b.inicio));
  }
  return [...grupos.values()]
    .sort((a, b) => a.min - b.min || a.nombre.localeCompare(b.nombre))
    .map(g => ({ nombre: g.nombre, categoria: g.categoria,
      resumen: `${diasCompactos(g.dias)} · ${g.horas.size === 1 ? [...g.horas][0] : 'varias horas'}` }));
}

// ───────────── Exportar ─────────────
/** Quita columnas internas y cambia referencias por nombres: cambios = { columna: [nuevoNombre, {id: nombre}] }. */
export function filasExport(filas, cambios = {}) {
  return filas.map(f => {
    const o = {};
    for (const [k, v] of Object.entries(f)) {
      if (k === 'id' || k === 'user_id') continue;
      if (cambios[k]) { const [nombre, mapa] = cambios[k]; o[nombre] = mapa[v] ?? v; } else o[k] = Array.isArray(v) ? v.join(', ') : v;
    }
    return o;
  });
}

/** "quedan 1 h 5 min" */
export function duracionTexto(ms) {
  const min = Math.max(0, Math.ceil(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
