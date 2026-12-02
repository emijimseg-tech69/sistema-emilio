// Sistema de Emilio — función "recordatorios" (Supabase Edge Function).
// Se pega en Supabase → Edge Functions → Deploy a new function → Via Editor, con el nombre "recordatorios",
// y en sus ajustes se apaga "Verify JWT" (esta función revisa por su cuenta quién la llama).
// No contiene llaves: las de notificación se generan aquí la primera vez y se guardan en la tabla push_config.
//
// Acciones (POST con JSON):
//   { accion: 'enviar' }  ← el reloj de cada minuto (encabezado x-clave-cron)
//   { accion: 'llave' }   ← la app, con la sesión de Emilio: devuelve la llave pública para registrar el aparato
//   { accion: 'prueba' }  ← la app, con la sesión de Emilio: manda un aviso de prueba
import * as webpush from 'jsr:@negrel/webpush@0.5.0';
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_PROYECTO = Deno.env.get('SUPABASE_URL')!;
const LLAVE_ADMIN = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default;
const CONTACTO = 'https://emijimseg-tech69.github.io/sistema-emilio/';
const admin = createClient(URL_PROYECTO, LLAVE_ADMIN, { auth: { persistSession: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const responder = (datos: unknown, status = 200) =>
  new Response(JSON.stringify(datos), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ───────── Copia de js/logic.js (horaMexico y avisosQueTocan). Si cambias una, cambia la otra. ─────────
const fmtMexico = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const aMinutos = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const diaSemanaDe = (fecha: string) => { const [y, m, d] = fecha.split('-').map(Number); return ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7) + 1; };
const sumarDias = (fecha: string, n: number) => { const [y, m, d] = fecha.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

function horaMexico(date: Date) {
  const p = Object.fromEntries(fmtMexico.formatToParts(date).map(x => [x.type, x.value]));
  const fecha = `${p.year}-${p.month}-${p.day}`;
  return { fecha, dia: diaSemanaDe(fecha), minutos: Number(p.hour) * 60 + Number(p.minute) };
}

// deno-lint-ignore no-explicit-any
function avisosQueTocan(bloques: any[], activos: Set<string>, ahora: { fecha: string; dia: number; minutos: number }) {
  const salida = [];
  for (const k of [4, 5]) {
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
// ─────────────────────────────────────────────────────────────────────────────

async function leerConfig() {
  const { data, error } = await admin.from('push_config').select('*').eq('id', 1).single();
  if (error) throw new Error(`No encuentro push_config: ${error.message}. ¿Corriste recordatorios.sql?`);
  return data;
}

/** Llaves de notificación (VAPID). La primera vez se generan y se guardan, junto con la dirección del proyecto. */
async function llaves() {
  const config = await leerConfig();
  let exportadas = config.vapid;
  if (!exportadas) {
    exportadas = await webpush.exportVapidKeys(await webpush.generateVapidKeys({ extractable: true }));
  }
  if (!config.vapid || config.url !== URL_PROYECTO) {
    const { error } = await admin.from('push_config').update({ vapid: exportadas, url: URL_PROYECTO }).eq('id', 1);
    if (error) throw new Error(error.message);
  }
  return webpush.importVapidKeys(exportadas, { extractable: false });
}

async function servidor() {
  return webpush.ApplicationServer.new({ contactInformation: CONTACTO, vapidKeys: await llaves() });
}

/** Manda un aviso a todos los aparatos de un usuario. Borra los que ya no existen. Devuelve cuántos llegaron. */
// deno-lint-ignore no-explicit-any
async function mandar(app: any, subs: any[], aviso: { titulo: string; texto: string; tag: string }) {
  let enviados = 0;
  for (const s of subs) {
    try {
      await app.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } })
        .pushTextMessage(JSON.stringify({ ...aviso, url: './#hoy' }), { ttl: 900, urgency: webpush.Urgency.High });
      enviados++;
    } catch (e) {
      if (e instanceof webpush.PushMessageError && (e.isGone() || e.response.status === 404)) {
        await admin.from('suscripciones_push').delete().eq('id', s.id);
      } else {
        console.error('No se pudo mandar a', s.aparato, e instanceof webpush.PushMessageError ? e.response.status : e);
      }
    }
  }
  return enviados;
}

async function enviarPendientes() {
  const ahora = horaMexico(new Date());
  const [{ data: activos }, { data: subs }] = await Promise.all([
    admin.from('recordatorios').select('user_id,nombre').eq('activo', true),
    admin.from('suscripciones_push').select('*'),
  ]);
  if (!activos?.length || !subs?.length) return { enviados: 0 };
  const usuarios = [...new Set(subs.map(s => s.user_id))];
  const { data: bloques } = await admin.from('rutina_bloques').select('id,user_id,dia,inicio,texto').in('user_id', usuarios);

  let app = null, enviados = 0;
  for (const u of usuarios) {
    const nombres = new Set(activos.filter(a => a.user_id === u).map(a => a.nombre));
    const tocan = avisosQueTocan((bloques ?? []).filter(b => b.user_id === u), nombres, ahora);
    if (!tocan.length) continue;
    // Solo se manda lo que no se había mandado (si el reloj llama dos veces, la segunda no inserta nada).
    const { data: nuevos } = await admin.from('avisos_enviados')
      .upsert(tocan.map(t => ({ user_id: u, bloque_id: t.bloque_id, fecha: t.fecha })),
        { onConflict: 'user_id,bloque_id,fecha', ignoreDuplicates: true })
      .select('bloque_id');
    app ??= await servidor();
    for (const t of tocan.filter(t => nuevos?.some(n => n.bloque_id === t.bloque_id))) {
      enviados += await mandar(app, subs.filter(s => s.user_id === u), { titulo: t.texto, texto: `Empieza a las ${t.inicio}`, tag: t.texto });
    }
  }
  await admin.from('avisos_enviados').delete().lt('fecha', sumarDias(ahora.fecha, -7));
  return { enviados };
}

async function usuario(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { data } = await admin.auth.getUser(token);
  return data.user ?? null;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const { accion } = await req.json().catch(() => ({}));

    if (accion === 'enviar') {
      const config = await leerConfig();
      if (req.headers.get('x-clave-cron') !== config.clave_cron) return responder({ error: 'No autorizado' }, 401);
      return responder(await enviarPendientes());
    }

    const yo = await usuario(req);
    if (!yo) return responder({ error: 'Tu sesión terminó. Vuelve a entrar.' }, 401);

    if (accion === 'llave') {
      return responder({ llave: await webpush.exportApplicationServerKey(await llaves()) });
    }
    if (accion === 'prueba') {
      const { data: subs } = await admin.from('suscripciones_push').select('*').eq('user_id', yo.id);
      if (!subs?.length) return responder({ enviados: 0 });
      const enviados = await mandar(await servidor(), subs, { titulo: 'Aviso de prueba', texto: 'Así se verán tus recordatorios.', tag: 'prueba' });
      return responder({ enviados });
    }
    return responder({ error: 'Acción desconocida' }, 400);
  } catch (e) {
    console.error(e);
    return responder({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
