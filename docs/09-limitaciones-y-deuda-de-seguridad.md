# 09 — Limitaciones y deuda de seguridad

Inventario honesto de lo que esta demo **no** hace. Algunas ausencias son
simplificaciones conscientes para que quepa en una clase; otras son anti-patrones
puestos a propósito para atacarlos en vivo. Todas están aquí para que nadie copie
este código a producción creyendo que está completo.

> [!IMPORTANT]
> Este documento es el más útil de todo el repositorio para un ejercicio de
> seguridad. Recorrerlo endpoint por endpoint contra el código es la mejor práctica
> de revisión que ofrece esta app.

## Mapa de la superficie de ataque

```mermaid
graph TB
    subgraph CRIT["🔴 Crítico si esto fuera producción"]
        C1["Sin rate limiting en ningún endpoint"]
        C2["Preguntas de seguridad como<br/>recuperación de un solo factor"]
        C3["JWT_SECRET con valor por defecto conocido"]
        C4["Sin HTTPS en la composición local"]
        C5["Secretos TOTP en claro en la BD<br/>y exportados a JSON en la siembra"]
    end

    subgraph ALTO["🟠 Alto"]
        A1["Tokens en localStorage → XSS los roba"]
        A2["Sin detección de reutilización<br/>de refresh tokens"]
        A3["Enumeración de usuarios<br/>por código y por tiempo"]
        A4["Sin registro de auditoría"]
        A5["enrollToken entregado tras<br/>un reset por canal débil"]
    end

    subgraph MEDIO["🟡 Medio"]
        M1["Sin anti-replay del código TOTP"]
        M2["mfaTicket reutilizable en sus 2 min"]
        M3["Un solo autenticador por cuenta,<br/>sin códigos de respaldo"]
        M4["Cabeceras de seguridad ausentes<br/>en nginx"]
        M5["Atributos del JWT desfasados<br/>hasta 5 minutos"]
    end

    subgraph BAJO["🟢 Bajo / deuda operativa"]
        B1["Respuestas 403 que explican la política"]
        B2["Sin limpieza de sesiones<br/>y challenges caducados"]
        B3["Sin paginación en listados"]
        B4["scrypt en vez de argon2id"]
    end

    style CRIT fill:#fdd
    style ALTO fill:#fed
    style MEDIO fill:#ffd
    style BAJO fill:#efe
```

## 🔴 Críticos

### 1. Sin rate limiting en absoluto

No hay `@fastify/rate-limit` ni equivalente. Ningún endpoint limita intentos.

```mermaid
graph LR
    A["Atacante"] --> L["POST /auth/login<br/>ilimitado"]
    A --> T["POST /auth/login/totp<br/>10^6 combinaciones,<br/>ilimitado"]
    A --> R["POST /auth/recover/verify<br/>diccionario, ilimitado"]

    L --> P1["fuerza bruta de contraseñas"]
    T --> P2["fuerza bruta del segundo factor"]
    R --> P3["fuerza bruta de la respuesta"]

    style P1 fill:#fdd
    style P2 fill:#fdd
    style P3 fill:#fdd
```

El caso más grave es el segundo factor: **un TOTP son seis dígitos, un millón de
combinaciones**. Sin límite de intentos y con una ventana de 30 segundos, la fuerza
bruta distribuida es perfectamente viable. Todo el valor del MFA depende de que
existan límites de intentos, y aquí no los hay.

**Arreglo mínimo**: `@fastify/rate-limit` global, más un contador de fallos por
cuenta con bloqueo temporal en `/login`, `/login/totp` y `/recover/verify`.

### 2. Preguntas de seguridad

Anti-patrón deliberado, documentado por completo en
[07 — Recuperación y preguntas de seguridad](./07-recuperacion-y-preguntas-de-seguridad.md).
Prohibido explícitamente por NIST SP 800-63B §5.1.1.2.

### 3. `JWT_SECRET` con valor por defecto

```js
jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me-in-prod',
```

Un despliegue que arranque sin definir `JWT_SECRET` usa una cadena pública que está
en este repositorio. **Cualquiera podría firmar un token con `role: 'admin'`.**

`docker-compose.yml` tiene un fallback equivalente
(`local-demo-secret-change-me`), y el workflow de CI usa
`ci-test-secret-not-real` — correcto para CI, letal si se replicara fuera.

**Arreglo**: fallar el arranque si `NODE_ENV === 'production'` y `JWT_SECRET` no
está definido. Un servicio que no puede arrancar es mejor que uno que arranca
inseguro en silencio.

### 4. Sin HTTPS

La composición local sirve HTTP en claro. En esa situación, un atacante en la red
ve tokens y contraseñas en tránsito. WebAuthn tolera `localhost` como excepción de
la especificación, pero en cualquier otro dominio exige HTTPS y sencillamente no
funcionará sin él.

**Arreglo en producción**: TLS terminado en el proxy, HSTS, redirección 301 de HTTP
a HTTPS.

### 5. Secretos TOTP en claro y exportados

- `users.totp_secret` se guarda sin cifrar. Una filtración de la base de datos
  compromete el segundo factor de todos los usuarios.
- `server/src/scripts/seed.js` vuelca contraseñas, secretos TOTP y respuestas de seguridad a
  `server/data/.seed-output.json`. Está anotado en el código como algo que **nunca**
  debe hacerse fuera de la demo, y es lo que permite a `show-credentials.js` y
  `totp-code.js` funcionar en clase sin un teléfono.

**Arreglo**: cifrar `totp_secret` con una clave gestionada fuera de la base (KMS,
variable de entorno separada), y eliminar por completo la exportación.

## 🟠 Altos

### 6. Tokens en `localStorage`

```mermaid
graph TB
    subgraph "Diseño actual: localStorage + cabecera Bearer"
        L1["✅ Inmune a CSRF<br/>el navegador no envía la cabecera solo"]
        L2["❌ Vulnerable a XSS<br/>cualquier script lee localStorage"]
        L3["✅ Simple de razonar en clase"]
    end

    subgraph "Alternativa: cookie httpOnly + SameSite"
        C1["✅ Inmune a XSS<br/>JavaScript no puede leerla"]
        C2["❌ Requiere defensa CSRF<br/>token o SameSite=Strict"]
        C3["❌ Más piezas móviles"]
    end

    style L2 fill:#fdd
    style C1 fill:#dfd
```

No es un descuido, es un intercambio: se eligió el vector de XSS sobre el de CSRF
por simplicidad didáctica. La recomendación real es **cookie `httpOnly` + `Secure` +
`SameSite=Strict` para el refresh token**, con el access token en memoria, más
`Content-Security-Policy` estricta.

Con `localStorage`, cualquier XSS —una dependencia comprometida, una biblioteca de
terceros— exfiltra la sesión completa.

### 7. Sin detección de reutilización de refresh tokens

La rotación funciona: reproducir un token viejo devuelve `401`. Pero eso es todo.

```mermaid
sequenceDiagram
    participant V as Víctima
    participant S as Servidor
    participant A as Atacante

    Note over A: roba R1
    A->>S: refresh R1
    S-->>A: R2 + accessToken
    Note over S: R1 muere, la sesión sigue viva<br/>ahora en manos del atacante

    V->>S: refresh R1 (el que tenía)
    S-->>V: 401
    Note over S,V: ⚠️ El servidor SABE que hubo replay<br/>y no hace nada al respecto.<br/>La víctima cree que caducó.
```

La práctica recomendada (RFC 9700, *OAuth 2.0 Security Best Current Practice*) es
tratar el replay de un refresh ya rotado como **prueba de compromiso** y revocar toda
la familia de sesiones, notificando al usuario.

**Arreglo**: guardar el hash del token anterior; si llega uno que coincide con un
hash ya rotado, ejecutar `revokeAllUserSessions()` y alertar.

### 8. Enumeración de usuarios

Dos oráculos distintos:

| Vector | Dónde | Detalle |
|---|---|---|
| **Por código de estado** | `POST /auth/recover/question` | `404` si el usuario no existe, `200` si existe |
| **Por tiempo** | `POST /auth/login` | `if (!user \|\| !verifySecret(...))` cortocircuita: si el usuario no existe, `scrypt` **no se ejecuta** y la respuesta vuelve en microsegundos; si existe, tarda las decenas de milisegundos del KDF |

El segundo es sutil y muy real: `timingSafeEqual` protege la comparación de hashes,
pero no compensa la ausencia total del cálculo.

**Arreglo**: responder siempre lo mismo (`200` genérico en recovery), y ejecutar un
`scrypt` contra un hash señuelo cuando el usuario no existe, para igualar el tiempo.

### 9. Sin registro de auditoría

No existe tabla de auditoría. No queda rastro de quién revocó qué sesión, cuándo se
reseteó una contraseña, ni cuántos intentos de login fallidos hubo. El panel admin
muestra el estado presente, no el histórico de acciones.

En un sistema real, revocaciones, resets, cambios de rol y enrolamientos de MFA son
eventos que deben registrarse de forma inmutable.

### 10. `enrollToken` entregado tras un reset por canal débil

Analizado en detalle en [07](./07-recuperacion-y-preguntas-de-seguridad.md#es-esto-un-bypass-de-mfa-en-esta-app-concreta):
`POST /auth/login` responde `403 { needsEnrollment: true, enrollToken }` a cualquiera
que presente la contraseña correcta de una cuenta sin MFA enrolado. Combinado con la
recuperación por pregunta de seguridad, da toma de control total de cuentas que se
registraron y nunca terminaron el enrolamiento.

**Arreglo**: caducar las cuentas que no completan el enrolamiento, y no reanudar el
enrolamiento tras un reset de contraseña sin verificación adicional.

## 🟡 Medios

### 11. Sin anti-replay del código TOTP

Un código válido puede usarse más de una vez dentro de su ventana de validez. Un
atacante que lo observe (hombro, phishing, malware) dispone de la ventana restante.

**Arreglo**: guardar `(user_id, código)` usados hasta que caduque la ventana y
rechazar repeticiones.

### 12. El `mfaTicket` no es de un solo uso

Es un JWT firmado con `purpose: 'mfa'` y 2 minutos de vida, sin registro en base de
datos. Durante esos 2 minutos puede canjearse las veces que haga falta. No es
explotable por sí mismo —hay que superar el segundo factor igualmente— pero un
ticket de un solo uso es estrictamente mejor.

### 13. Un solo autenticador por cuenta

`users.mfa_type` es un único valor, y `enrollGuard` devuelve `409` en cuanto
`mfa_enrolled_at` está fijado. Consecuencias:

- no se puede registrar una segunda llave de seguridad como respaldo;
- no hay códigos de recuperación;
- **perder el dispositivo es perder la cuenta**, salvo pasando por la puerta trasera
  de las preguntas de seguridad, que es justo la que no debería existir.

Ese círculo vicioso es, en sí mismo, una lección: los sistemas acaban tolerando
recuperaciones débiles porque no ofrecieron respaldos fuertes.

### 14. Sin cabeceras de seguridad

`web/nginx.conf` no emite `Content-Security-Policy`, `Strict-Transport-Security`,
`X-Content-Type-Options`, `X-Frame-Options` ni `Referrer-Policy`. En el backend
tampoco hay equivalente a `helmet`.

Una CSP estricta es especialmente relevante dado el punto 6: es la principal
mitigación del riesgo de XSS que se aceptó al guardar los tokens en `localStorage`.

### 15. Atributos del JWT desfasados hasta 5 minutos

`role` y `department` viajan en el payload firmado y solo se refrescan al emitir un
token nuevo. Cambiar el rol de un usuario no surte efecto hasta el siguiente
refresh. La revocación sí es inmediata; el cambio de atributos no. Explicado con
diagrama en [05](./05-autorizacion-rbac-abac.md#un-matiz-importante-los-atributos-viven-en-el-jwt).

**Arreglo trivial**: llamar a `revokeAllUserSessions()` al modificar los atributos de
un usuario. La función ya existe.

## 🟢 Bajos y deuda operativa

| # | Asunto | Comentario |
|---|---|---|
| 16 | Los `403` explican la política (`"ABAC: not owner, not same department…"`) | Pedagógico aquí; en producción, regalar el modelo de autorización al atacante |
| 17 | Sin limpieza de filas caducadas | `sessions` y `challenges` crecen indefinidamente; falta una tarea periódica |
| 18 | Sin paginación | `/admin/sessions` y `/notes` devuelven todo |
| 19 | scrypt en lugar de argon2id | Aceptable, no óptimo; ver [08](./08-stack-tecnologico.md) |
| 20 | Política de contraseñas por composición | NIST hoy prioriza longitud y contraste contra listas de contraseñas filtradas (HIBP) sobre las reglas de "una mayúscula y un símbolo" |
| 21 | Sin verificación de identidad ni canal de notificación | No hay correo: nada avisa al usuario de un reset o un login nuevo |
| 22 | El `<Protected>` del frontend es solo UX | Editando `localStorage` se ve la carcasa de `/admin`; toda petición devuelve `403`. Correcto, pero conviene decirlo |
| 23 | Sin CAPTCHA ni prueba de trabajo | Complemento natural del rate limiting |
| 24 | Esquema sin migraciones | `CREATE TABLE IF NOT EXISTS`; la demo se resetea borrando `server/data/` |

## Lo que sí está bien resuelto

Para no dejar la impresión equivocada — estas decisiones son correctas y merecen
señalarse:

```mermaid
graph LR
    subgraph "✅ Correcto"
        G1["Toda consulta parametrizada<br/>→ sin inyección SQL"]
        G2["Contraseñas y respuestas<br/>con scrypt + sal por valor"]
        G3["timingSafeEqual en la comparación"]
        G4["Tokens de propósito acotado,<br/>rechazados como access token"]
        G5["MFA obligatorio: sin enrolar,<br/>no hay acceso"]
        G6["Refresh opaco, solo su SHA-256<br/>en la base de datos"]
        G7["Rotación de refresh en cada uso"]
        G8["Revocación inmediata vía sid"]
        G9["Reset de contraseña revoca<br/>todas las sesiones"]
        G10["Challenges WebAuthn:<br/>un solo uso y con expiración"]
        G11["Política de contraseñas<br/>validada en servidor"]
        G12["ABAC en la cláusula WHERE,<br/>no filtrando en memoria"]
        G13["Guardián por grupo de rutas<br/>→ seguro por omisión"]
        G14["userVerification: required<br/>en WebAuthn"]
        G15["Contador anti-clonado<br/>actualizado"]
    end
    style G1 fill:#dfd
    style G5 fill:#dfd
    style G8 fill:#dfd
    style G13 fill:#dfd
```

## Qué haría falta para producción

```mermaid
graph TB
    D["Demo actual"] --> P1["1. Rate limiting + bloqueo por cuenta"]
    P1 --> P2["2. Eliminar preguntas de seguridad<br/>→ códigos de respaldo + correo verificado"]
    P2 --> P3["3. JWT_SECRET obligatorio<br/>fallar el arranque si falta"]
    P3 --> P4["4. HTTPS + HSTS + CSP<br/>y cabeceras de seguridad"]
    P4 --> P5["5. Refresh en cookie httpOnly<br/>+ detección de reutilización"]
    P5 --> P6["6. Registro de auditoría inmutable"]
    P6 --> P7["7. Varios autenticadores<br/>+ códigos de respaldo"]
    P7 --> P8["8. Cifrar los secretos TOTP<br/>anti-replay de códigos"]
    P8 --> P9["9. Respuestas uniformes<br/>contra enumeración"]
    P9 --> P10["10. argon2id + comprobación HIBP"]
    P10 --> PR["Sistema desplegable"]

    style D fill:#fdd
    style PR fill:#dfd
```

El orden no es arbitrario: es aproximadamente el de relación entre riesgo mitigado y
esfuerzo. Los tres primeros son horas de trabajo y eliminan los vectores más graves.
