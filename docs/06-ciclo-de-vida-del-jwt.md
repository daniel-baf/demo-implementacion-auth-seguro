# 06 — Ciclo de vida del JWT

## El problema

Un JWT es **stateless por diseño**: el servidor verifica la firma y confía en el
contenido, sin consultar nada. Eso es lo que lo hace escalable, y es exactamente lo
que lo hace imposible de revocar.

```mermaid
graph LR
    subgraph "JWT puro"
        T1["El admin despide a un empleado"] --> T2["El empleado sigue teniendo<br/>un JWT válido"]
        T2 --> T3["Sigue entrando hasta que expire"]
        T3 --> T4["¿TTL corto? mala UX<br/>¿TTL largo? ventana de riesgo"]
    end
    style T4 fill:#fdd
```

La respuesta habitual es acortar el TTL, pero eso solo reduce la ventana; no la
cierra. Y con un TTL de 30 segundos el usuario legítimo pasa el día renovando.

## La solución de esta app: el claim `sid`

```mermaid
graph TB
    subgraph "Access token — JWT firmado"
        P["payload:<br/>sub, username, role, department,<br/>sid, iat, exp"]
    end

    subgraph "SQLite — tabla sessions"
        S["id = sid<br/>revoked_at<br/>expires_at"]
    end

    P -.->|"cada petición:<br/>SELECT ... WHERE id = sid"| S
    S -->|"revoked_at IS NULL<br/>Y expires_at >= ahora"| OK["✅ 200"]
    S -->|"cualquier otra cosa"| NO["❌ 401 session revoked or expired"]

    style S fill:#fc9
    style NO fill:#fdd
```

Cada access token lleva el identificador de su sesión, y `authenticate` verifica en
cada petición que esa sesión siga viva:

```js
if (!isSessionActive(request.user.sid)) {
  return reply.code(401).send({ error: 'session revoked or expired' });
}
```

Es un `SELECT` por clave primaria: una lectura indexada, del orden de microsegundos
en SQLite. **Ese es el precio explícito de la revocación en tiempo real**, y merece
la pena nombrarlo: el JWT deja de ser estrictamente stateless. Lo que se conserva es
que el *contenido* (rol, departamento) no requiere consulta; solo la vigencia.

Alternativas del mismo espectro de diseño:

| Enfoque | Latencia | Revocación | Nota |
|---|---|---|---|
| JWT puro | 0 lecturas | imposible hasta `exp` | escala mejor, no sirve aquí |
| **`sid` + tabla de sesiones** | 1 lectura indexada | **inmediata** | lo que hace esta app |
| Denylist de tokens revocados | 1 lectura, con TTL | inmediata | crece con las revocaciones, no con las sesiones |
| Sesiones en Redis | 1 lectura de red | inmediata | lo habitual a escala real |
| Sesiones de servidor clásicas | 1 lectura | inmediata | sin JWT; simple y muchas veces suficiente |

## Los dos tokens

```mermaid
graph TB
    subgraph AT["Access token"]
        A1["JWT firmado HS256"]
        A2["5 minutos"]
        A3["Viaja en cada petición<br/>Authorization: Bearer"]
        A4["Contiene rol y departamento"]
        A5["Verificable sin BD, salvo el sid"]
    end

    subgraph RT["Refresh token"]
        R1["48 bytes aleatorios, base64url<br/>opaco: no contiene nada"]
        R2["7 días"]
        R3["Viaja SOLO a /auth/refresh"]
        R4["En la BD solo su SHA-256"]
        R5["Rota en cada uso"]
    end

    style AT fill:#9cf
    style RT fill:#fc9
```

La asimetría es intencionada: el token que viaja constantemente es el de vida corta,
y el de vida larga se expone lo mínimo posible.

## Rotación de refresh tokens

```mermaid
sequenceDiagram
    autonumber
    participant C as Cliente
    participant S as "POST /auth/refresh"
    participant DB as sessions

    C->>S: refreshToken R1
    S->>DB: "SELECT WHERE refresh_token_hash = sha256(R1)"
    alt no existe, revocada o expirada
        DB-->>S: nada
        S-->>C: 401
    end
    S->>S: "genera R2 = randomBytes(48)"
    S->>DB: "UPDATE refresh_token_hash = sha256(R2)<br/>last_used_at = ahora"
    Note over DB: R1 deja de existir en la BD.<br/>Mismo sid, token nuevo.
    S->>S: "firma un accessToken nuevo con el MISMO sid"
    S-->>C: "{ accessToken, refreshToken: R2 }"

    Note over C,DB: Si alguien reproduce R1...
    C->>S: refreshToken R1 (replay)
    S->>DB: "SELECT WHERE hash = sha256(R1)"
    DB-->>S: sin coincidencias
    S-->>C: 401
```

Cada uso invalida el token anterior. Esto acota el daño de un refresh token robado:
en cuanto el legítimo o el atacante lo use, el otro queda fuera.

> **Lo que falta:** detección de reutilización. En la práctica recomendada
> (RFC 9700 / OAuth 2.0 Security BCP), reproducir un refresh token ya rotado es
> **prueba de robo**, y la respuesta correcta es revocar toda la familia de sesiones
> — no solo devolver `401`. Aquí el replay falla, pero la sesión legítima —que
> podría estar en manos del atacante— sigue viva. Ver
> [09](./09-limitaciones-y-deuda-de-seguridad.md).

## El momento estrella de la demo: revocación inmediata

```mermaid
sequenceDiagram
    autonumber
    participant B as bob
    participant API as API
    participant DB as sessions
    participant A as admin

    B->>API: "GET /notes con JWT válido"
    API->>DB: "isSessionActive(sid-bob)"
    DB-->>API: activa
    API-->>B: ✅ 200 con sus notas

    Note over A: El admin abre /admin,<br/>ve la sesión de bob en la lista

    A->>API: "POST /admin/sessions/{sid-bob}/revoke"
    API->>DB: "UPDATE sessions SET revoked_at = unixepoch()"
    DB-->>API: changes = 1
    API-->>A: "{ revoked: true }"

    Note over B: El JWT de bob NO ha expirado.<br/>Le quedan 4 minutos de validez<br/>y su firma sigue siendo correcta.

    B->>API: "GET /notes — siguiente petición"
    API->>API: "jwtVerify() ✅ la firma es válida"
    API->>DB: "isSessionActive(sid-bob)"
    DB-->>API: "revoked_at != NULL"
    API-->>B: ❌ 401 session revoked or expired

    B->>API: "api.js intenta POST /auth/refresh"
    API->>DB: "la sesión está revocada"
    API-->>B: ❌ 401
    B->>B: "clearSession()<br/>redirige a /login?revoked=1"
```

Lo que hay que señalar en clase: **el JWT de bob sigue siendo criptográficamente
válido**. La firma verifica, `exp` no ha pasado. Lo que ha cambiado es un `UPDATE`
de una fila en SQLite. Ese es todo el truco.

## Las cinco formas de morir de una sesión

```mermaid
stateDiagram-v2
    [*] --> Activa: "login con MFA correcto"

    Activa --> Revocada: "1. el admin revoca esta sesión<br/>POST /admin/sessions/:id/revoke"
    Activa --> Revocada: "2. el admin revoca TODAS las del usuario<br/>POST /admin/users/:id/revoke-all"
    Activa --> Revocada: "3. el usuario cierra sesión<br/>POST /auth/logout"
    Activa --> Revocada: "4. reset de contraseña<br/>revokeAllUserSessions()"
    Activa --> Expirada: "5. pasan 7 días<br/>expires_at"

    Revocada --> [*]
    Expirada --> [*]
```

El caso 4 merece atención: `POST /auth/recover/reset` **revoca todas las sesiones
activas** del usuario y devuelve cuántas eran. Es la respuesta correcta a un cambio
de contraseña: si el cambio se hace porque la contraseña estaba comprometida, dejar
sesiones vivas anularía el propósito del cambio. El smoke test lo verifica:
`check('old access token dead after reset (sessions revoked)', … === 401)`.

## El cliente frente al 401

```mermaid
graph TB
    R["apiFetch(path)"] --> RES{"status"}
    RES -->|"no es 401"| DONE["devuelve { status, data }"]
    RES -->|"401 y hay refreshToken"| REF["doRefresh()<br/>deduplicado con la variable 'refreshing'"]
    REF -->|"éxito"| RETRY["guarda tokens<br/>reintenta la petición original"]
    RETRY --> DONE
    REF -->|"falla"| KILL["clearSession()<br/>location = /login?revoked=1"]

    style KILL fill:#fdd
```

Un solo reintento, nunca un bucle: si el refresh también falla, la sesión está
muerta de verdad y hay que volver a autenticarse. La deduplicación evita que varias
peticiones concurrentes en `401` lancen rotaciones que se pisen entre sí.

El parámetro `?revoked=1` existe únicamente para que la pantalla de login pueda
mostrar *"tu sesión fue revocada"* en vivo durante la demo.

## Qué cubren los tests

`server/test/tokens.test.js` prueba la lógica de sesiones contra una base en
memoria, sin levantar HTTP:

- una sesión recién creada está activa;
- un `sid` desconocido no está activo;
- la rotación emite un token nuevo y mata el viejo;
- rotar un refresh token desconocido devuelve `null`;
- una sesión revocada queda inactiva de inmediato y no puede rotar;
- `revokeAllUserSessions()` mata todas las sesiones activas del usuario;
- los challenges son de un solo uso y expiran.

El smoke test añade la narrativa completa sobre HTTP real: revocación con `401`
inmediato pese a JWT válido, refresh muerto tras revocar, y replay de refresh
rotado rechazado.
