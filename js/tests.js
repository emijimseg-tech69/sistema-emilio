// Pruebas automáticas: abre tests.html en el navegador.
import {
  fechaClave, diaSemana, aMinutos, deMinutos, bloqueActual,
  aplicaHabito, puntajeDia, categoriaDe, esCierre,
} from './logic.js';
import {
  INTERVALOS, sumarDias, lunesDe, siguienteRepaso, ideasPendientes, agruparRepaso, promedioSemana,
} from './logic.js';
import { numero, resultadoOperacion, riesgoOperacion, resumenBitacora, fuerzaRelativa } from './logic.js';
import { horaMexico, avisosQueTocan, nombresDeBloques, filasExport } from './logic.js';
import { leerLibro, serialAFecha, fraccionAHora } from './importar.js';

const salida = document.getElementById('salida');
let total = 0, ok = 0;

function prueba(nombre, fn) {
  total++;
  const li = document.createElement('li');
  try { fn(); ok++; li.textContent = '✓ ' + nombre; li.className = 'ok'; }
  catch (e) { li.textContent = '✗ ' + nombre + ' — ' + e.message; li.className = 'mal'; console.error(nombre, e); }
  salida.appendChild(li);
}
function igual(a, b) {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error(`esperaba ${B} y obtuve ${A}`);
}

// ── Datos de prueba ──
const B = (dia, inicio, fin, texto) => ({ dia, inicio, fin, texto, categoria: categoriaDe(texto) });
const bloques = [];
for (let d = 1; d <= 7; d++) bloques.push(B(d, '23:00', '07:00', 'Dormir'));
bloques.push(B(1, '08:45', '10:15', 'SAAR — bloque profundo 1'));
bloques.push(B(1, '10:15', '10:30', 'Pausa: caminar, agua'));
bloques.push(B(6, '17:00', '22:00', 'Noche libre'));
bloques.push(B(6, '22:30', '23:00', 'Cierre del día'));

const lunes = (h, m) => new Date(2026, 10, 30, h, m);   // 30 nov 2026 es lunes

// ── Fechas y horas ──
prueba('fechaClave usa hora local', () => igual(fechaClave(new Date(2026, 11, 1, 23, 59)), '2026-12-01'));
prueba('diaSemana: lunes = 1, domingo = 7', () => {
  igual(diaSemana(new Date(2026, 10, 30)), 1);
  igual(diaSemana(new Date(2026, 11, 6)), 7);
});
prueba('aMinutos / deMinutos', () => { igual(aMinutos('07:15'), 435); igual(deMinutos(435), '07:15'); });

// ── Bloque actual ──
prueba('lunes 09:00 → SAAR bloque 1, sigue a las 10:15', () => {
  const r = bloqueActual(bloques, lunes(9, 0));
  igual(r.actual.texto, 'SAAR — bloque profundo 1');
  igual(r.siguiente.inicio, '10:15');
  igual(r.finActual.getHours(), 10);
  igual(r.inicioSiguiente.getMinutes(), 15);
});
prueba('martes 02:00 → Dormir del lunes, termina 07:00 del martes', () => {
  const r = bloqueActual(bloques, new Date(2026, 11, 1, 2, 0));
  igual(r.actual.texto, 'Dormir');
  igual(r.actual.dia, 1);
  igual(fechaClave(r.finActual), '2026-12-01');
  igual(r.finActual.getHours(), 7);
});
prueba('sábado 22:10 (hueco) → sin bloque, sigue 22:30', () => {
  const r = bloqueActual(bloques, new Date(2026, 11, 5, 22, 10));
  igual(r.actual, null);
  igual(r.siguiente.inicio, '22:30');
});
prueba('lunes 23:30 → Dormir; lo siguiente es mañana', () => {
  const r = bloqueActual(bloques, lunes(23, 30));
  igual(r.actual.texto, 'Dormir');
  igual(r.siguiente.dia, 2);
  igual(fechaClave(r.inicioSiguiente), '2026-12-01');
});
prueba('sin bloques → todo null', () => {
  const r = bloqueActual([], lunes(9, 0));
  igual([r.actual, r.siguiente], [null, null]);
});

// ── Hábitos ──
const habitos = [
  { id: 1, nombre: 'Meditar', dias: [1, 2, 3, 4, 5, 6, 7] },
  { id: 2, nombre: 'Gym', dias: [1, 2, 3, 4, 5, 6] },
];
prueba('aplicaHabito: Gym no aplica domingo', () => {
  igual(aplicaHabito(habitos[1], '2026-12-06'), false);
  igual(aplicaHabito(habitos[1], '2026-12-05'), true);
});
prueba('puntaje del domingo ignora Gym', () => {
  const regs = [{ fecha: '2026-12-06', habito_id: 1, hecho: true }, { fecha: '2026-12-06', habito_id: 2, hecho: true }];
  igual(puntajeDia(habitos, regs, '2026-12-06'), { hechos: 1, total: 1, pct: 100 });
});
prueba('puntaje lunes 1 de 2 = 50 %', () => {
  const regs = [{ fecha: '2026-11-30', habito_id: 2, hecho: true }, { fecha: '2026-11-30', habito_id: 1, hecho: false }];
  igual(puntajeDia(habitos, regs, '2026-11-30'), { hechos: 1, total: 2, pct: 50 });
});
prueba('puntaje sin hábitos → pct null', () => igual(puntajeDia([], [], '2026-11-30').pct, null));

// ── Categorías ──
prueba('categorías de la rutina', () => {
  igual(categoriaDe('Campo: misceláneas o SAAR'), 'campo');
  igual(categoriaDe('Pausa: caminar, agua (sin redes)'), 'descanso');
  igual(categoriaDe('SAAR ligero: WhatsApp, pendientes'), 'saar');
  igual(categoriaDe('Traslado a la EBC (podcast)'), 'escuela');
  igual(categoriaDe('EBC · en recesos: tareas o SAAR ligero'), 'escuela');
  igual(categoriaDe('Inversión: Bolsa Virtual + Anki 10 min'), 'aprendizaje');
  igual(categoriaDe('Gym 90 min'), 'salud');
  igual(categoriaDe('Despertar · agua · meditar 10 min'), 'salud');
  igual(categoriaDe('Casa: cocina, trastes y comida'), 'casa');
  igual(categoriaDe('Social / familia'), 'casa');
  igual(categoriaDe('Libre: MTB, salir, descansar'), 'descanso');
  igual(categoriaDe('Algo raro'), 'descanso');
});
prueba('esCierre', () => {
  igual(esCierre('Cena ligera · anotar 3 prioridades de mañana'), true);
  igual(esCierre('Cierre del día'), true);
  igual(esCierre('Gym'), false);
});

// ── Repaso espaciado ──
prueba('intervalos 1, 3, 7, 14, 30', () => igual(INTERVALOS, [1, 3, 7, 14, 30]));
prueba('sumarDias cruza de mes y de año', () => {
  igual(sumarDias('2026-11-30', 1), '2026-12-01');
  igual(sumarDias('2026-12-31', 1), '2027-01-01');
  igual(sumarDias('2026-12-01', -1), '2026-11-30');
});
prueba('lunesDe', () => {
  igual(lunesDe('2026-12-06'), '2026-11-30');
  igual(lunesDe('2026-11-30'), '2026-11-30');
  igual(lunesDe('2026-12-02'), '2026-11-30');
});
prueba('recordada en nivel 0 → nivel 1, repaso en 3 días', () =>
  igual(siguienteRepaso({ nivel: 0 }, true, '2026-12-02'), { nivel: 1, proximo_repaso: '2026-12-05', dominada: false }));
prueba('recordada en nivel 3 → nivel 4, repaso en 30 días', () =>
  igual(siguienteRepaso({ nivel: 3 }, true, '2026-12-01'), { nivel: 4, proximo_repaso: '2026-12-31', dominada: false }));
prueba('recordada en nivel 4 → dominada', () =>
  igual(siguienteRepaso({ nivel: 4, proximo_repaso: '2026-12-31' }, true, '2026-12-31').dominada, true));
prueba('no recordada → vuelve a 1 día', () =>
  igual(siguienteRepaso({ nivel: 3 }, false, '2026-12-01'), { nivel: 0, proximo_repaso: '2026-12-02', dominada: false }));
const ideas = [
  { id: 1, libro_id: 7, fecha: '2026-11-28', texto: 'a', nivel: 0, proximo_repaso: '2026-11-29', dominada: false },
  { id: 2, libro_id: 7, fecha: '2026-11-28', texto: 'b', nivel: 0, proximo_repaso: '2026-11-29', dominada: false },
  { id: 3, libro_id: 9, fecha: '2026-11-30', texto: 'c', nivel: 0, proximo_repaso: '2026-12-01', dominada: false },
  { id: 4, libro_id: 9, fecha: '2026-11-30', texto: 'd', nivel: 1, proximo_repaso: '2026-12-03', dominada: false },
  { id: 5, libro_id: 9, fecha: '2026-11-01', texto: 'e', nivel: 4, proximo_repaso: '2026-11-20', dominada: true },
];
prueba('ideasPendientes: vencidas y no dominadas', () =>
  igual(ideasPendientes(ideas, '2026-12-01').map(i => i.id), [1, 2, 3]));
prueba('agruparRepaso: por libro y sesión, la más antigua primero', () =>
  igual(agruparRepaso(ideasPendientes(ideas, '2026-12-01')).map(g => [g.libro_id, g.fecha, g.ideas.length]),
    [[7, '2026-11-28', 2], [9, '2026-11-30', 1]]));

// ── Semana ──
prueba('promedioSemana: solo días con registro y hasta hoy', () => {
  const regs = [
    { fecha: '2026-11-30', habito_id: 1, hecho: true }, { fecha: '2026-11-30', habito_id: 2, hecho: true },   // 100
    { fecha: '2026-12-01', habito_id: 1, hecho: true }, { fecha: '2026-12-01', habito_id: 2, hecho: false },  // 50
    { fecha: '2026-12-03', habito_id: 1, hecho: true },                                                       // futuro
  ];
  igual(promedioSemana(habitos, regs, '2026-11-30', '2026-12-02'), { pct: 75, dias: 2 });
});
prueba('promedioSemana sin datos → null', () =>
  igual(promedioSemana(habitos, [], '2026-11-30', '2026-12-06'), { pct: null, dias: 0 }));

// ── Inversión: bitácora ──
prueba('numero acepta coma decimal y vacío', () => {
  igual(numero('12,5'), 12.5); igual(numero(' 1000 '), 1000); igual(numero(''), null); igual(numero('abc'), null);
});
const gana = { precio_entrada: 100, cantidad: 10, stop: 95, precio_salida: 110 };
const pierde = { precio_entrada: 50, cantidad: 20, stop: 45, precio_salida: 45 };
const abierta = { precio_entrada: 20, cantidad: 100, stop: 18, precio_salida: null };
prueba('resultado de operación ganadora y perdedora', () => {
  igual(resultadoOperacion(gana), { pesos: 100, pct: 10 });
  igual(resultadoOperacion(pierde), { pesos: -100, pct: -10 });
  igual(resultadoOperacion(abierta), null);
});
prueba('venta en corto (stop arriba de la entrada): gana si baja', () => {
  const corto = { precio_entrada: 100, cantidad: 10, stop: 105, precio_salida: 90 };
  igual(resultadoOperacion(corto), { pesos: 100, pct: 10 });
  igual(resultadoOperacion({ ...corto, precio_salida: 110 }), { pesos: -100, pct: -10 });
});
prueba('riesgo: lo que pierdes si toca el stop', () => {
  igual(riesgoOperacion(abierta, 10000), { pesos: 200, pct: 2 });
  igual(riesgoOperacion(abierta, null), { pesos: 200, pct: null });
});
prueba('resumen de bitácora con capital inicial', () => igual(resumenBitacora([gana, pierde, abierta, gana], 10000),
  { resultado: 100, capitalActual: 10100, cerradas: 3, abiertas: 1, ganadoras: 2, pctGanadoras: 67 }));
prueba('resumen sin capital inicial ni cerradas', () => igual(resumenBitacora([abierta], null),
  { resultado: 0, capitalActual: null, cerradas: 0, abiertas: 1, ganadoras: 0, pctGanadoras: null }));

// ── Inversión: fuerza relativa ──
const sims = [
  { simbolo: 'SPY', nombre: 'S&P 500', es_indice: true },
  { simbolo: 'XLE', nombre: 'Energía', sector: 'Energía' },
  { simbolo: 'XLK', nombre: 'Tecnología', sector: 'Tecnología' },
  { simbolo: 'XLU', nombre: 'Servicios públicos', sector: 'Servicios públicos' },
];
const P = (fecha, simbolo, precio) => ({ fecha, simbolo, precio });
const precios = [
  ...['2026-05-29', '2026-08-28', '2026-11-02'].flatMap(f => [P(f, 'SPY', 100), P(f, 'XLK', 50), P(f, 'XLE', 80)]),
  P('2026-11-27', 'SPY', 110), P('2026-11-27', 'XLK', 66), P('2026-11-27', 'XLE', 80), P('2026-11-27', 'XLU', 70),
];
prueba('fuerza relativa: ordena del más fuerte al más débil', () => {
  const r = fuerzaRelativa(sims, precios);
  igual(r.fecha, '2026-11-27');
  igual(r.faltaIndice, false);
  igual(r.filas.map(f => [f.simbolo, f.fr[1], f.fr[3], f.fr[6], f.promedio]), [
    ['XLK', 20, 20, 20, 20],
    ['XLE', -9.1, -9.1, -9.1, -9.1],
    ['XLU', null, null, null, null],
  ]);
});
prueba('fuerza relativa sin SPY → falta índice', () => {
  const r = fuerzaRelativa(sims.slice(1), precios.filter(p => p.simbolo !== 'SPY'));
  igual(r.faltaIndice, true);
  igual(r.filas.every(f => f.promedio === null), true);
});
prueba('fuerza relativa sin precios', () => igual(fuerzaRelativa(sims, []).fecha, null));

// ── Importar ──
prueba('serialAFecha y fraccionAHora', () => {
  igual(serialAFecha(46357), '2026-12-01');
  igual(fraccionAHora(0.958333333), '23:00');
  igual(fraccionAHora(0.3125), '07:30');
});

const libro = {
  'Rutina': [
    ['Hora', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'],
    ['7:00 – 7:15', 'Despertar', 'Despertar', 'Despertar', 'Despertar', 'Despertar', 'Despertar', 'Despertar'],
    ['22:00 – 22:30', 'Regreso a casa', 'Regreso', 'Regreso', 'Regreso', 'Regreso', '—', '—'],
    [0.958333333, 'Dormir', 'Dormir', 'Dormir', 'Dormir', 'Dormir', 'Dormir', 'Dormir'],
    [],
    ['Colores: azul = SAAR'],
    ['Reglas con costo (no prohibiciones)'],
    ['1. Instagram fuera del celular.'],
    ['2. Tele: nada de zapping.'],
  ],
  'Hábitos': [
    ['Fecha', 'Puntaje', 'Despertar 7:00', 'SAAR bloque 1', 'Lectura 45 min', 'Inversión + Anki', 'Notas del día'],
    [46357, 0, true, false, false, false, 'buen día'],
    [46358, 0, false, false, false, false],
  ],
  'Lecturas': [
    ['Libro', 'Autor', 'Estado', 'Para qué lo leo', 'Prioridad', 'Inicio', 'Fin', '3 ideas clave'],
    ['Libro A', 'Autora', 'Leyendo', 'Para algo', 1, 46357, null],
    [],
  ],
};
prueba('leerLibro: rutina (omite "—", Dormir termina a las 07:00)', () => {
  const r = leerLibro(libro);
  igual(r.bloques.length, 7 + 5 + 7);
  const dormir = r.bloques.find(b => b.texto === 'Dormir' && b.dia === 1);
  igual([dormir.inicio, dormir.fin, dormir.categoria], ['23:00', '07:00', 'descanso']);
  igual(r.bloques.some(b => b.dia === 6 && b.inicio === '22:00'), false);
  igual(r.bloques[0], { dia: 1, inicio: '07:00', fin: '07:15', texto: 'Despertar', categoria: 'salud' });
});
prueba('leerLibro: reglas sin número', () => {
  igual(leerLibro(libro).reglas, [{ orden: 1, texto: 'Instagram fuera del celular.' }, { orden: 2, texto: 'Tele: nada de zapping.' }]);
});
prueba('leerLibro: hábitos con días, registros y notas', () => {
  const r = leerLibro(libro);
  igual(r.habitos.map(h => h.nombre), ['Despertar 7:00', 'SAAR bloque 1', 'Lectura 45 min', 'Inversión + Anki']);
  igual(r.habitos[1].dias, [1, 2, 3, 4, 5, 6]);
  igual(r.habitos[2].dias, [1, 2, 3, 4, 5, 7]);
  igual(r.habitos[3].dias, [1, 2, 3, 4, 5]);
  igual(r.registros, [{ fecha: '2026-12-01', nombre: 'Despertar 7:00' }]);
  igual(r.notas, [{ fecha: '2026-12-01', nota: 'buen día' }]);
});
prueba('leerLibro: libros', () => {
  igual(leerLibro(libro).libros, [{
    titulo: 'Libro A', autor: 'Autora', estado: 'Leyendo', para_que: 'Para algo',
    prioridad: 1, inicio: '2026-12-01', fin: null,
  }]);
});
prueba('leerLibro: hojas faltantes no truenan', () => {
  igual(leerLibro({}), { bloques: [], reglas: [], habitos: [], registros: [], notas: [], libros: [] });
});

// ── Fase 4: avisos y exportar ──
prueba('horaMexico: 21:00 UTC = 15:00 en Guadalajara', () => {
  igual(horaMexico(new Date('2026-12-01T21:00:00Z')), { fecha: '2026-12-01', dia: 2, minutos: 900 });
});
const bloquesAviso = [
  { id: 1, dia: 2, inicio: '15:00', fin: '16:00', texto: 'Inversión + Anki ' },
  { id: 2, dia: 2, inicio: '15:00', fin: '16:00', texto: 'Libre' },
  { id: 3, dia: 3, inicio: '00:03', fin: '06:00', texto: 'Dormir' },
];
const activos = new Set(['Inversión + Anki', 'Dormir']);
const martes = minutos => ({ fecha: '2026-12-01', dia: 2, minutos });
prueba('avisosQueTocan: 5 minutos antes, solo nombres prendidos', () => {
  igual(avisosQueTocan(bloquesAviso, activos, martes(14 * 60 + 55)),
    [{ bloque_id: 1, texto: 'Inversión + Anki', inicio: '15:00', fecha: '2026-12-01' }]);
});
prueba('avisosQueTocan: ventana de 4 a 5 minutos', () => {
  igual(avisosQueTocan(bloquesAviso, activos, martes(14 * 60 + 56)).length, 1);
  igual(avisosQueTocan(bloquesAviso, activos, martes(14 * 60 + 54)).length, 0);
});
prueba('avisosQueTocan: bloque de las 00:03 avisa 23:58 del día anterior', () => {
  igual(avisosQueTocan(bloquesAviso, activos, martes(23 * 60 + 58)),
    [{ bloque_id: 3, texto: 'Dormir', inicio: '00:03', fecha: '2026-12-02' }]);
});
prueba('nombresDeBloques: únicos, ordenados y con resumen', () => {
  const bs = [];
  for (let d = 1; d <= 6; d++) bs.push({ dia: d, inicio: '06:00', fin: '07:00', texto: 'Gym', categoria: 'salud' });
  for (const d of [1, 3, 5]) {
    bs.push({ dia: d, inicio: '21:00', fin: '22:00', texto: 'Lectura', categoria: 'aprendizaje' });
    bs.push({ dia: d, inicio: '07:00', fin: '08:00', texto: 'Lectura ', categoria: 'aprendizaje' });
  }
  igual(nombresDeBloques(bs), [
    { nombre: 'Gym', categoria: 'salud', resumen: 'L–S · 06:00' },
    { nombre: 'Lectura', categoria: 'aprendizaje', resumen: 'L, X, V · varias horas' },
  ]);
});
prueba('filasExport: sin id ni user_id y con nombres en lugar de referencias', () => {
  const filas = [{ id: 9, user_id: 'u', fecha: '2026-12-01', habito_id: 4, hecho: true }];
  igual(filasExport(filas, { habito_id: ['Hábito', { 4: 'Gym' }] }), [{ fecha: '2026-12-01', 'Hábito': 'Gym', hecho: true }]);
  igual(filasExport([{ nombre: 'Gym', dias: [1, 2, 3] }]), [{ nombre: 'Gym', dias: '1, 2, 3' }]);
});

const resumen = document.getElementById('resumen');
resumen.textContent = ok === total ? `✓ Todas pasaron (${ok} de ${total})` : `✗ ${total - ok} fallaron (${ok} de ${total} pasaron)`;
resumen.className = ok === total ? 'ok' : 'mal';
