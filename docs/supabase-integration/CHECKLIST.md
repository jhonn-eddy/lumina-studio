# Checklist de integracion Supabase

## Estado general

- [x] Revisar el proyecto y validar el PDF. Evidencia: `package.json`, `src/pages/BookingPage.jsx`, `src/data/siteContent.js`, `docs/solicitudes-api.md`; PDF de 9 paginas validado y diagrama de la pagina 7 inspeccionado en `imagenes/pagina-007-diagrama.png`.
- [x] Documentar el modelo y su correspondencia con la aplicacion. Evidencia: `ANALISIS.md`; distingue el modelo del PDF de las decisiones de implementacion.
- [x] Crear o identificar el proyecto remoto y enlazarlo mediante CLI. Evidencia local: `supabase/.temp/linked-project.json` y `supabase/.temp/project-ref` identifican `jhonn-eddy's Project` (`vstyvcdlwclfmijuspsq`); el remoto de Git es `jhonn-eddy/lumina-studio`.
- [x] Crear, aplicar y verificar migraciones y permisos. Evidencia remota 2026-12-09: `npx supabase db push --remote --yes` aplico `20261118195411`; `migration list --remote` muestra la misma version local/remota. Consulta read-only de `pg_class` confirma `public.packages`, `public.clients` y `public.session_requests` con RLS activo; `pg_policies` confirma las politicas previstas. Se encontro `public."JHONNgg"` preexistente con `id` y `created_at`; se preservo intacta.
- [ ] Configurar el SDK y las variables de entorno. Evidencia local: `.env.local` tiene URL y clave publicable correctas y `git check-ignore .env.local` confirma que no se sube a Git. Falta configurar GitHub Actions Variables para despliegues.
- [ ] Integrar y comprobar cada operacion CRUD requerida. Cliente y pantallas conectados; lectura anonima de los 3 paquetes activos verificada con el SDK y la lectura anonima de pedidos denegada (`42501`). Falta probar Auth y CRUD con cuentas.
- [ ] Verificar persistencia, permisos y funcionamiento del proyecto. Consulta remota de conteo 2026-12-09: `total_pedidos=0` (no se encontraron pedidos guardados). El cliente publico y la denegacion anonima se probaron; faltan pruebas de crear/leer/editar pedidos con cuenta autenticada y de roles de personal.
- [x] Documentar la ejecucion local y los pendientes. Evidencia: `CHECKLIST.md`, `ANALISIS.md`, `SUPABASE_SETUP.md`; `npm.cmd run build` ejecutado en esta revision con Vite 8.3.3 y exit code 0. El cierre remoto y las pruebas CRUD siguen pendientes.

## CRUD por entidad y operacion

Marca cada casilla solo despues de implementar y verificarla contra Supabase Cloud.

### Cliente (identidad Supabase Auth + perfil)

- [ ] Crear: verificar identidad por OTP de correo y crear/actualizar el perfil propio.
- [ ] Leer: consultar solo el perfil propio; personal lee el contacto solo desde solicitudes autorizadas.
- [ ] Actualizar: editar el nombre propio, sin cambiar el correo verificado ni permisos.
- [ ] Eliminar: no hay flujo en el PDF; no implementar borrado desde la app. Pendiente documentar procedimiento administrativo/retencion si se requiere.

### Paquete

- [ ] Crear: formulario `#/admin/paquetes` para personal con `catalog:manage`; falta prueba remota.
- [x] Leer: catalogo activo publico; SDK devolvio los 3 paquetes activos y RLS permite su lectura anonima.
- [ ] Actualizar: misma interfaz y permiso; falta prueba remota.
- [ ] Eliminar: preservar referencias historicas; no borrar paquetes referenciados por solicitudes.

### Solicitud de sesion

- [ ] Crear: cliente con correo verificado; estado `pending`, consentimiento y propietario derivados/verificados por la base.
- [ ] Leer: titular consulta solo las propias; personal con `requests:read` consulta agenda.
- [ ] Actualizar por titular: fecha, tipo, telefono y mensaje, solo mientras el estado sea `pending`. Lista confirmada por el usuario; falta comprobar RPC/RLS con sesiones reales.
- [ ] Actualizar por personal: `pending` a `confirmed` o `cancelled`, solo con `requests:manage`.
- [ ] Eliminar: no existe ruta CRUD en el PDF ni en el codigo; conservar historial y no exponer DELETE.

### Galeria

- [ ] CRUD: no es entidad del modelo ER; permanece como contenido estatico. No crear una tabla de galeria sin requisito.

## Siguiente accion para retomar

La migracion `20261118195411` ya esta aplicada y `.env.local` funciona para el catalogo. El conteo actual de solicitudes es cero; no se envio un pedido de prueba porque el flujo exige una cuenta con correo verificado. Siguiente: configurar las variables publicas del workflow de GitHub Pages; verificar OTP/SMTP; probar crear, leer y editar pedidos con un correo de prueba y probar denegaciones con otra cuenta. Asignar claims de personal solo desde un canal confiable. La tabla manual preexistente `public."JHONNgg"` no forma parte del modelo ni la usa la aplicacion; no renombrarla ni borrarla sin identificar su uso.

## Pendientes de acceso/entorno

- El ref y la sesion CLI quedaron operativos en esta revision; migracion remota, tablas y permisos base ya estan verificados. `gh auth status` indica token GitHub invalido, asi que no pude inspeccionar ni actualizar Repository Variables. Pendientes de entorno: configurar esas variables y comprobar SMTP/Auth antes de probar correos reales. No compartir tokens.
- Falta comprobar URL y clave publicable del proyecto desde Supabase Dashboard; no inventar valores ni guardar claves secretas.
- Falta comprobar el SMTP remoto y entregar correo OTP a destinatarios reales. No se ha habilitado ningun proveedor de correo externo ni de pago.
- Asignar los claims de permisos de personal desde un canal confiable (Dashboard/operacion administrativa); nunca desde el frontend.
- `supabase/config.toml` ya incluye GitHub Pages y los hosts locales de Vite como redirect URLs; el cambio aun no se ha comparado ni aplicado al remoto.
- El formulario marca consentimiento y la migracion registra version/fecha; no se encontro una pagina o URL de aviso de privacidad en el repo. Publicar/revisar el aviso antes de usar datos personales reales.


