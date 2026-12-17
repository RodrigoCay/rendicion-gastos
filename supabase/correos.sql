-- =====================================================================
--  Avisos por correo (Brevo) — ejecutar DESPUÉS de schema.sql.
--  Supabase > SQL Editor > New query > pegar todo > Run.
--  Luego completa los datos del bloque "CONFIGURACIÓN" del final.
-- =====================================================================

create extension if not exists pg_net with schema extensions;

-- Configuración privada (nadie la puede leer desde la web: RLS sin políticas)
create table if not exists public.config_correo (
  clave text primary key,
  valor text
);
alter table public.config_correo enable row level security;
revoke all on public.config_correo from anon, authenticated;

create or replace function public.cfg(p_clave text)
returns text language sql stable security definer set search_path = public
as $$ select valor from public.config_correo where clave = p_clave $$;
revoke all on function public.cfg(text) from public, anon, authenticated;

-- Envía un correo con la API de Brevo. Nunca hace fallar la operación principal.
create or replace function public.enviar_correo(p_para text, p_asunto text, p_html text)
returns void language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_key text := cfg('brevo_api_key');
  v_dest jsonb;
begin
  if coalesce(v_key,'') = '' or v_key like 'PEGA-AQUI%' or coalesce(trim(p_para),'') = '' then
    return;
  end if;
  -- admite varios destinatarios separados por coma
  select jsonb_agg(jsonb_build_object('email', trim(x)))
    into v_dest
    from unnest(string_to_array(p_para, ',')) as x
   where trim(x) <> '';
  perform net.http_post(
    url     := 'https://api.brevo.com/v3/smtp/email',
    headers := jsonb_build_object('api-key', v_key, 'content-type', 'application/json', 'accept', 'application/json'),
    body    := jsonb_build_object(
                 'sender', jsonb_build_object('email', cfg('remitente_email'), 'name', coalesce(cfg('remitente_nombre'), 'Rendición de gastos')),
                 'to', v_dest,
                 'subject', p_asunto,
                 'htmlContent', p_html)
  );
exception when others then
  raise warning 'No se pudo enviar el correo: %', sqlerrm;
end;
$$;
revoke all on function public.enviar_correo(text, text, text) from public, anon, authenticated;

create or replace function public.html_esc(t text)
returns text language sql immutable
as $$ select replace(replace(replace(coalesce(t,''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;') $$;

create or replace function public.pesos(n numeric)
returns text language sql immutable
as $$ select '$' || replace(to_char(coalesce(n,0), 'FM999G999G999G990'), ',', '.') $$;

-- ---------- 1) Aviso a administración cuando llega una rendición ----------
create or replace function public.notificar_nueva(p_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare r record; v_n int;
begin
  select * into r from rendiciones where id = p_id;
  select count(*) into v_n from gastos where rendicion_id = p_id;
  perform enviar_correo(
    cfg('aviso_nuevas'),
    format('Nueva rendición folio %s — %s — %s', r.folio, r.solicitante, pesos(r.total)),
    format($h$
      <div style="font-family:Arial,sans-serif;font-size:15px;color:#0F172A">
      <h2 style="color:#1E3A8A">Se ingresó una nueva rendición</h2>
      <table cellpadding="4">
        <tr><td><b>Folio</b></td><td>%s</td></tr>
        <tr><td><b>Solicitante</b></td><td>%s (%s)</td></tr>
        <tr><td><b>Empresa / Área</b></td><td>%s / %s</td></tr>
        <tr><td><b>Zona</b></td><td>%s</td></tr>
        <tr><td><b>Tipo</b></td><td>%s</td></tr>
        <tr><td><b>N° de gastos</b></td><td>%s</td></tr>
        <tr><td><b>Total</b></td><td><b>%s</b></td></tr>
      </table>
      <p><a href="%s" style="background:#1E3A8A;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Revisar en el panel</a></p>
      </div>$h$,
      r.folio, html_esc(r.solicitante), html_esc(r.rut), html_esc(r.empresa), html_esc(r.area),
      html_esc(r.zona), html_esc(r.tipo), v_n, pesos(r.total), coalesce(cfg('url_panel'), '#'))
  );
end;
$$;
revoke all on function public.notificar_nueva(uuid) from public, anon, authenticated;

-- Trigger "deferred": corre al confirmar la transacción, cuando ya están
-- guardados todos los gastos y el total.
create or replace function public.trg_nueva_rendicion()
returns trigger language plpgsql security definer set search_path = public
as $$ begin perform notificar_nueva(new.id); return null; end $$;

drop trigger if exists aviso_nueva_rendicion on public.rendiciones;
create constraint trigger aviso_nueva_rendicion
  after insert on public.rendiciones
  deferrable initially deferred
  for each row execute function public.trg_nueva_rendicion();

-- ---------- 2) Aviso al solicitante cuando cambia el estado ----------------
create or replace function public.trg_cambio_estado()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_msg text;
begin
  if new.estado is not distinct from old.estado or coalesce(new.email,'') = '' then
    return new;
  end if;
  v_msg := case new.estado
    when 'Aprobada'  then 'Tu rendición fue <b>aprobada</b>. Pronto se realizará el reembolso.'
    when 'Pagada'    then 'El reembolso de tu rendición fue <b>pagado</b> en tu cuenta registrada.'
    when 'Observada' then 'Tu rendición tiene <b>observaciones</b>. Revisa el comentario y contacta a administración.'
    when 'Rechazada' then 'Tu rendición fue <b>rechazada</b>. Revisa el comentario.'
    else 'El estado de tu rendición cambió a <b>' || new.estado || '</b>.'
  end;
  perform enviar_correo(
    new.email,
    format('Rendición folio %s: %s', new.folio, new.estado),
    format($h$
      <div style="font-family:Arial,sans-serif;font-size:15px;color:#0F172A">
      <p>Hola %s,</p>
      <p>%s</p>
      <table cellpadding="4">
        <tr><td><b>Folio</b></td><td>%s</td></tr>
        <tr><td><b>Enviada</b></td><td>%s</td></tr>
        <tr><td><b>Total</b></td><td>%s</td></tr>
        <tr><td><b>Estado</b></td><td><b>%s</b></td></tr>
        %s
      </table>
      <p style="color:#64748B;font-size:13px">Este es un aviso automático, no respondas este correo.</p>
      </div>$h$,
      html_esc(new.solicitante), v_msg, new.folio, to_char(new.created_at at time zone 'America/Santiago', 'DD-MM-YYYY'),
      pesos(new.total), new.estado,
      case when coalesce(new.comentario_revision,'') <> ''
           then '<tr><td><b>Comentario</b></td><td>' || html_esc(new.comentario_revision) || '</td></tr>' else '' end)
  );
  return new;
end;
$$;

drop trigger if exists aviso_cambio_estado on public.rendiciones;
create trigger aviso_cambio_estado
  after update of estado on public.rendiciones
  for each row execute function public.trg_cambio_estado();

-- ---------- El correo del solicitante pasa a ser obligatorio ---------------
create or replace function public.validar_email()
returns trigger language plpgsql as $$
begin
  if coalesce(trim(new.email),'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Falta un correo válido del solicitante';
  end if;
  new.email := lower(trim(new.email));
  return new;
end $$;

drop trigger if exists exigir_email on public.rendiciones;
create trigger exigir_email before insert on public.rendiciones
  for each row execute function public.validar_email();

-- =====================================================================
--  CONFIGURACIÓN — reemplaza los valores y ejecuta este bloque
-- =====================================================================
insert into public.config_correo (clave, valor) values
  ('brevo_api_key',    'PEGA-AQUI-LA-API-KEY-DE-BREVO'),
  ('remitente_email',  'correo-verificado-en-brevo@ejemplo.cl'),
  ('remitente_nombre', 'Rendición de gastos'),
  ('aviso_nuevas',     'correo-de-administracion@ejemplo.cl'),   -- varios: separados por coma
  ('url_panel',        'https://rodrigocay.github.io/rendicion-gastos/admin.html')
on conflict (clave) do update set valor = excluded.valor;
