# Supabase Cloud: configuracion del proyecto

## Entorno y dependencias

- Sistema: Windows x64; Node.js 24.19.0; npm 11.17.0. En PowerShell, usar `npm.cmd`/`npx.cmd` porque la politica bloquea `npm.ps1`.
- Aplicacion: React 19, JavaScript, Vite 8; npm.
- CLI: `supabase@3.0.0` en `devDependencies`; SDK `@supabase/supabase-js@2.119.0` en `dependencies`.
- No se instalo ni ejecuto Docker.

## Proyecto y estado

- Proyecto Cloud reutilizado: `jhonn-eddy's Project`, ref `vstyvcdlwclfmijuspsq`. No se creo un recurso duplicado.
- Repositorio Git: `https://github.com/jhonn-eddy/lumina-studio`.
- Vínculo local verificado: `supabase/.temp/project-ref` coincide con el ref indicado; el directorio `.temp` esta ignorado por Git.
- Autenticacion: la CLI pudo usar la sesion local el 2026-12-09. Proyecto enlazado y remoto verificado: `jhonn-eddy's Project` (`vstyvcdlwclfmijuspsq`).
- Migracion `20261118195411_lumina_booking_and_catalog.sql`: aplicada en Cloud. `migration list --remote` confirma la misma version local/remota. Consultas SQL read-only confirmaron `public.packages`, `public.clients` y `public.session_requests`, todas con RLS activo, junto con sus politicas esperadas.
- Antes de la migracion existia `public."JHONNgg"` con solo `id bigint` y `created_at timestamptz`; se preservo sin cambios. No es una tabla usada por esta app.
- La consulta a `projects api-keys` devolvio HTTP 502 una vez y luego se recupero. `.env.local` se creo con la URL y la clave `sb_publishable_...` del proyecto; `git check-ignore .env.local` confirma que esta excluido de Git. La clave no se mostro en la salida.
- Verificacion SDK/BD: lectura publica del catalogo devolvio 3 paquetes; lectura anonima de `session_requests` fue denegada con `42501`; el conteo remoto actual es `0` pedidos. La configuracion publica de Auth permite signup por email y requiere verificacion (`mailer_autoconfirm=false`). `npm.cmd run build` finalizo correctamente con Vite 8.3.3 y las variables locales.
- Pendiente: configurar en GitHub Actions Repository Variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` para que el sitio publicado reciba estas variables.

## Integracion ER/CRUD preparada

El PDF fuente y la correspondencia estan documentados en `docs/supabase-integration/ANALISIS.md`; el avance y los pendientes estan en `docs/supabase-integration/CHECKLIST.md`.

- Migracion local: `supabase/migrations/20261118195411_lumina_booking_and_catalog.sql`. Es aditiva, incluye paquetes en BOB, clientes vinculados con Auth, solicitudes, snapshots de paquetes, RLS y RPC para editar solicitudes propias o cambiar estados por personal.
- La aplicacion usa enlace OTP por correo con PKCE. Solo un correo verificado puede crear y consultar sus solicitudes. El personal requiere claims administrados en `app_metadata`: `requests:read` para consultar; `requests:read` y `requests:manage` para confirmar/cancelar.
- El titular puede editar fecha, tipo, telefono y mensaje solo mientras la solicitud esta pendiente. No se habilita borrado de solicitudes para conservar el historial.
- El formulario registra consentimiento como `request-form-v1`; no se encontro un aviso de privacidad publicado en el repo. Revisarlo/publicarlo antes de usar datos personales reales.
- La configuracion SMTP remota no se pudo inspeccionar. Verificar el proveedor de correo antes de habilitar OTP para clientes; no se activo un servicio SMTP externo ni de pago.

## Variables necesarias

- `VITE_SUPABASE_URL`: URL del proyecto Cloud.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: clave `sb_publishable_...` del mismo proyecto.

La plantilla esta en `.env.example`; `.env.local` ya esta configurado para este checkout. `.env.local`, `.env` y demas archivos reales estan ignorados por Git. No usar `sb_secret_...`, `service_role`, contrasenas de base de datos ni PAT en variables `VITE_*`.

El workflow de GitHub Pages lee las variables publicas del repositorio `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` mediante GitHub Actions Repository Variables. Esos valores aun deben configurarse en los ajustes del repo para futuros despliegues.

`supabase/config.toml` ya incluye URL de retorno para GitHub Pages y Vite local. Es una modificacion local pendiente de comparar con Cloud; ejecutar `npx supabase config diff` y revisar todas las diferencias antes de `npx supabase config push`.

## Siguientes pasos seguros

La migracion remota y el cliente local ya estan configurados. Para repetir consultas de administracion, usa la CLI en una terminal donde ya iniciaste sesion (no vuelvas a enlazar el proyecto):

```powershell
npx.cmd supabase migration list --remote
npx.cmd supabase db push --dry-run --remote
```

Después, sin compartir el token:

```powershell
npx supabase projects list
npx supabase projects api-keys --remote=vstyvcdlwclfmijuspsq
npx supabase migration list --remote
npx supabase db pull --remote
npx supabase config diff
npx supabase db push --dry-run --remote
```

La migracion inicial ya esta aplicada. Para migraciones futuras, revisar primero el esquema/historial remoto y el plan de cambios; aplicar solo si el dry-run muestra los cambios esperados:

```powershell
npx supabase db push --remote
npx supabase migration list --remote
```

La clave publicable ya esta en `.env.local` local, excluido de Git. Para desplegar, añade `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` como GitHub Actions Repository Variables. Antes de aceptar pedidos reales, verifica la entrega de OTP por correo; despues prueba CRUD y aislamiento entre dos cuentas, y asigna los claims de personal solo por un canal confiable. No usar `supabase start`, `supabase status` local, `db reset` ni `db push --remote` sin revisar primero el dry-run.

## Archivos principales

- `supabase/migrations/20261118195411_lumina_booking_and_catalog.sql`
- `supabase/config.toml`
- `src/lib/supabase.js`, `src/lib/supabaseData.js`
- `src/pages/AccessPage.jsx`, `src/pages/BookingPage.jsx`, `src/pages/HomePage.jsx`
- `.env.example`, `.github/workflows/deploy-pages.yml`
- `docs/supabase-integration/ANALISIS.md`, `docs/supabase-integration/CHECKLIST.md`

