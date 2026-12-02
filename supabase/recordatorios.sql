-- Sistema de Emilio — recordatorios (Fase 4)
-- Pega TODO este archivo en Supabase → SQL Editor → New query → Run.
-- Se puede correr más de una vez sin romper nada. No contiene llaves.

-- ───────────── Tablas ─────────────
-- Un interruptor por nombre de bloque.
create table if not exists recordatorios (
  id       bigint generated always as identity primary key,
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  nombre   text not null,
  activo   boolean not null default false,
  unique (user_id, nombre)
);

-- Cada aparato (iPhone, compu) que activó los avisos.
create table if not exists suscripciones_push (
  id        bigint generated always as identity primary key,
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint  text not null unique,
  p256dh    text not null,
  auth      text not null,
  aparato   text,
  creado    timestamptz not null default now()
);

-- Avisos ya mandados, para no repetir.
create table if not exists avisos_enviados (
  id        bigint generated always as identity primary key,
  user_id   uuid not null references auth.users on delete cascade,
  bloque_id bigint not null,
  fecha     date not null,
  unique (user_id, bloque_id, fecha)
);

do $$
declare t text;
begin
  foreach t in array array['recordatorios', 'suscripciones_push', 'avisos_enviados'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists dueno on %I', t);
    execute format(
      'create policy dueno on %I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('revoke all on %I from anon', t);
  end loop;
end $$;

grant usage, select on all sequences in schema public to authenticated;

-- Configuración interna: la llena la función "recordatorios" la primera vez que activas los avisos.
-- Nadie desde la app puede leerla (sin políticas y sin permisos).
create table if not exists push_config (
  id          smallint primary key default 1 check (id = 1),
  url         text,
  clave_cron  text not null default gen_random_uuid()::text,
  vapid       jsonb
);
insert into push_config (id) values (1) on conflict (id) do nothing;
alter table push_config enable row level security;
revoke all on push_config from anon, authenticated;

-- La función "recordatorios" entra como service_role: necesita permiso explícito en las tablas que usa
-- (en proyectos nuevos de Supabase no se da solo).
grant select, insert, update, delete
  on push_config, recordatorios, suscripciones_push, avisos_enviados, rutina_bloques to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ───────────── Reloj de cada minuto ─────────────
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('recordatorios') where exists (select 1 from cron.job where jobname = 'recordatorios');
select cron.schedule('recordatorios', '* * * * *', $cron$
  select net.http_post(
    url     := c.url || '/functions/v1/recordatorios',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-clave-cron', c.clave_cron),
    body    := '{"accion":"enviar"}'::jsonb
  )
  from public.push_config c
  where c.url is not null and c.vapid is not null;
$cron$);
