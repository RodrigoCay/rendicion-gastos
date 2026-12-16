-- =====================================================================
--  Rendición de gastos — esquema de base de datos para Supabase
--  Cómo usarlo: Supabase > SQL Editor > New query > pegar todo > Run.
--  Se puede ejecutar una sola vez en un proyecto nuevo.
-- =====================================================================

-- ---------- Tablas ----------------------------------------------------

create table if not exists public.administradores (
  email text primary key            -- correos que pueden entrar al panel de revisión
);

create table if not exists public.rendiciones (
  id                  uuid primary key,
  folio               bigint generated always as identity unique,
  created_at          timestamptz not null default now(),
  -- Solicitante
  solicitante         text not null,
  rut                 text not null,
  email               text,
  empresa             text not null,
  area                text not null,
  zona                text not null,
  -- Rendición
  tipo                text not null,          -- Rendición de gastos / Fondos por rendir / Caja chica
  fondo_asignado      numeric(14,0),          -- solo para fondos por rendir / caja chica
  total               numeric(14,0) not null default 0,
  observaciones       text,
  -- Datos para el reembolso
  banco               text not null,
  tipo_cuenta         text not null,
  numero_cuenta       text not null,
  -- Revisión
  estado              text not null default 'Pendiente'
                      check (estado in ('Pendiente','Observada','Aprobada','Rechazada','Pagada')),
  comentario_revision text,
  revisado_por        text,
  revisado_at         timestamptz
);

create table if not exists public.gastos (
  id                bigint generated always as identity primary key,
  rendicion_id      uuid not null references public.rendiciones(id) on delete cascade,
  linea             int  not null,
  fecha             date not null,
  tipo_documento    text,
  numero_documento  text,
  rut_proveedor     text,
  razon_social      text,
  concepto          text not null,
  descripcion       text,
  monto             numeric(14,0) not null check (monto > 0),
  sin_respaldo      boolean not null default false,
  respaldos         text[] not null default '{}'   -- rutas de los archivos en Storage
);

create index if not exists gastos_rendicion_idx on public.gastos (rendicion_id);
create index if not exists gastos_doc_idx on public.gastos (rut_proveedor, numero_documento);
create index if not exists rendiciones_fecha_idx on public.rendiciones (created_at desc);

-- ---------- ¿Quién es administrador? ----------------------------------

create or replace function public.es_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.administradores
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------- Envío del formulario (lo usa la página pública) ------------
-- La página pública NO puede leer ni modificar las tablas: solo puede
-- llamar a esta función, que valida los datos y guarda todo de una vez.

create or replace function public.crear_rendicion(p jsonb)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_id     uuid := (p ->> 'id')::uuid;
  v_folio  bigint;
  v_total  numeric := 0;
  g        jsonb;
  i        int := 0;
  r        text;
begin
  if coalesce(trim(p ->> 'solicitante'),'') = '' or coalesce(trim(p ->> 'rut'),'') = ''
     or coalesce(trim(p ->> 'empresa'),'') = '' or coalesce(trim(p ->> 'area'),'') = ''
     or coalesce(trim(p ->> 'zona'),'') = '' or coalesce(trim(p ->> 'tipo'),'') = ''
     or coalesce(trim(p ->> 'banco'),'') = '' or coalesce(trim(p ->> 'tipo_cuenta'),'') = ''
     or coalesce(trim(p ->> 'numero_cuenta'),'') = '' then
    raise exception 'Faltan datos obligatorios del solicitante o de la cuenta bancaria';
  end if;

  if jsonb_typeof(p -> 'gastos') <> 'array' or jsonb_array_length(p -> 'gastos') = 0 then
    raise exception 'La rendición debe tener al menos un gasto';
  end if;
  if jsonb_array_length(p -> 'gastos') > 80 then
    raise exception 'Máximo 80 gastos por rendición';
  end if;

  if exists (select 1 from rendiciones where id = v_id) then
    raise exception 'Esta rendición ya fue enviada';
  end if;

  insert into rendiciones (id, solicitante, rut, email, empresa, area, zona, tipo,
                           fondo_asignado, observaciones, banco, tipo_cuenta, numero_cuenta)
  values (v_id, trim(p->>'solicitante'), upper(trim(p->>'rut')), nullif(trim(p->>'email'),''),
          p->>'empresa', p->>'area', p->>'zona', p->>'tipo',
          nullif(p->>'fondo_asignado','')::numeric, nullif(trim(p->>'observaciones'),''),
          p->>'banco', p->>'tipo_cuenta', trim(p->>'numero_cuenta'))
  returning folio into v_folio;

  for g in select * from jsonb_array_elements(p -> 'gastos') loop
    i := i + 1;
    if (g->>'monto')::numeric is null or (g->>'monto')::numeric <= 0 then
      raise exception 'El gasto % no tiene un monto válido', i;
    end if;
    if (g->>'fecha')::date > current_date + 1 then
      raise exception 'El gasto % tiene fecha futura', i;
    end if;
    -- los respaldos deben estar en la carpeta de esta rendición
    for r in select jsonb_array_elements_text(coalesce(g->'respaldos','[]'::jsonb)) loop
      if r not like v_id::text || '/%' then
        raise exception 'Respaldo inválido en el gasto %', i;
      end if;
    end loop;

    insert into gastos (rendicion_id, linea, fecha, tipo_documento, numero_documento,
                        rut_proveedor, razon_social, concepto, descripcion, monto,
                        sin_respaldo, respaldos)
    values (v_id, i, (g->>'fecha')::date, nullif(g->>'tipo_documento',''),
            nullif(trim(g->>'numero_documento'),''), nullif(upper(trim(g->>'rut_proveedor')),''),
            nullif(trim(g->>'razon_social'),''), g->>'concepto', nullif(trim(g->>'descripcion'),''),
            round((g->>'monto')::numeric), coalesce((g->>'sin_respaldo')::boolean,false),
            coalesce(array(select jsonb_array_elements_text(g->'respaldos')), '{}'));
    v_total := v_total + round((g->>'monto')::numeric);
  end loop;

  update rendiciones set total = v_total where id = v_id;
  return v_folio;
end;
$$;

-- ---------- Seguridad (Row Level Security) -----------------------------

alter table public.administradores enable row level security;
alter table public.rendiciones     enable row level security;
alter table public.gastos          enable row level security;

drop policy if exists "admin lee admins" on public.administradores;
create policy "admin lee admins" on public.administradores
  for select to authenticated using (public.es_admin());

drop policy if exists "admin lee rendiciones" on public.rendiciones;
create policy "admin lee rendiciones" on public.rendiciones
  for select to authenticated using (public.es_admin());

drop policy if exists "admin actualiza rendiciones" on public.rendiciones;
create policy "admin actualiza rendiciones" on public.rendiciones
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "admin lee gastos" on public.gastos;
create policy "admin lee gastos" on public.gastos
  for select to authenticated using (public.es_admin());

-- Permisos de tabla (los proyectos nuevos de Supabase no los dan por defecto).
-- Las políticas de arriba siguen limitando todo a los administradores.
grant usage on schema public to anon, authenticated;
grant select, update on public.rendiciones to authenticated;
grant select on public.gastos, public.administradores to authenticated;

revoke all on function public.crear_rendicion(jsonb) from public;
grant execute on function public.crear_rendicion(jsonb) to anon, authenticated;
grant execute on function public.es_admin() to anon, authenticated;

-- ---------- Archivos de respaldo (Storage) -----------------------------
-- Bucket privado: cualquiera puede SUBIR fotos/PDF (máx. 10 MB),
-- pero solo los administradores pueden VERLAS.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('respaldos', 'respaldos', false, 10485760,
        array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do nothing;

drop policy if exists "subir respaldos" on storage.objects;
create policy "subir respaldos" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'respaldos');

drop policy if exists "admin ve respaldos" on storage.objects;
create policy "admin ve respaldos" on storage.objects
  for select to authenticated using (bucket_id = 'respaldos' and public.es_admin());

-- ---------- Primer administrador ---------------------------------------
-- Cambia el correo y ejecuta esta línea (puedes agregar varios):
-- insert into public.administradores (email) values ('tu.correo@empresa.cl');
