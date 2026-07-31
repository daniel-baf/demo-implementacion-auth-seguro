# 01 — Arquitectura e infraestructura

## Visión general

Dos contenedores y un solo puerto expuesto al usuario. El navegador nunca habla
directamente con la API: nginx sirve el frontend estático y hace de proxy inverso
hacia el backend bajo `/api`, de modo que **todo es mismo origen** y no interviene
CORS en el flujo normal.

```mermaid
graph TB
    subgraph Cliente
        B["Navegador<br/>React SPA"]
        A["Autenticador<br/>Google Authenticator / Touch ID"]
    end

    subgraph "docker compose"
        subgraph "contenedor: web"
            N["nginx:alpine<br/>puerto 80 → 8080 host"]
            S["/usr/share/nginx/html<br/>bundle Vite"]
        end
        subgraph "contenedor: server"
            F["Fastify 5<br/>puerto 3000"]
            D[("SQLite<br/>better-sqlite3<br/>modo WAL")]
        end
    end

    subgraph "host"
        V["./server/data<br/>bind mount"]
    end

    B -->|"HTTP :8080"| N
    N -->|"estático"| S
    N -->|"proxy_pass /api/ → server:3000/"| F
    F --> D
    D -.->|"app.db, .seed-output.json"| V
    B <-.->|"WebAuthn / TOTP"| A

    style N fill:#f9f,stroke:#333,stroke-width:2px
    style F fill:#9cf,stroke:#333,stroke-width:2px
    style D fill:#fc9,stroke:#333,stroke-width:2px
```

### Por qué el proxy inverso

| Sin proxy | Con proxy `/api` |
|---|---|
| El frontend en `:8080` llama a `:3000` → origen cruzado | Todo sale de `:8080` → mismo origen |
| Hay que configurar CORS y mantenerlo | CORS deja de ser parte del camino crítico |
| WebAuthn necesita cuadrar `RP_ID` y `ORIGIN` con dos hosts | Un único origen, `RP_ID` trivial |
| Preflight `OPTIONS` en cada request no simple | Cero preflights |

`@fastify/cors` sigue registrado en el backend (`server/src/app.js`) para poder
atacar la API directamente en `http://localhost:3000` durante la demo o desde el
smoke test, pero en el flujo del navegador no se usa.

## Composición de contenedores

```mermaid
graph LR
    subgraph build["Build time"]
        WD["web/Dockerfile<br/>etapa build: node:22-slim"]
        WB["npm run build<br/>VITE_API_URL=/api inlineado"]
        WN["etapa serve: nginx:alpine"]
        SD["server/Dockerfile<br/>etapa deps: node:22-slim"]
        SC["apt: python3 make g++<br/>node-gyp compila better-sqlite3"]
        SR["etapa runtime: node:22-slim"]
    end

    WD --> WB --> WN
    SD --> SC --> SR

    subgraph run["Runtime"]
        H["healthcheck<br/>GET /health cada 10s"]
        SEED["seed-if-empty.js<br/>siembra solo si users está vacía"]
        API["node src/index.js"]
    end

    SR --> SEED --> API
    API --> H
    WN -.->|"depends_on:<br/>service_healthy"| H
```

Puntos que importan:

- **`VITE_API_URL` se inyecta en build, no en runtime.** Vite reemplaza
  `import.meta.env.VITE_API_URL` por su valor literal al compilar. Cambiar la URL
  de la API obliga a reconstruir la imagen `web`; no basta con una variable de
  entorno del contenedor.
- **`better-sqlite3` v13 no publica binarios precompilados.** Por eso el
  `server/Dockerfile` tiene una etapa `deps` con `python3 make g++`: `npm ci`
  ejecuta `node-gyp`. Ambas etapas usan la misma base glibc (`node:22-slim`), así
  que el `.node` compilado se copia tal cual al runtime sin recompilar.
- **`user: "1000:1000"`** en `docker-compose.yml` hace que los ficheros del bind
  mount pertenezcan al usuario del host, no a root.
- **El `depends_on: service_healthy`** evita el clásico "nginx arriba, API todavía
  sembrando la base".

## Anatomía de una petición autenticada

```mermaid
sequenceDiagram
    autonumber
    participant U as Navegador
    participant N as nginx
    participant F as Fastify
    participant P as "plugin authenticate"
    participant DB as SQLite

    U->>N: GET /api/notes<br/>Authorization: Bearer eyJ...
    N->>F: GET /notes<br/>"prefijo /api eliminado"
    F->>P: preHandler
    P->>P: "jwtVerify: firma HS256 + exp"
    alt firma inválida o expirado
        P-->>U: 401 invalid or expired token
    end
    P->>P: "¿payload.purpose presente?"
    alt es un ticket, no un access token
        P-->>U: 401 token is not an access token
    end
    P->>DB: "SELECT revoked_at, expires_at FROM sessions WHERE id = sid"
    alt revocada o expirada
        P-->>U: 401 session revoked or expired
    end
    P->>F: continúa
    F->>DB: "consulta de notas filtrada por ABAC"
    DB-->>F: filas
    F-->>N: 200 JSON
    N-->>U: 200 JSON
```

Ese `SELECT` extra por petición es **el precio de hacer revocable un JWT que por
diseño es stateless**. Está indexado por clave primaria (`sessions.id`), así que en
SQLite cuesta microsegundos. Ver [06 — Ciclo de vida del JWT](./06-ciclo-de-vida-del-jwt.md).

## Estructura del código

```
server/
├── src/
│   ├── config.js              variables de entorno + TTLs centralizados
│   ├── db.js                  conexión SQLite + DDL idempotente (CREATE IF NOT EXISTS)
│   ├── app.js                 buildApp(): registra cors, jwt, plugin auth y rutas
│   ├── index.js               arranque del servidor
│   ├── seed.js                siembra destructiva de datos de demo
│   ├── seed-if-empty.js       entrypoint Docker: siembra solo la primera vez
│   ├── show-credentials.js    utilidad de aula: imprime credenciales sembradas
│   ├── totp-code.js           utilidad de aula: genera un código TOTP sin teléfono
│   ├── plugins/auth.js        decoradores: authenticate (AuthN) y requireAdmin (RBAC)
│   ├── routes/auth.js         registro, enrolamiento MFA, login 2 pasos, refresh, recovery
│   ├── routes/notes.js        CRUD de notas + política ABAC
│   ├── routes/admin.js        panel admin: usuarios, sesiones, revocación
│   └── services/
│       ├── passwords.js       scrypt, política de contraseñas, normalización de respuestas
│       └── tokens.js          sesiones, rotación de refresh, challenges WebAuthn
├── test/                      node:test — passwords.test.js, tokens.test.js
└── data/                      bind mount: app.db, .seed-output.json

web/
├── src/
│   ├── api.js                 fetch con auto-refresh en 401 y expulsión al login
│   ├── App.jsx                rutas + componente <Protected> (guard de UI)
│   ├── theme.js               tema MUI neobrutalista
│   ├── pages/                 Login, Register, Enroll, Recover, Notes, Admin
│   └── components/TopBar.jsx
├── nginx.conf                 proxy /api + fallback SPA
└── vite.config.js

scripts/smoke-test.mjs         29 assertions e2e — la narrativa completa de la demo
.github/workflows/test.yml     CI: unit tests + smoke test en cada push y PR
```

### Grafo de dependencias del backend

```mermaid
graph TD
    IDX["index.js"] --> APP["app.js"]
    APP --> CFG["config.js"]
    APP --> PLG["plugins/auth.js"]
    APP --> RA["routes/auth.js"]
    APP --> RN["routes/notes.js"]
    APP --> RAD["routes/admin.js"]

    PLG --> TOK["services/tokens.js"]
    RA --> TOK
    RA --> PWD["services/passwords.js"]
    RA --> DB["db.js"]
    RN --> DB
    RAD --> DB
    RAD --> TOK
    TOK --> DB
    TOK --> CFG
    DB --> CFG

    SEED["seed.js"] --> PWD
    SEED --> DB

    style PLG fill:#fdd,stroke:#900
    style TOK fill:#dfd,stroke:#090
    style PWD fill:#dfd,stroke:#090
```

Las dos piezas verdes (`tokens.js`, `passwords.js`) son lógica pura sobre la base de
datos y son las únicas cubiertas por tests unitarios: concentran las decisiones de
seguridad reutilizables. Todo lo demás se valida en el smoke test end-to-end.

## Configuración

Todo se centraliza en `server/src/config.js`.

| Variable | Por defecto | Para qué |
|---|---|---|
| `PORT` | `3000` | Puerto de escucha del backend |
| `HOST` | `0.0.0.0` | Interfaz de escucha (necesario dentro de Docker) |
| `JWT_SECRET` | `dev-only-secret-change-me-in-prod` | Clave HMAC de firma de todos los JWT |
| `ACCESS_TOKEN_TTL` | `5m` | Vida del token de acceso |
| `REFRESH_TOKEN_TTL_SEC` | `604800` (7 días) | Vida de la sesión / refresh token |
| `RP_ID` | `localhost` | Dominio del *Relying Party* WebAuthn |
| `ORIGIN` | `http://localhost:5173` | Orígenes permitidos, separados por coma |
| `RP_NAME` | `Notas Seguras Demo` | Nombre mostrado en el autenticador |
| `DB_PATH` | `server/data/app.db` | Ruta del fichero SQLite |

TTLs no configurables por entorno, fijados en código: ticket MFA `2m`, token de
enrolamiento `10m`, token de reset `5m`.

> El `JWT_SECRET` por defecto es un valor de desarrollo conocido y público. En un
> despliegue real, arrancar sin `JWT_SECRET` propio significa que **cualquiera puede
> firmar tokens de admin**. Ver [09](./09-limitaciones-y-deuda-de-seguridad.md).

## Integración continua

```mermaid
graph LR
    PUSH["push a main<br/>o pull request"] --> CI["GitHub Actions<br/>ubuntu-latest, Node 22"]
    CI --> I["npm ci en server/"]
    I --> UT["npm test<br/>unit: passwords, sessions, challenges, guards"]
    UT --> SD["node src/scripts/seed.js"]
    SD --> UP["node src/index.js &<br/>espera /health hasta 30s"]
    UP --> E2E["node scripts/smoke-test.mjs<br/>29 assertions"]
    E2E --> OK["verde"]

    style UT fill:#dfd
    style E2E fill:#dfd
```

El smoke test no depende de librerías: implementa TOTP (RFC 6238) a mano para
generar códigos válidos, y evita generar códigos en los últimos segundos de la
ventana para no volverse *flaky*.

## Despliegue temporal fuera de Docker

| Variable | Dónde | Valor |
|---|---|---|
| `JWT_SECRET` | backend | secreto fuerte aleatorio, único |
| `RP_ID` | backend | dominio del frontend, ej. `mi-app.pages.dev` |
| `ORIGIN` | backend | URL completa del frontend |
| `VITE_API_URL` | frontend, en build | URL de la API, o `/api` si hay proxy |

WebAuthn exige HTTPS en producción; `localhost` es la única excepción que permite
la especificación.
