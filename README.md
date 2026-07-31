# Notas Seguras — Demo RBAC + ABAC + MFA + Ciclo de vida del JWT

> [!WARNING]
> **TODO lo de este repo es una DEMO de clase.** Las credenciales, secretos TOTP y
> respuestas de seguridad de abajo son **ficticios, públicos y de un solo día**.
> El despliegue es temporal y se borra entero después de la demostración.
> Nunca reutilices estas contraseñas/patrones en sistemas reales.

App de notas para demostrar en clase:

- **MFA real**: contraseña (algo que *sabes*) + TOTP o biometría WebAuthn (algo que *tienes* / *eres*)
- **RBAC**: solo `admin` accede al panel de administración
- **ABAC**: las notas privadas solo las ve su dueño; las de departamento, solo su departamento
- **Ciclo de vida del JWT**: revocación de sesiones **inmediata** desde el panel admin
  (el JWT lleva claim `sid` y cada request valida la sesión contra SQLite)

## Documentación

La explicación técnica completa —con diagramas Mermaid— está en [`docs/`](./docs/):

| # | Documento | Qué responde |
|---|---|---|
| 01 | [Arquitectura e infraestructura](./docs/01-arquitectura-e-infraestructura.md) | Contenedores, proxy nginx, anatomía de una petición, CI |
| 02 | [Modelo de datos](./docs/02-modelo-de-datos.md) | Esquema SQLite y qué garantiza cada tabla |
| 03 | [Flujos de autenticación](./docs/03-flujos-de-autenticacion.md) | Registro, login en 2 pasos, refresh, logout, endpoints |
| 04 | [MFA — TOTP y WebAuthn](./docs/04-mfa.md) | Enrolamiento, verificación y por qué WebAuthn resiste el phishing |
| 05 | [Autorización — RBAC y ABAC](./docs/05-autorizacion-rbac-abac.md) | Quién ve qué, y dónde se decide |
| 06 | [Ciclo de vida del JWT](./docs/06-ciclo-de-vida-del-jwt.md) | Sesiones, rotación de refresh y revocación inmediata |
| 07 | [Recuperación y preguntas de seguridad](./docs/07-recuperacion-y-preguntas-de-seguridad.md) | El anti-patrón, con datos y con la ruta de ataque real |
| 08 | [Stack tecnológico](./docs/08-stack-tecnologico.md) | Qué se eligió, qué alternativas había, qué se sacrificó |
| 09 | [Limitaciones y deuda de seguridad](./docs/09-limitaciones-y-deuda-de-seguridad.md) | Inventario honesto de lo que falta para producción |

## Levantar todo (1 comando)

```bash
docker compose up --build
```

- App: **http://localhost:8080** (nginx sirve el frontend y proxifica `/api` → backend, sin CORS)
- API directa: http://localhost:3000/health
- La primera vez se siembra la BD de demo automáticamente (usuarios + notas)
- La BD y las credenciales generadas quedan en `server/data/` (bind mount)

Para resetear la demo desde cero:

```bash
docker compose down && rm -rf server/data && docker compose up
```

## Usuarios de DEMO

| Usuario | Contraseña | Rol | Departamento | Pregunta de seguridad | Respuesta |
|---|---|---|---|---|---|
| `admin` | `Admin#Segura2026!` | **admin** | it | Nombre de tu primera mascota | `odin` |
| `alice` | `Alice#Ventas2026!` | user | ventas | Ciudad donde naciste | `bogota` |
| `bob` | `Bob#Ventas2026!` | user | ventas | Comida favorita | `ramen` |
| `carol` | `Carol#Ingenieria2026!` | user | ingeniería | Nombre de tu abuela | `rosa` |

### Secretos TOTP de DEMO (segundo factor)

Todos los usuarios sembrados tienen MFA activo. Los secretos TOTP **se generan aleatorios
en cada seed** (como debe ser) — para verlos, copia y pega:

```bash
# Ver usuarios + contraseñas + secretos TOTP + respuestas de seguridad
docker compose exec server npm run credentials
```

¿Sin teléfono a mano? Genera el código de 6 dígitos directamente:

```bash
docker compose exec server npm run code -- alice
# alice -> 483920  (valid for ~27s)
```

> Si corres el backend en local (sin Docker), son los mismos comandos sin el
> prefijo `docker compose exec server`, ejecutados dentro de `server/`.

Para configurar tu teléfono: Google Authenticator → *añadir clave manualmente* → pega el
`TOTP secret` del usuario que quieras.

> Los secretos viven en `server/data/.seed-output.json` (se regeneran en cada seed).
> Son de DEMO: en un sistema real **jamás** se exportan secretos TOTP a un archivo.

**Recomendación para la clase**: en vez de usar las cuentas sembradas, regístrate con un
usuario nuevo desde la UI — así demuestras el enrolamiento MFA en vivo (escanear el QR o
usar la biometría del portátil).

## Guion de la demo (automatizado en el smoke test)

```bash
node scripts/smoke-test.mjs http://localhost:8080/api
```

1. Contraseña débil → **422** (política validada en servidor)
2. Registro → token de enrolamiento → MFA (TOTP con QR o biometría WebAuthn)
3. Login en 2 pasos: la contraseña sola devuelve un `mfaTicket` (no da acceso a nada)
4. **ABAC**: bob no puede leer la nota privada de alice (**403**); sí la de su departamento;
   carol (ingeniería) no ve nada de ventas
5. **RBAC**: admin ve todas las notas; un user normal recibe **403** en `/admin/*`
6. **El momento estrella**: admin revoca la sesión de bob → bob recibe **401 en su
   siguiente request**, aunque su JWT de 5 min aún no haya expirado, y es expulsado al login
7. Rotación de refresh tokens: reusar uno viejo → **401**
8. Recovery con pregunta de seguridad (⚠️ anti-patrón documentado por NIST — úsalo como
   punto de discusión: el *account recovery* es el clásico bypass de MFA)

## Estructura

```
docs/          documentación técnica con diagramas Mermaid
server/        Fastify + SQLite (better-sqlite3) — auth, MFA, notas, admin
server/test/   tests unitarios (node:test) — política de passwords, scrypt,
               sesiones/rotación/revocación, challenges
web/           React + Vite + MUI (tema neobrutalista) — servido por nginx en Docker
scripts/       smoke-test.mjs — 29 assertions e2e de toda la narrativa
.github/       CI: unit tests + smoke test en cada push/PR
```

## Tests

```bash
# Unitarios (política de contraseñas, hashing scrypt, ciclo de vida de sesiones)
cd server && npm test

# E2E — la narrativa completa de la demo contra la API levantada
node scripts/smoke-test.mjs http://localhost:8080/api   # docker
node scripts/smoke-test.mjs                             # local (localhost:3000)
```

CI (`.github/workflows/test.yml`) corre ambos en cada push y PR contra `main`.

## Despliegue temporal (Render + Cloudflare Pages o similar)

| Variable | Dónde | Valor |
|---|---|---|
| `JWT_SECRET` | backend | secreto fuerte aleatorio |
| `RP_ID` | backend | dominio del frontend (ej. `mi-app.pages.dev`) |
| `ORIGIN` | backend | URL completa del frontend (ej. `https://mi-app.pages.dev`) |
| `VITE_API_URL` | frontend (build) | URL de la API (o `/api` si hay proxy) |

WebAuthn exige HTTPS en producción (en `localhost` funciona sin él).
