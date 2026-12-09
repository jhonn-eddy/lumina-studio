-- Lumina Studio catalog, verified customer profiles, and session requests.
-- Additive migration: preserves existing data and never deletes rows.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.has_lumina_permission(p_permission text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    ((auth.jwt() -> 'app_metadata' -> 'lumina_permissions') ? p_permission),
    false
  );
$$;

create or replace function private.email_is_verified()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users as auth_user
    where auth_user.id = auth.uid()
      and auth_user.email_confirmed_at is not null
      and coalesce(auth_user.is_anonymous, false) = false
  );
$$;

revoke all on function private.has_lumina_permission(text) from public, anon, authenticated;
revoke all on function private.email_is_verified() from public, anon, authenticated;
grant execute on function private.has_lumina_permission(text) to authenticated;
grant execute on function private.email_is_verified() to authenticated;

create table public.packages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  eyebrow text not null,
  name text not null check (char_length(name) between 1 and 100),
  description text not null,
  price_amount numeric(10, 2) not null check (price_amount >= 0),
  currency_code text not null default 'BOB' check (currency_code = 'BOB'),
  features text[] not null default '{}',
  featured boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  email text not null unique check (char_length(email) <= 254),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.session_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete restrict,
  package_id uuid not null references public.packages(id) on delete restrict,
  package_name_snapshot text not null,
  package_price_snapshot numeric(10, 2) not null check (package_price_snapshot >= 0),
  package_currency_snapshot text not null check (package_currency_snapshot = 'BOB'),
  requested_date date not null,
  session_type text check (session_type is null or session_type in ('Boda', 'Retrato', 'Evento', 'Proyecto editorial', 'Otro')),
  phone text check (phone is null or char_length(phone) <= 30),
  message text not null check (char_length(trim(message)) between 1 and 1200),
  consent boolean not null default false check (consent),
  consent_version text not null default 'request-form-v1',
  consented_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status_updated_at timestamptz,
  status_updated_by uuid
);

create index session_requests_client_created_idx
  on public.session_requests (client_id, created_at desc);
create index session_requests_status_date_idx
  on public.session_requests (status, requested_date);
create index session_requests_package_idx
  on public.session_requests (package_id);

create or replace function private.sync_client_from_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null then
    return new;
  end if;

  insert into public.clients (id, full_name, email)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 100),
    lower(new.email)
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();

  return new;
end;
$$;

revoke all on function private.sync_client_from_auth_user() from public, anon, authenticated;

create trigger sync_lumina_client_after_auth_insert
  after insert on auth.users
  for each row execute function private.sync_client_from_auth_user();

create trigger sync_lumina_client_after_auth_email_update
  after update of email on auth.users
  for each row execute function private.sync_client_from_auth_user();

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.touch_updated_at() from public, anon, authenticated;

create or replace function private.prepare_session_request_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_package record;
begin
  select package.name, package.price_amount, package.currency_code
  into selected_package
  from public.packages as package
  where package.id = new.package_id
    and package.is_active;

  if not found then
    raise exception 'El paquete no existe o no esta publicado.' using errcode = '23503';
  end if;

  new.package_name_snapshot := selected_package.name;
  new.package_price_snapshot := selected_package.price_amount;
  new.package_currency_snapshot := selected_package.currency_code;
  new.status := 'pending';
  new.consent_version := 'request-form-v1';
  new.consented_at := now();
  new.created_at := now();
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.prepare_session_request_insert() from public, anon, authenticated;

create trigger session_requests_prepare_insert
  before insert on public.session_requests
  for each row execute function private.prepare_session_request_insert();

create trigger packages_touch_updated_at
  before update on public.packages
  for each row execute function private.touch_updated_at();

create trigger clients_touch_updated_at
  before update on public.clients
  for each row execute function private.touch_updated_at();

create or replace function private.guard_session_request_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.client_id is distinct from old.client_id
     or new.package_id is distinct from old.package_id
     or new.consent is distinct from old.consent
     or new.consent_version is distinct from old.consent_version
     or new.consented_at is distinct from old.consented_at
     or new.created_at is distinct from old.created_at then
    raise exception 'Los campos de propiedad, paquete y consentimiento son inmutables.'
      using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if not private.has_lumina_permission('requests:manage')
       or old.status <> 'pending'
       or new.status not in ('confirmed', 'cancelled')
       or new.requested_date is distinct from old.requested_date
       or new.session_type is distinct from old.session_type
       or new.phone is distinct from old.phone
       or new.message is distinct from old.message then
      raise exception 'Transicion de estado no permitida.' using errcode = '42501';
    end if;
    new.status_updated_at := now();
    new.status_updated_by := auth.uid();
  else
    if new.requested_date is distinct from old.requested_date
       or new.session_type is distinct from old.session_type
       or new.phone is distinct from old.phone
       or new.message is distinct from old.message then
      if auth.uid() is distinct from old.client_id
         or not private.email_is_verified()
         or old.status <> 'pending' then
        raise exception 'Solo el titular verificado puede corregir una solicitud pendiente.'
          using errcode = '42501';
      end if;
      if new.requested_date < (now() at time zone 'America/La_Paz')::date
         or (new.session_type is not null and new.session_type not in ('Boda', 'Retrato', 'Evento', 'Proyecto editorial', 'Otro'))
         or (new.phone is not null and char_length(new.phone) > 30)
         or char_length(trim(new.message)) not between 1 and 1200 then
        raise exception 'Los datos corregidos no cumplen las reglas de la solicitud.'
          using errcode = '23514';
      end if;
    end if;
    if new.status_updated_at is distinct from old.status_updated_at
       or new.status_updated_by is distinct from old.status_updated_by then
      raise exception 'La auditoria del estado es inmutable para clientes.' using errcode = '42501';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.guard_session_request_update() from public, anon, authenticated;

create trigger session_requests_guard_update
  before update on public.session_requests
  for each row execute function private.guard_session_request_update();

alter table public.packages enable row level security;
alter table public.clients enable row level security;
alter table public.session_requests enable row level security;

revoke all on table public.packages from anon, authenticated;
revoke all on table public.clients from anon, authenticated;
revoke all on table public.session_requests from anon, authenticated;

grant select on table public.packages to anon, authenticated;
grant insert, update, delete on table public.packages to authenticated;
grant select, update (full_name) on table public.clients to authenticated;
grant select, insert on table public.session_requests to authenticated;

create policy packages_read_active
  on public.packages for select to anon, authenticated
  using (is_active);

create policy packages_read_inactive_manage
  on public.packages for select to authenticated
  using (private.has_lumina_permission('catalog:manage'));

create policy packages_read_historical_request
  on public.packages for select to authenticated
  using (
    exists (
      select 1 from public.session_requests as request
      where request.package_id = packages.id
    )
  );

create policy packages_create_manage
  on public.packages for insert to authenticated
  with check (private.has_lumina_permission('catalog:manage'));

create policy packages_update_manage
  on public.packages for update to authenticated
  using (private.has_lumina_permission('catalog:manage'))
  with check (private.has_lumina_permission('catalog:manage'));

create policy packages_delete_manage
  on public.packages for delete to authenticated
  using (private.has_lumina_permission('catalog:manage'));

create policy clients_read_own
  on public.clients for select to authenticated
  using (id = (select auth.uid()) and private.email_is_verified());

create policy clients_update_own_name
  on public.clients for update to authenticated
  using (id = (select auth.uid()) and private.email_is_verified())
  with check (id = (select auth.uid()) and private.email_is_verified() and char_length(full_name) between 1 and 100);

create policy session_requests_read_owner_or_staff
  on public.session_requests for select to authenticated
  using (
    (client_id = (select auth.uid()) and private.email_is_verified())
    or private.has_lumina_permission('requests:read')
  );

create policy session_requests_create_verified_owner
  on public.session_requests for insert to authenticated
  with check (
    client_id = (select auth.uid())
    and private.email_is_verified()
    and status = 'pending'
    and consent is true
    and requested_date >= (now() at time zone 'America/La_Paz')::date
    and exists (
      select 1 from public.clients as client
      where client.id = (select auth.uid())
        and char_length(client.full_name) between 1 and 100
    )
    and exists (
      select 1 from public.packages as package
      where package.id = session_requests.package_id
        and package.is_active
    )
  );

create policy clients_read_staff_with_request
  on public.clients for select to authenticated
  using (
    private.has_lumina_permission('requests:read')
    and exists (
      select 1 from public.session_requests as request
      where request.client_id = clients.id
    )
  );

create or replace function public.update_my_session_request(
  p_request_id uuid,
  p_requested_date date,
  p_session_type text,
  p_phone text,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.email_is_verified() then
    raise exception 'Se requiere una sesion de correo verificada.' using errcode = '42501';
  end if;
  if p_requested_date < (now() at time zone 'America/La_Paz')::date
     or (p_session_type is not null and p_session_type not in ('Boda', 'Retrato', 'Evento', 'Proyecto editorial', 'Otro'))
     or (p_phone is not null and char_length(p_phone) > 30)
     or p_message is null
     or char_length(trim(p_message)) not between 1 and 1200 then
    raise exception 'Los datos corregidos no cumplen las reglas de la solicitud.' using errcode = '23514';
  end if;

  update public.session_requests as request
  set requested_date = p_requested_date,
      session_type = nullif(trim(p_session_type), ''),
      phone = nullif(trim(p_phone), ''),
      message = trim(p_message)
  where request.id = p_request_id
    and request.client_id = auth.uid()
    and request.status = 'pending';

  if not found then
    raise exception 'Solicitud inexistente o no editable.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.set_session_request_status(
  p_request_id uuid,
  p_new_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
     or not private.email_is_verified()
     or not private.has_lumina_permission('requests:manage') then
    raise exception 'Se requiere el permiso requests:manage.' using errcode = '42501';
  end if;
  if p_new_status not in ('confirmed', 'cancelled') then
    raise exception 'Estado final no valido.' using errcode = '23514';
  end if;

  update public.session_requests as request
  set status = p_new_status
  where request.id = p_request_id
    and request.status = 'pending';

  if not found then
    raise exception 'Solicitud inexistente o ya procesada.' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.update_my_session_request(uuid, date, text, text, text) from public, anon, authenticated;
revoke all on function public.set_session_request_status(uuid, text) from public, anon, authenticated;
grant execute on function public.update_my_session_request(uuid, date, text, text, text) to authenticated;
grant execute on function public.set_session_request_status(uuid, text) to authenticated;

insert into public.packages (slug, eyebrow, name, description, price_amount, currency_code, features, featured, sort_order)
values
  ('esencial', '01 · RETRATO', 'Esencial', 'Una sesión íntima y cuidada para retratos y momentos personales.', 150, 'BOB', array['1 hora de sesión', '15 fotografías editadas', 'Galería privada de entrega'], false, 1),
  ('premium', '02 · EXPERIENCIA', 'Premium', 'Más tiempo y variedad para contar una historia completa.', 300, 'BOB', array['2 horas de sesión', '30 fotografías editadas', 'Hasta 2 cambios de vestuario'], true, 2),
  ('eventos', '03 · COBERTURA', 'Eventos', 'Cobertura documental para celebraciones y encuentros especiales.', 600, 'BOB', array['Hasta 4 horas de cobertura', 'Selección completa editada', 'Entrega prioritaria en 48 horas'], false, 3)
on conflict (slug) do nothing;
