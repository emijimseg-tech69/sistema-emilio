-- Sistema de Emilio — esquema de la base de datos
-- Pega TODO este archivo en Supabase → SQL Editor → New query → Run.
-- Se puede correr más de una vez sin romper nada.

-- ───────────── Rutina ─────────────
create table if not exists rutina_bloques (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  dia        smallint not null check (dia between 1 and 7),          -- 1 = lunes … 7 = domingo
  inicio     text not null check (inicio ~ '^\d{2}:\d{2}$'),
  fin        text not null check (fin ~ '^\d{2}:\d{2}$'),
  texto      text not null,
  categoria  text not null default 'descanso'
);

create table if not exists reglas (
  id       bigint generated always as identity primary key,
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  orden    int not null default 0,
  texto    text not null
);

-- ───────────── Hábitos ─────────────
create table if not exists habitos (
  id       bigint generated always as identity primary key,
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  nombre   text not null,
  orden    int not null default 0,
  dias     smallint[] not null default '{1,2,3,4,5,6,7}',
  activo   boolean not null default true,
  unique (user_id, nombre)
);

create table if not exists registros_habitos (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  fecha      date not null,
  habito_id  bigint not null references habitos on delete cascade,
  hecho      boolean not null default true,
  unique (user_id, fecha, habito_id)
);

create table if not exists dias (
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  fecha       date not null,
  nota        text,
  prioridad1  text,
  prioridad2  text,
  prioridad3  text,
  primary key (user_id, fecha)
);

-- ───────────── Lecturas (Fase 2) ─────────────
create table if not exists libros (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  titulo     text not null,
  autor      text,
  estado     text not null default 'Por leer',
  para_que   text,
  prioridad  smallint,
  inicio     date,
  fin        date,
  unique (user_id, titulo)
);

create table if not exists ideas (
  id              bigint generated always as identity primary key,
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  libro_id        bigint not null references libros on delete cascade,
  fecha           date not null default current_date,
  texto           text not null,
  nivel           smallint not null default 0,      -- 0..4 → repaso a 1, 3, 7, 14, 30 días
  proximo_repaso  date not null default current_date + 1,
  dominada        boolean not null default false
);

create table if not exists repasos (
  id        bigint generated always as identity primary key,
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  idea_id   bigint not null references ideas on delete cascade,
  fecha     date not null default current_date,
  recordo   boolean not null
);

-- ───────────── Inversión (Fase 3) ─────────────
create table if not exists operaciones (
  id              bigint generated always as identity primary key,
  user_id         uuid not null default auth.uid() references auth.users on delete cascade,
  fecha           date not null default current_date,
  sector          text,
  emisora         text not null,
  tesis           text not null,
  precio_entrada  numeric not null,
  cantidad        numeric not null,
  stop            numeric not null,
  precio_salida   numeric,
  fecha_salida    date,
  leccion         text
);

create table if not exists simbolos (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  simbolo    text not null,
  nombre     text,
  sector     text,
  es_indice  boolean not null default false,
  unique (user_id, simbolo)
);

create table if not exists precios_semanales (
  id        bigint generated always as identity primary key,
  user_id   uuid not null default auth.uid() references auth.users on delete cascade,
  fecha     date not null,
  simbolo   text not null,
  precio    numeric not null,
  unique (user_id, fecha, simbolo)
);

create table if not exists estacionalidad (
  id       bigint generated always as identity primary key,
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  cuando   text not null,       -- mes, rango de fechas o ciclo
  patron   text not null,
  fuente   text,                -- libro y página
  notas    text
);

-- ───────────── Revisión semanal y ajustes ─────────────
create table if not exists revisiones (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  semana       date not null,   -- lunes de esa semana
  horas_saar   numeric,
  funciono     text,
  no_funciono  text,
  ajuste       text,
  animo        smallint check (animo between 1 and 10),
  unique (user_id, semana)
);

create table if not exists ajustes (
  user_id          uuid primary key default auth.uid() references auth.users on delete cascade,
  capital_inicial  numeric
);

-- ───────────── Seguridad: cada quien solo ve lo suyo ─────────────
do $$
declare t text;
begin
  foreach t in array array[
    'rutina_bloques','reglas','habitos','registros_habitos','dias','libros','ideas',
    'repasos','operaciones','simbolos','precios_semanales','estacionalidad','revisiones','ajustes'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists dueno on %I', t);
    execute format(
      'create policy dueno on %I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('revoke all on %I from anon', t);
  end loop;
end $$;

grant usage, select on all sequences in schema public to authenticated;
