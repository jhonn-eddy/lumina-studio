-- Allow visitors to submit a session request without email verification.
-- Anonymous clients receive no table read access; staff policies still govern reads.

alter table public.session_requests
  alter column client_id drop not null;

alter table public.session_requests
  add column client_name_snapshot text,
  add column client_email_snapshot text;

update public.session_requests as request
set client_name_snapshot = client.full_name,
    client_email_snapshot = client.email
from public.clients as client
where request.client_id = client.id;

alter table public.session_requests
  alter column client_name_snapshot set not null,
  alter column client_email_snapshot set not null;

create or replace function public.create_public_session_request(
  p_package_slug text,
  p_name text,
  p_email text,
  p_requested_date date,
  p_session_type text,
  p_phone text,
  p_message text,
  p_consent boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_package record;
  created_request_id uuid;
  clean_name text := trim(coalesce(p_name, ''));
  clean_email text := lower(trim(coalesce(p_email, '')));
  clean_message text := trim(coalesce(p_message, ''));
  clean_phone text := nullif(trim(coalesce(p_phone, '')), '');
  clean_session_type text := nullif(trim(coalesce(p_session_type, '')), '');
begin
  if char_length(clean_name) not between 1 and 100
     or char_length(clean_email) not between 3 and 254
     or position('@' in clean_email) < 2
     or p_requested_date is null
     or p_requested_date < (now() at time zone 'America/La_Paz')::date
     or (clean_session_type is not null and clean_session_type not in ('Boda', 'Retrato', 'Evento', 'Proyecto editorial', 'Otro'))
     or (clean_phone is not null and char_length(clean_phone) > 30)
     or char_length(clean_message) not between 1 and 1200
     or p_consent is distinct from true then
    raise exception 'Los datos de la solicitud no cumplen las reglas requeridas.'
      using errcode = '23514';
  end if;

  select package.id, package.name, package.price_amount, package.currency_code
  into selected_package
  from public.packages as package
  where package.slug = p_package_slug
    and package.is_active;

  if not found then
    raise exception 'El paquete no existe o no está publicado.' using errcode = '23503';
  end if;

  insert into public.session_requests (
    client_id,
    package_id,
    package_name_snapshot,
    package_price_snapshot,
    package_currency_snapshot,
    client_name_snapshot,
    client_email_snapshot,
    requested_date,
    session_type,
    phone,
    message,
    consent
  ) values (
    null,
    selected_package.id,
    selected_package.name,
    selected_package.price_amount,
    selected_package.currency_code,
    clean_name,
    clean_email,
    p_requested_date,
    clean_session_type,
    clean_phone,
    clean_message,
    p_consent
  )
  returning id into created_request_id;

  return created_request_id;
end;
$$;

revoke all on function public.create_public_session_request(text, text, text, date, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.create_public_session_request(text, text, text, date, text, text, text, boolean)
  to anon, authenticated;
