// Avisos (notificaciones) en este aparato: activar, desactivar y probar.
// La suscripción es la dirección a la que Supabase le manda avisos a este aparato.
import { db, llamarFuncion } from './api.js';

const FUNCION = 'recordatorios';

/** ¿Este navegador puede recibir avisos? En iPhone solo con la app instalada (iOS 16.4 o más). */
export const soporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export const permisoNegado = () => soporta() && Notification.permission === 'denied';

async function registro() {
  return navigator.serviceWorker.ready;
}

export async function suscripcionActual() {
  if (!soporta()) return null;
  return (await registro()).pushManager.getSubscription();
}

function bytesDeBase64Url(texto) {
  const b64 = (texto + '='.repeat((4 - (texto.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), c => c.charCodeAt(0));
}

const nombreAparato = () => (/iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : 'Computadora');

export async function activar() {
  if (!soporta()) throw new Error('Este navegador no puede recibir avisos.');
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') throw new Error('No diste permiso para avisos. Puedes darlo en Configuración del iPhone → Notificaciones.');
  const { llave } = await llamarFuncion(FUNCION, { accion: 'llave' });
  const reg = await registro();
  let sub = await reg.pushManager.getSubscription();
  if (sub) await sub.unsubscribe(); // por si quedó una con otra llave
  sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDeBase64Url(llave) });
  try { await guardar(sub); }
  catch (e) { await sub.unsubscribe().catch(() => {}); throw e; } // que el aparato no crea que quedó activo
}

/** Guarda en Supabase la dirección de este aparato. */
async function guardar(sub) {
  const { endpoint, keys } = sub.toJSON();
  await db.upsert('suscripciones_push', [{ endpoint, p256dh: keys.p256dh, auth: keys.auth, aparato: nombreAparato() }], 'endpoint');
}

/** ¿Supabase tiene registrado este aparato? Si no, lo vuelve a guardar. Devuelve true si quedó registrado. */
export async function asegurarRegistro(sub) {
  const filas = await db.listar('suscripciones_push', { filtros: { endpoint: `eq.${sub.endpoint}` }, select: 'id' });
  if (filas.length) return true;
  await guardar(sub);
  return true;
}

export async function desactivar() {
  const sub = await suscripcionActual();
  if (!sub) return;
  await db.borrar('suscripciones_push', { endpoint: `eq.${sub.endpoint}` });
  await sub.unsubscribe();
}

/** Manda un aviso de prueba a todos los aparatos activados. Devuelve a cuántos llegó. */
export async function probar() {
  const { enviados } = await llamarFuncion(FUNCION, { accion: 'prueba' });
  return enviados;
}
