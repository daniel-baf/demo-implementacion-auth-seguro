# 03 — Flujos de autenticación

Todos los endpoints viven bajo el prefijo `/auth` (`server/src/routes/auth.js`).

## Los cuatro tipos de token

Este es el concepto central del diseño. El sistema emite **cuatro cosas distintas**
que a simple vista parecen "un token", y confundirlas es el error clásico.

```mermaid
graph TB
    subgraph "JWT firmados con JWT_SECRET"
        AT["Access token<br/>5 min<br/>claims: sub, username, role, department, sid<br/>sin claim purpose"]
        ET["Enroll token<br/>10 min<br/>purpose: enroll<br/>solo sirve para enrolar MFA"]
        MT["MFA ticket<br/>2 min<br/>purpose: mfa<br/>solo sirve para el paso 2 del login"]
        RT["Reset token<br/>5 min<br/>purpose: reset<br/>solo sirve para cambiar la contraseña"]
    end

    subgraph "Opaco, aleatorio"
        RF["Refresh token<br/>7 días<br/>48 bytes aleatorios base64url<br/>solo su SHA-256 vive en la BD"]
    end

    AT -->|"da acceso a"| API["/notes, /admin, /auth/me"]
    ET -->|"da acceso a"| ENR["/auth/mfa/*, /auth/webauthn/register-*"]
    MT -->|"da acceso a"| LOG["/auth/login/totp, /auth/login/webauthn-*"]
    RT -->|"da acceso a"| RES["/auth/recover/reset"]
    RF -->|"da acceso a"| REF["/auth/refresh"]

    style AT fill:#9cf
    style RF fill:#fc9
```

El guardián `authenticate` (`server/src/plugins/auth.js`) rechaza explícitamente
cualquier token que traiga un claim `purpose`:

```js
if (request.user.purpose) {
  return reply.code(401).send({ error: 'token is not an access token' });
}
```

Sin esa línea, un `mfaTicket` — que se obtiene **solo con la contraseña**, sin
segundo factor — serviría como token de acceso y el MFA sería decorativo. El smoke
test lo verifica: `check('mfaTicket cannot be used as access token', … === 401)`.

## Registro

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuario
    participant W as SPA React
    participant A as "POST /auth/register"
    participant DB as SQLite

    U->>W: usuario, contraseña, departamento,<br/>pregunta y respuesta de seguridad
    W->>A: JSON

    A->>A: "USERNAME_RE: 3-32 chars [a-zA-Z0-9_.-]"
    alt no cumple
        A-->>W: 422 username inválido
    end

    A->>A: "checkPasswordPolicy()"
    alt política incumplida
        A-->>W: 422 + lista COMPLETA de violaciones
    end

    A->>A: "¿pregunta y respuesta presentes?"
    alt faltan
        A-->>W: 422
    end

    A->>A: "hashSecret(password) → scrypt"
    A->>A: "hashSecret(normalizeSecurityAnswer(answer))"
    A->>DB: INSERT INTO users
    alt username duplicado
        DB-->>A: SQLITE_CONSTRAINT
        A-->>W: 409 username already taken
    end

    A->>A: "firma enrollToken, purpose=enroll, 10 min"
    A-->>W: 201 { enrollToken, username }
    W->>U: redirige a /enrolar
```

Dos detalles deliberados:

- **La política de contraseñas se valida en el servidor, no en el cliente.** El
  frontend puede validar por comodidad, pero el `422` viene de
  `checkPasswordPolicy()` en `server/src/services/passwords.js`. La validación de
  cliente es UX; la de servidor es seguridad.
- **Se devuelven todas las violaciones a la vez**, no la primera. Un `errors[]` con
  "faltan 10 caracteres, falta número, falta símbolo" evita el ciclo de
  prueba-y-error frustrante que empuja a la gente hacia contraseñas peores.

La política actual: mínimo 10 caracteres, al menos una letra, un número y un
carácter especial. Es una política de composición clásica; NIST SP 800-63B hoy
recomienda priorizar **longitud** y comprobación contra listas de contraseñas
filtradas por encima de reglas de composición. Se mantiene aquí porque es la que
los alumnos reconocen y porque hace el `422` de la demo evidente.

Al registrarse el usuario **todavía no tiene acceso a nada**: `mfa_enrolled_at` es
`NULL` y lo único que recibe es un `enrollToken`.

## Login en dos pasos

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuario
    participant W as SPA
    participant L as "POST /auth/login"
    participant M as "POST /auth/login/totp o webauthn-verify"
    participant DB as SQLite

    Note over U,DB: PASO 1 — algo que sabes

    U->>W: usuario + contraseña
    W->>L: { username, password }
    L->>DB: SELECT * FROM users WHERE username = ?
    alt usuario inexistente o contraseña incorrecta
        L-->>W: 401 invalid credentials
    end

    alt mfa_enrolled_at IS NULL
        L-->>W: 403 { needsEnrollment: true, enrollToken }
        W->>U: redirige a /enrolar para terminar
    end

    L->>L: "firma mfaTicket, purpose=mfa, 2 min"
    L-->>W: 200 { mfaTicket, mfaType }
    Note over W: NO hay accessToken todavía.<br/>El ticket no abre ninguna puerta.

    Note over U,DB: PASO 2 — algo que tienes / eres

    W->>U: pide código TOTP o lanza biometría
    U->>W: segundo factor
    W->>M: { ticket, code } o { ticket, response }
    M->>M: "verifyPurposeToken(ticket, 'mfa')"
    alt ticket inválido o caducado
        M-->>W: 401 invalid or expired MFA ticket
    end
    M->>M: "verifica el segundo factor"
    alt factor incorrecto
        M-->>W: 401
    end

    M->>DB: "createSession() → sid + refreshToken"
    M->>M: "firma accessToken con claim sid, 5 min"
    M-->>W: 200 { accessToken, refreshToken }
    W->>W: "guarda tokens y llama a /auth/me"
    W->>U: /notas
```

### Por qué dos pasos y no un formulario único

Un formulario que pide usuario, contraseña y código a la vez es más cómodo, pero:

- el servidor tendría que decidir **antes** de validar la contraseña si el usuario
  usa TOTP o WebAuthn, lo que filtra información sobre cuentas que no existen;
- con WebAuthn no hay "código que escribir": el navegador necesita primero las
  opciones de autenticación (que dependen de las credenciales registradas de ese
  usuario), y para pedirlas hay que haber probado ya la contraseña.

El `mfaTicket` es exactamente eso: la prueba, con vida de 2 minutos, de que el
primer factor ya se superó — y nada más.

## Refresh y logout

```mermaid
sequenceDiagram
    autonumber
    participant W as SPA "api.js"
    participant API as "cualquier endpoint protegido"
    participant R as "POST /auth/refresh"

    W->>API: request con accessToken
    alt 401 y hay refreshToken
        W->>W: "deduplica: una sola llamada de refresh en vuelo"
        W->>R: { refreshToken }
        alt refresh válido
            R-->>W: 200 { accessToken nuevo, refreshToken NUEVO }
            W->>W: saveTokens()
            W->>API: reintenta la request original
            API-->>W: 200
        else refresh revocado, expirado o ya rotado
            R-->>W: 401
            W->>W: clearSession()
            W->>W: "window.location = /login?revoked=1"
        end
    end
```

La deduplicación importa: si la página dispara cinco peticiones en paralelo y todas
reciben `401`, sin la variable `refreshing` habría cinco rotaciones concurrentes y
cuatro de ellas invalidarían el token de las otras. En `web/src/api.js`:

```js
refreshing = refreshing || doRefresh().finally(() => (refreshing = null));
```

`POST /auth/logout` marca la sesión como revocada por su hash de refresh. Es
**idempotente y no autenticado**: solo quien tiene el refresh token puede cerrar esa
sesión, y llamarlo dos veces no falla.

## Mapa completo de endpoints

| Método | Ruta | Autorización | Devuelve |
|---|---|---|---|
| `GET` | `/health` | pública | `{ ok: true }` |
| `POST` | `/auth/register` | pública | `201 { enrollToken }` |
| `POST` | `/auth/mfa/totp/enroll` | enrollToken | `{ secret, otpauthUrl, qrDataUrl }` |
| `POST` | `/auth/mfa/totp/verify` | enrollToken | `{ enrolled: true }` |
| `POST` | `/auth/webauthn/register-options` | enrollToken | opciones WebAuthn |
| `POST` | `/auth/webauthn/register-verify` | enrollToken | `{ enrolled: true }` |
| `POST` | `/auth/login` | pública | `{ mfaTicket, mfaType }` |
| `POST` | `/auth/login/totp` | mfaTicket | `{ accessToken, refreshToken }` |
| `POST` | `/auth/login/webauthn-options` | mfaTicket | opciones WebAuthn |
| `POST` | `/auth/login/webauthn-verify` | mfaTicket | `{ accessToken, refreshToken }` |
| `POST` | `/auth/refresh` | refreshToken | par de tokens nuevo |
| `POST` | `/auth/logout` | refreshToken | `{ ok: true }` |
| `GET` | `/auth/me` | accessToken | `{ user }` |
| `POST` | `/auth/recover/question` | pública ⚠️ | `{ question }` |
| `POST` | `/auth/recover/verify` | pública ⚠️ | `{ resetToken }` |
| `POST` | `/auth/recover/reset` | resetToken | `{ ok, sessionsRevoked }` |
| `GET` | `/notes` | accessToken | notas filtradas por ABAC |
| `POST` | `/notes` | accessToken | `201 { note }` |
| `GET` | `/notes/:id` | accessToken + ABAC | `{ note }` o `403` |
| `DELETE` | `/notes/:id` | accessToken + ABAC | `{ deleted }` o `403` |
| `GET` | `/admin/users` | accessToken + rol admin | usuarios + sesiones activas |
| `GET` | `/admin/sessions` | accessToken + rol admin | todas las sesiones |
| `POST` | `/admin/sessions/:id/revoke` | accessToken + rol admin | `{ revoked: true }` |
| `POST` | `/admin/users/:id/revoke-all` | accessToken + rol admin | `{ revoked: n }` |

Las rutas marcadas con ⚠️ son el anti-patrón documentado en
[07 — Recuperación y preguntas de seguridad](./07-recuperacion-y-preguntas-de-seguridad.md).

## Hashing de contraseñas

```mermaid
graph LR
    P["contraseña en claro"] --> S["salt aleatorio<br/>16 bytes"]
    S --> K["scryptSync(password, salt, 64, N=16384)"]
    K --> F["scrypt:{salt_hex}:{hash_hex}"]
    F --> DB[("users.password_hash")]

    V["intento de login"] --> K2["scryptSync con el MISMO salt"]
    DB --> K2
    K2 --> C["timingSafeEqual()"]
    C --> R{"¿coincide?"}

    style K fill:#dfd
    style C fill:#dfd
```

- **scrypt**, de `node:crypto`, sin dependencias nativas extra. Es una KDF con coste
  de memoria, aprobada por NIST, diseñada para que las GPU no la aceleren fácilmente.
- **Sal aleatoria por valor**: dos usuarios con la misma contraseña producen hashes
  distintos. Hay un test que lo comprueba.
- **`timingSafeEqual`**: la comparación tarda lo mismo acierte o falle, para no
  filtrar información por canal temporal.
- **Recomendación de producción: argon2id.** Aquí se eligió scrypt por no tener que
  compilar una dependencia nativa adicional en el contenedor. Está anotado en el
  propio código fuente.
