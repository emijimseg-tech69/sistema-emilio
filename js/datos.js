// Lecturas y escrituras de la app, en un solo lugar.
import { db } from './api.js';

export const bloques = () => db.listar('rutina_bloques', { orden: 'dia.asc,inicio.asc' });
export const reglas = () => db.listar('reglas', { orden: 'orden.asc,id.asc' });
export const habitos = () => db.listar('habitos', { filtros: { activo: 'eq.true' }, orden: 'orden.asc,id.asc' });

const entre = (desde, hasta) => [['fecha', `gte.${desde}`], ['fecha', `lte.${hasta}`]];

export const registrosEntre = (desde, hasta) =>
  db.listar('registros_habitos', { filtros: entre(desde, hasta) });

export const diasEntre = (desde, hasta) => db.listar('dias', { filtros: entre(desde, hasta) });

export const marcarHabito = (fecha, habito_id, hecho) =>
  db.upsert('registros_habitos', [{ fecha, habito_id, hecho }], 'user_id,fecha,habito_id');

export const guardarDia = (fecha, cambios) =>
  db.upsert('dias', [{ fecha, ...cambios }], 'user_id,fecha');
