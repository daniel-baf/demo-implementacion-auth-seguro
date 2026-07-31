# 02 — Modelo de datos

SQLite con `better-sqlite3`, modo **WAL** y `foreign_keys = ON`. El esquema se crea
de forma idempotente al importar `server/src/db.js` (`CREATE TABLE IF NOT EXISTS`),
así que no hay sistema de migraciones: la demo se resetea borrando `server/data/`.

## Diagrama entidad-relación

```mermaid
erDiagram
    USERS ||--o{ NOTES : "posee"
    USERS ||--o{ SESSIONS : "abre"
    USERS ||--o{ WEBAUTHN_CREDENTIALS : "registra"
    CHALLENGES }o..o| USERS : "referencia por clave textual"

    USERS {
        integer id PK
        text username UK "único"
        text password_hash "scrypt:salt:hash"
        text role "CHECK admin o user"
        text department "default general"
        text security_question "texto plano"
        text security_answer_hash "scrypt:salt:hash"
        text mfa_type "CHECK totp o webauthn, nullable"
        text totp_secret "nullable"
        integer mfa_enrolled_at "nullable, marca de enrolamiento"
        integer created_at
    }

    NOTES {
        integer id PK
        integer owner_id FK "ON DELETE CASCADE"
        text title
        text content
        text visibility "CHECK private o department"
        integer created_at
    }

    SESSIONS {
        text id PK "UUID, va en el claim sid"
        integer user_id FK "ON DELETE CASCADE"
        text refresh_token_hash "sha256 del refresh"
        text user_agent "nullable"
        integer created_at
        integer last_used_at
        integer revoked_at "NULL = activa"
        integer expires_at
    }

    WEBAUTHN_CREDENTIALS {
        integer id PK
        integer user_id FK "ON DELETE CASCADE"
        text credential_id UK
        blob public_key
        integer counter "anti-clonado"
        text transports "JSON"
        integer created_at
    }

    CHALLENGES {
        text key PK "prefijo enroll o mfa mas el id"
        text challenge
        integer expires_at
    }
```

## Qué garantiza cada tabla

### `users`

- `role` y `mfa_type` tienen `CHECK` a nivel de motor: la base rechaza un rol
  inventado aunque el código tuviera un bug.
- **`mfa_enrolled_at` es el interruptor de acceso.** Si es `NULL`, el login
  responde `403` con un token de enrolamiento en vez de dar acceso: no existe
  ninguna cuenta usable sin segundo factor. Ver [04 — MFA](./04-mfa.md).
- `password_hash` y `security_answer_hash` comparten formato `scrypt:salt:hash`,
  con sal aleatoria de 16 bytes por valor y `N = 16384`.
- `security_question` se guarda **en texto plano** — es la pregunta, no el secreto.
  El problema no es cómo se almacena, sino que exista. Ver
  [07](./07-recuperacion-y-preguntas-de-seguridad.md).
- `totp_secret` se guarda **en claro**. Es inevitable en un sentido: el servidor
  necesita el secreto compartido para recalcular el código. Lo que sí falta es
  cifrarlo con una clave fuera de la base.

### `sessions`

Es la pieza que convierte un JWT stateless en algo revocable.

```mermaid
stateDiagram-v2
    [*] --> Activa: "createSession()<br/>tras MFA correcto"
    Activa --> Activa: "rotateSession()<br/>nuevo refresh_token_hash"
    Activa --> Revocada: "admin revoca<br/>o logout<br/>o reset de contraseña"
    Activa --> Expirada: "expires_at < ahora<br/>7 días"
    Revocada --> [*]
    Expirada --> [*]

    note right of Activa
        isSessionActive(sid) = true
        Cada request autenticado lo comprueba
    end note

    note right of Revocada
        revoked_at != NULL
        Siguiente request → 401
    end note
```

- **Nunca se guarda el refresh token, solo su SHA-256.** Si se filtra la base, los
  refresh tokens no son reutilizables directamente (aunque un SHA-256 sin sal de un
  valor de 48 bytes aleatorios es irreversible en la práctica, la ausencia de sal
  aquí es aceptable precisamente porque el valor original ya tiene alta entropía).
- `revoked_at IS NULL` es el único criterio de "activa", junto con `expires_at`.
  No hay borrado de filas: la revocación es una marca, así que el panel admin puede
  mostrar histórico.
- `idx_sessions_refresh` permite buscar por hash de refresh en O(log n).

### `webauthn_credentials`

- `counter` implementa la detección de clonado de la especificación WebAuthn: cada
  autenticación devuelve un contador que debe ser mayor que el guardado. Si un
  atacante clonara la credencial, los contadores divergirían.
- `public_key` es un `BLOB`: **solo la clave pública vive en el servidor**. La
  privada nunca sale del hardware del dispositivo. Ese es el punto entero de
  WebAuthn frente a TOTP.

### `challenges`

Estado efímero para los retos criptográficos de WebAuthn. Dos propiedades que sí
están bien implementadas y cubiertas por tests:

- **De un solo uso**: `consumeChallenge()` hace `DELETE` *antes* de comprobar la
  expiración, así que un reto no se puede consumir dos veces ni siquiera en carrera.
- **Con expiración**: 600 s para enrolamiento, 120 s para login.

La clave es textual (`enroll:42`, `mfa:42`), de ahí que la relación con `users` en
el diagrama sea punteada: no hay foreign key real.

## Datos sembrados

`server/src/scripts/seed.js` es **destructivo**: borra todas las filas antes de insertar.
`scripts/seed-if-empty.js` (el entrypoint de Docker) lo ejecuta solo si `users` está vacía.

```mermaid
graph TB
    subgraph "it"
        AD["admin<br/>rol: admin"]
    end
    subgraph "ventas"
        AL["alice"]
        BO["bob"]
    end
    subgraph "ingenieria"
        CA["carol"]
    end

    AL --> N1["Pendientes personales<br/>private"]
    AL --> N2["Objetivos Q3<br/>department"]
    BO --> N3["Pipeline clientes<br/>department"]
    BO --> N4["Notas del gimnasio<br/>private"]
    CA --> N5["Runbook despliegues<br/>department"]
    CA --> N6["Ideas refactor<br/>private"]

    AL -.->|"ve"| N3
    BO -.->|"ve"| N2
    CA -.->|"NO ve"| N2
    AD -.->|"ve todo por RBAC"| N1

    style N2 fill:#dfd
    style N3 fill:#dfd
    style N5 fill:#dfd
```

La topología está elegida para que la demo de ABAC funcione: alice y bob comparten
departamento (se ven las notas `department` mutuamente pero no las `private`), carol
está aislada, y admin lo ve todo por RBAC.

Los secretos TOTP se generan aleatorios en cada siembra y se vuelcan a
`server/data/.seed-output.json` **solo para que la clase pueda generar códigos sin
un teléfono**. En producción esto sería una brecha completa del segundo factor.
