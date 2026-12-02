// Pruebas automáticas: abre tests.html en el navegador.
import {
  fechaClave, diaSemana, aMinutos, deMinutos, bloqueActual,
  aplicaHabito, puntajeDia, categoriaDe, esCierre,
} from './logic.js';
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

const resumen = document.getElementById('resumen');
resumen.textContent = ok === total ? `✓ Todas pasaron (${ok} de ${total})` : `✗ ${total - ok} fallaron (${ok} de ${total} pasaron)`;
resumen.className = ok === total ? 'ok' : 'mal';
