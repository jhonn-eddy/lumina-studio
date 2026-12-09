# Analisis del modelo ER/CRUD y correspondencia

## Fuente y validacion

- PDF original conservado: [`../ER-CRUD/Informe_Lumina_Studio_Corregido_Hito4.pdf`](../ER-CRUD/Informe_Lumina_Studio_Corregido_Hito4.pdf).
- Se detectaron 9 paginas, cabecera PDF 1.4 y sin cifrado. Se extrajo el texto de los flujos comprimidos y se revisaron las tablas de entidades, CRUD y permisos.
- El diagrama visual de pruebas de la pagina 7 se extrajo del PDF y se inspecciono: [pagina 7 - diagrama de dos entornos](imagenes/pagina-007-diagrama.png). El modelo ER de la pagina 4 es una composicion textual de sus entidades y cardinalidades, contrastada con el texto de la pagina.
- El PDF diferencia lo comprobado en modo demo de la API/RLS futura. No afirma que existieran tablas, API, autenticacion ni pruebas remotas.

## Contenido relevante del PDF por pagina

1. **Portada:** Hito 4 / Debate 3, modelo CRUD y seguridad RLS para Lumina Studio.
2. **Alcance:** sitio fotografico con catalogo, formulario, historial y agenda. Demo local y API conectada son entornos distintos; el historial local no demuestra identidad ni seguridad.
3. **Aplicacion y campos:** rutas `#/`, `#/galeria`, `#/reservar/{slug}`, `#/mis-solicitudes` y `#/agenda`. La solicitud contiene paquete, nombre, correo, telefono opcional, fecha, tipo, mensaje, consentimiento y estado.
4. **Modelo relacional propuesto:** `cliente(id, nombre, correo)`, `solicitud(id, cliente_id, paquete_id, fecha_solicitada, tipo/mensaje, estado, creada_en)` y `paquete(id, slug, nombre, precio_referencial, activo)`. Cliente 1:N solicitud y paquete 1:N solicitud. La solicitud pertenece a un cliente verificado si se requieren cuentas, y a un paquete. Estado inicial `pending`; conservar historial. Validar paquete, campos, fecha y consentimiento en servidor.
5. **CRUD y permisos:** paquete y galeria son estaticos y no tienen interfaz CRUD; el catalogo es publico. Solicitud demo crea/lee localmente y no ofrece editar/borrar. API crea con `POST`, lee historial del cliente o agenda del personal y permite a personal autorizado cambiar estado. Titular verificado puede leer sus propias solicitudes y corregir solo campos permitidos. No hay operacion de borrado definida. Personal necesita `requests:read` para leer agenda y `requests:manage` para cambiar estado.
6. **Flujos:** demo muestra una solicitud pendiente en el mismo navegador. La prueba futura espera que cliente A lea solo sus solicitudes y no pueda confirmar una; API debe rechazar el cambio y dejar el estado en `pending`.
7. **Diagrama visual:** [imagen extraida](imagenes/pagina-007-diagrama.png), dos columnas para demo y API, con control de identidad/rol en servidor.
8. **Tecnologia/despliegue:** React 19, Vite 8, JavaScript, SDK y CLI Supabase; GitHub Actions compila y publica `dist` en GitHub Pages. La integracion cliente usa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; la app muestra respaldo del catalogo si faltan.
9. **Fuentes y limites:** cita archivos del proyecto, informe/diagrama de Hito 4 y retroalimentacion. La API y las pruebas de permisos se declaran pendientes.

## Modelo y decisiones de mapeo

Los tipos exactos PostgreSQL no estan impuestos por el PDF; esta es la propuesta de implementacion que debe quedar en migraciones:

| Entidad fuente | Mapeo Supabase propuesto | Atributos y restricciones |
|---|---|---|
| Cliente verificado | `public.clients` ligado 1:1 a `auth.users` | `id uuid` PK/FK; `full_name text` (1-100); `email text` sincronizado desde Auth y no editable desde el perfil. RLS permite leer/editar el perfil propio. No autoasignar roles desde `user_metadata`. |
| Paquete | `public.packages` | `id uuid` PK; `slug text UNIQUE`; `name text`; descripcion, `features text[]`, `price_amount numeric(10,2)`, `currency_code='BOB'`, `active boolean`, `sort_order int`. La moneda BOB fue confirmada; el precio de referencia se muestra como `Bs` en la interfaz. Catalogo activo de lectura publica. |
| Solicitud | `public.session_requests` | `id uuid` PK; `client_id uuid NOT NULL` FK a `clients`; `package_id uuid NOT NULL` FK a `packages`; snapshots inmutables de nombre/precio/moneda del paquete; `requested_date date`; `session_type text`; `message text` max. 1200; `phone text` opcional max. 30; `status` (`pending`, `confirmed`, `cancelled`) default `pending`; `created_at timestamptz`; consentimiento y version/fecha como evidencia. FKs no deben permitir borrar historicos. |

**Diferencias documentadas:** el diagrama ER no muestra telefono ni consentimiento; el formulario y las reglas de integridad del PDF si los requieren, por lo que se guardan en solicitud. El formulario exige nombre/correo; el correo debe corresponder a la identidad Auth verificada. El PDF no concreta los campos que el titular puede editar: antes de escribir la politica UPDATE se necesita una lista explicita. La propuesta del checklist deja inmutables propietario, correo, paquete, estado y consentimiento.

## Relaciones, cardinalidad y eliminacion

- Cliente `1` a `0..N` solicitudes. Cada solicitud tiene un solo propietario verificado.
- Paquete `1` a `0..N` solicitudes. Cada solicitud referencia un paquete publicado.
- No se define relacion entre galeria y solicitud; galeria se mantiene estatica.
- Usar FK con restriccion de borrado para clientes/paquetes que tengan solicitudes. No habilitar `DELETE` de solicitud desde cliente o personal; la retencion historica prevalece hasta definir una politica explicita.
- Cada cambio de estado debe registrar actor y hora; solo transiciones desde `pending` a `confirmed`/`cancelled` se habilitan en la interfaz actual.

## Matriz de correspondencia PDF -> app -> verificacion

| Pagina PDF | Entidad/operacion | Flujo/archivo actual | Estado/comprobacion necesaria |
|---|---|---|---|
| 3-5 | Paquete: publico READ y admin CREATE/UPDATE/desactivar | `src/lib/supabaseData.js`, `HomePage.jsx`, `BookingPage.jsx`, `CatalogAdminPage.jsx`, ruta `#/admin/paquetes` | Tablas y RLS aplicados en Cloud; pendientes variables del cliente y pruebas con sesiones/rol de personal. Desactivacion preserva referencias. |
| 3-6 | Solicitud: CREATE | `BookingPage` `submitRequest`, `AccessPage.jsx`, `src/lib/supabaseData.js` | OTP/PKCE y INSERT bajo RLS implementados localmente; falta comprobar envio/correo y persistencia remota. |
| 3-6 | Solicitud: READ titular | `ClientRequestsPage`, `src/lib/supabaseData.js` | Consulta via sesion del usuario y RLS; prueba remota A/B pendiente. |
| 3-6 | Solicitud: READ personal | `StaffRequestsPage` en `#/agenda` | Consulta via SDK; RLS requiere `requests:read`; prueba remota pendiente. |
| 3-5 | Solicitud: UPDATE titular | `ClientRequestsPage` y RPC `update_my_session_request` | UI/RPC limitan cambios a fecha, tipo, telefono y mensaje con estado pendiente; decision confirmada. Falta probar RLS en remoto. |
| 3-6 | Solicitud: UPDATE estado | `RequestCard` y RPC `set_session_request_status` | Cambio restringido a personal con `requests:manage`, solo desde pendiente; prueba remota pendiente. |
| 5 | Solicitud: DELETE | Sin ruta ni UI; PDF pide conservar historial | No aplicable; no otorgar DELETE. |
| 3-5 | Cliente: identidad/perfil | `AccessPage.jsx`, trigger Auth y politicas RLS | Enlace de correo implementado; creacion/sincronizacion del perfil por trigger. Prueba en Cloud pendiente. |
| 3-5 | Galeria: lectura | `src/data/siteContent.js`, `GalleryPage.jsx` | No figura en el ER; mantener estatico, sin crear tabla. |

## Acceso y seguridad

- Decision confirmada: exigir OTP de correo antes de crear solicitudes; precios de referencia en BOB.
- Cliente: solo puede leer su perfil y sus solicitudes; RLS deriva `client_id` de `auth.uid()`. Titular no cambia propietario, email verificado, paquete, estado ni consentimiento.
- Personal: claims de `app_metadata` administrados en canal confiable, con permisos separados `requests:read` y `requests:manage`. El frontend no asigna estos claims.
- Anonimo: puede leer solo paquetes activos. No puede leer ni insertar solicitudes.
- No usar `service_role`/secret key en Vite. Publicar solo URL y publishable key; RLS debe proteger cada tabla.
- Lista confirmada por el usuario para actualizar solicitud propia: fecha, tipo, telefono y mensaje solo mientras `pending`; nombre/correo, paquete, cliente, estado y consentimiento permanecen inmutables.
- La migracion `20261118195411` implementa snapshots de nombre, importe y moneda BOB, politicas RLS y RPC de actualizacion. Se aplico y verifico en Cloud el 2026-12-09; `public.packages`, `public.clients` y `public.session_requests` existen con RLS activo. La tabla preexistente `public."JHONNgg"` se preservo.
- El aviso de privacidad no esta publicado en el proyecto; la version `request-form-v1` debe corresponder al texto/URL definitivo antes de almacenar datos reales.
- La entrega de OTP por email depende del SMTP configurado en el proyecto. La configuracion Auth remota no pudo inspeccionarse; comprobarla y usar un proveedor SMTP gratuito si hace falta y esta disponible, sin habilitar un servicio de pago sin autorizacion.

## Estado del repositorio al iniciar la integracion

- Stack: React 19 + Vite 8 + JavaScript; npm; Node 24.19.0; Windows x64.
- SDK `@supabase/supabase-js@2.119.0`, CLI `supabase@3.0.0`; ya instalados.
- `src/lib/supabase.js` ya inicializa el cliente desde `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; ambas variables no tienen valores reales locales. La CLI devolvio HTTP 502 al pedir las claves API, asi que la configuracion del navegador sigue pendiente.
- Supabase CLI ya fue inicializada; `supabase/.temp/project-ref` y `linked-project.json` coinciden con el proyecto existente `jhonn-eddy's Project`, ref `vstyvcdlwclfmijuspsq`. Se reutiliza; no crear un proyecto duplicado.
- El remoto Git `origin` apunta al mismo repo citado por el PDF. La aplicacion se publica en GitHub Pages; una tabla `private` o variables no publicas no pueden sustituir RLS ni un backend seguro.
- Antes de esta integracion no habia migraciones ni Auth integrada. La UI usa el SDK y las operaciones no recurren a localStorage ni API propia; migracion y esquema ya estan aplicados en remoto, pero el flujo end-to-end espera las variables del cliente y pruebas Auth/RLS.

