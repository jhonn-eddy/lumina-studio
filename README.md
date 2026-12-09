# Lumina Studio

Sitio web de fotografía desarrollado con React, JavaScript y Vite.

## Estructura del proyecto

```text
src/
  App.jsx                  Enrutamiento y composición de páginas
  main.jsx                 Punto de entrada de React
  pages/                   Páginas de inicio, galería y consulta de paquete
  components/layout/       Encabezado y pie de página compartidos
  data/                    Galería y catálogo de respaldo
  lib/                     Cliente Supabase y operaciones de datos
  assets/                  Recursos locales
  App.css, index.css        Estilos de aplicación y globales
Legacy/
  components/              Componentes anteriores, fuera del flujo activo
  design.md, screen.png    Referencias de diseño archivadas
docs/                      Documentación técnica
```

Las páginas activas usan navegación por hash. Los componentes en `Legacy/components/` se conservan como referencia y no se importan desde la aplicación actual.

## Solicitudes y Supabase

El catálogo activo se lee desde Supabase cuando están configuradas las variables y aplicadas las migraciones. Las solicitudes requieren verificar el correo mediante un enlace de un solo uso. `#/mis-solicitudes` permite consultar y corregir solicitudes propias pendientes; `#/agenda` requiere los permisos de personal `requests:read` y `requests:manage` para cambiar estados.

Configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en `.env.local` para desarrollo. En GitHub Pages, configura las mismas variables como Actions Repository Variables. Sin ellas, el catálogo usa contenido de respaldo y las operaciones de solicitud quedan deshabilitadas; no se guarda información en `localStorage`.

Consulta [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md) para instalar/usar la CLI y los comandos pendientes, [`docs/supabase-integration/CHECKLIST.md`](docs/supabase-integration/CHECKLIST.md) para el estado de ejecución y [`docs/supabase-integration/ANALISIS.md`](docs/supabase-integration/ANALISIS.md) para el mapeo ER/CRUD. Nunca configures claves secretas o `service_role` en variables `VITE_*`.

## Desarrollo local

```bash
npm install
npm run dev
```

## Compilar

```bash
npm run build
```

El workflow de GitHub Actions publica automáticamente `dist/` en GitHub Pages al subir cambios a `main`.
