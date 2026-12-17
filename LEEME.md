# App de rendición de gastos — guía de puesta en marcha

Tiempo estimado: 20–30 minutos. Costo: $0.

## Cómo funciona

```
Trabajador (celular/PC) ──► index.html  ─┐
                                         ├──► Supabase (base de datos + fotos de respaldo)
Administración ─────────► admin.html  ───┘
           (páginas alojadas gratis en GitHub Pages)
```

- **index.html**: formulario público. El trabajador ingresa sus datos, cada gasto y la foto/PDF del respaldo. Recibe un N° de folio.
- **admin.html**: panel con usuario y contraseña. Lista de rendiciones, filtros, alertas (gastos sin respaldo, boletas repetidas, gastos de más de 60 días, total mayor al fondo), aprobar / observar / rechazar / marcar pagada, y **Exportar a Excel** con las hojas "Resumen" y "Detalle gastos", como el consolidado actual.
- La página pública **no puede leer** ninguna rendición: solo puede enviar. Las fotos quedan en un almacenamiento privado que solo ven los administradores.

## Paso 1 — Crear la base de datos en Supabase (gratis)

1. Entra a https://supabase.com y crea una cuenta (puedes usar "Continue with GitHub").
2. **New project**: nombre `rendicion-gastos`, una contraseña de base de datos (guárdala) y región **South America (São Paulo)**.
3. Cuando el proyecto esté listo: menú **SQL Editor → New query**, pega todo el contenido de `supabase/schema.sql` y presiona **Run**. Debe decir "Success".
4. Crea tu usuario administrador: **Authentication → Users → Add user → Create new user**, con tu correo y una contraseña. Marca "Auto Confirm User".
5. Vuelve al **SQL Editor** y ejecuta (con tu correo):
   ```sql
   insert into public.administradores (email) values ('tu.correo@empresa.cl');
   ```
6. Recomendado: **Authentication → Sign In / Providers → Email**: desactiva "Allow new users to sign up", así nadie más puede crearse una cuenta.
7. Copia los datos de conexión: **Project Settings → API** (o "Data API"): la **Project URL** y la clave **anon public**.

## Paso 2 — Configurar la app

Abre `config.js` y reemplaza:

```js
SUPABASE_URL: "https://TU-PROYECTO.supabase.co",
SUPABASE_ANON_KEY: "PEGA-AQUI-LA-CLAVE-ANON",
```

En el mismo archivo puedes ajustar las listas: empresas, áreas, zonas, conceptos, bancos y tipos de cuenta.

> La clave "anon" es pública por diseño (va en cualquier página web). Lo que protege los datos son las reglas del `schema.sql`. **Nunca** pongas la clave `service_role` en estos archivos.

## Paso 3 — Publicar en GitHub Pages (gratis)

1. En GitHub: **New repository** → nombre `rendicion-gastos` → **Public** (GitHub Pages gratis requiere repositorio público; no hay datos sensibles en el código).
2. **Add file → Upload files**: sube todos los archivos de esta carpeta (`index.html`, `admin.html`, `config.js`, `common.js`, `form.js`, `admin.js`, `styles.css`; la carpeta `supabase/` es opcional) → **Commit**.
3. **Settings → Pages** → Source: "Deploy from a branch", Branch: `main` / `(root)` → Save.
4. En 1–2 minutos queda en: `https://TU-USUARIO.github.io/rendicion-gastos/`
   - Formulario: `.../rendicion-gastos/`
   - Panel: `.../rendicion-gastos/admin.html`

Comparte el link del formulario con los trabajadores (sirve en celular; pueden sacar la foto de la boleta directamente).

## Límites del plan gratis y cuándo pagar

| Recurso | Gratis | Uso estimado (20 rendiciones/semana) |
|---|---|---|
| Base de datos | 500 MB | < 20 MB al año |
| Fotos de respaldo | 1 GB | ~0,3–0,5 GB al año (las fotos se comprimen a ~200 KB) |
| Usuarios | 50.000 | — |

- **Pausa por inactividad**: Supabase pausa los proyectos gratis tras **7 días sin uso**. Con 10–20 rendiciones semanales no debería pasar; si pasa, se reactiva con un clic en el panel de Supabase.
- Cuando las fotos se acerquen a 1 GB (aprox. 2 años), o si necesitas respaldos automáticos diarios, conviene **Supabase Pro: USD 25/mes**. GitHub Pages sigue siendo gratis.
- Alternativa para descargar y archivar: exportar a Excel periódicamente y borrar fotos antiguas.

## Estados de una rendición

Pendiente → Observada (falta algo) → Aprobada → Pagada · o Rechazada. Cada cambio guarda quién lo hizo y cuándo.

## Archivos

| Archivo | Para qué |
|---|---|
| `config.js` | **Único archivo a editar**: conexión y listas |
| `index.html`, `form.js` | Formulario público |
| `admin.html`, `admin.js` | Panel de revisión y exportación |
| `common.js`, `styles.css` | Utilidades (validación de RUT, formatos) y estilos |
| `supabase/schema.sql` | Tablas, seguridad y almacenamiento de respaldos |

## Avisos por correo (opcional)

- Cuando llega una rendición, se envía un aviso a administración (`aviso_nuevas`).
- Cuando cambia el estado (Observada, Aprobada, Rechazada, Pagada), se avisa al solicitante. Por eso el correo es obligatorio en el formulario.

Cómo activarlo (gratis, hasta 300 correos al día con Brevo):
1. Crea una cuenta en https://www.brevo.com.
2. **Senders, domains & dedicated IPs → Senders → Add a sender**: agrega el correo que aparecerá como remitente y confírmalo con el enlace que te llega.
3. **SMTP & API → API Keys → Generate a new API key**. Cópiala.
4. En Supabase, **SQL Editor**: pega `supabase/correos.sql`, completa el bloque CONFIGURACIÓN del final (API key, remitente y correo de aviso) y presiona **Run**.

Para cambiar después un dato, por ejemplo el correo de aviso:
```sql
update public.config_correo set valor = 'otro@empresa.cl' where clave = 'aviso_nuevas';
```
Para ver si los correos salieron: `select status_code, content from net._http_response order by created desc limit 10;`
