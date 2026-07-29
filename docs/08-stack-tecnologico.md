# 08 — Stack tecnológico

## El stack de un vistazo

```mermaid
graph TB
    subgraph FE["Frontend"]
        R["React 19"]
        V["Vite 8"]
        MUI["MUI 9<br/>tema neobrutalista"]
        RR["React Router 7"]
        SWB["@simplewebauthn/browser 13"]
    end

    subgraph BE["Backend"]
        F["Fastify 5"]
        FJ["@fastify/jwt 10"]
        FC["@fastify/cors 11"]
        FP["fastify-plugin 6"]
        SWS["@simplewebauthn/server 13"]
        OT["otplib 13"]
        QR["qrcode 1.5"]
    end

    subgraph DATA["Datos"]
        SQ["better-sqlite3 13<br/>SQLite en modo WAL"]
    end

    subgraph CRYPTO["Criptografía — sin dependencias"]
        NC["node:crypto<br/>scrypt, randomBytes,<br/>randomUUID, timingSafeEqual,<br/>createHash"]
    end

    subgraph INFRA["Infraestructura"]
        D["Docker + Compose"]
        N["nginx:alpine"]
        NODE["Node 22"]
        GH["GitHub Actions"]
        NT["node:test"]
    end

    FE --> BE --> DATA
    BE --> CRYPTO
    INFRA -.-> FE
    INFRA -.-> BE

    style CRYPTO fill:#dfd
```

## Decisiones y sus alternativas

### Fastify en lugar de Express

| | Fastify 5 | Express 5 |
|---|---|---|
| Validación de esquemas | integrada, con JSON Schema | requiere librería externa |
| Sistema de plugins | encapsulación por ámbito | middlewares globales |
| Rendimiento | notablemente superior en benchmarks | menor |
| Ecosistema | menor | el mayor de Node |

La razón real de la elección es la **encapsulación de plugins**. Permite escribir en
`routes/admin.js`:

```js
app.addHook('preHandler', app.authenticate);
app.addHook('preHandler', app.requireAdmin);
```

y que eso proteja **todas** las rutas de ese fichero, presentes y futuras, sin
afectar al resto de la app. En Express el equivalente es más frágil: los middlewares
son globales por orden de registro, y olvidar aplicarlo en un endpoint nuevo es el
fallo de autorización más común que existe. Aquí el patrón es *seguro por omisión*.

`fastify-plugin` se usa en `plugins/auth.js` precisamente para lo contrario: romper
la encapsulación a propósito, de modo que los decoradores `authenticate` y
`requireAdmin` sean visibles desde toda la aplicación.

### SQLite con better-sqlite3 en lugar de PostgreSQL

| | SQLite + better-sqlite3 | PostgreSQL |
|---|---|---|
| Despliegue | un fichero, cero servicios | un contenedor más |
| API | **síncrona** — sin `await` en cada consulta | asíncrona |
| Concurrencia de escritura | un escritor a la vez | MVCC completo |
| Escala | un proceso | horizontal |

Para una demo de aula, la API síncrona es el argumento decisivo: el código de las
rutas queda legible y el foco se mantiene en la lógica de seguridad, no en promesas.

```js
const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(payload.sub);
```

El modo **WAL** permite lecturas concurrentes con una escritura en curso, suficiente
para la carga de una clase. `foreign_keys = ON` no viene activado por defecto en
SQLite y hay que pedirlo explícitamente — de ahí el `ON DELETE CASCADE` funcional.

> **Coste de esta elección**: `better-sqlite3` v13 no publica binarios
> precompilados, así que `npm ci` invoca `node-gyp` y necesita `python3`, `make` y
> `g++`. En el host suele pasar desapercibido; en `node:22-slim` falla. Por eso el
> `server/Dockerfile` tiene una etapa `deps` con el toolchain instalado.

### Consultas parametrizadas siempre

Cada consulta del proyecto usa `?` con `.run()` / `.get()` / `.all()`. Nunca hay
interpolación de cadenas en SQL. Eso elimina la inyección SQL por construcción: el
motor recibe la sentencia y los valores por canales separados, así que un valor
nunca puede convertirse en sintaxis.

### scrypt de `node:crypto` en lugar de argon2 o bcrypt

| | scrypt | argon2id | bcrypt |
|---|---|---|---|
| Dependencia | **ninguna**, viene en Node | nativa | nativa |
| Coste de memoria | sí | sí, ajustable | no |
| Recomendación actual | aceptable | **preferida** | aceptable |
| Límite de longitud | no | no | 72 bytes ⚠️ |

`argon2id` es la recomendación de OWASP y del Password Hashing Competition. Aquí se
eligió `scrypt` para evitar una segunda dependencia nativa en el contenedor (ya
había que compilar `better-sqlite3`). Está anotado en el propio código:

```js
// scrypt from node:crypto — NIST-approved KDF, zero native deps.
// (Production recommendation: argon2id. scrypt chosen here for deploy simplicity.)
```

Nótese también el límite de bcrypt: trunca silenciosamente a 72 bytes. Es una razón
concreta y poco conocida para no elegirlo hoy.

### @simplewebauthn en lugar de implementar WebAuthn a mano

WebAuthn implica CBOR, COSE, verificación de attestation, parseo de authenticator
data y comprobación de contadores. Implementarlo a mano en una demo sería a la vez
irresponsable y didácticamente inútil.

`@simplewebauthn` v13 (servidor y navegador, versiones alineadas) hace ese trabajo.
La lección de seguridad que sí importa está en las opciones que la app le pasa:

```js
authenticatorSelection: {
  authenticatorAttachment: 'platform',   // biometría del propio dispositivo
  residentKey: 'preferred',              // passkey descubrible si se puede
  userVerification: 'required',          // exige huella/PIN, no un simple toque
}
```

y en `expectedOrigin` / `expectedRPID`, que son **el ancla anti-phishing**. Ver
[04 — MFA](./04-mfa.md).

### otplib para TOTP

`otplib` v13 es una reescritura completa que **eliminó la API `authenticator`** de
v12. El código de este repo usa la API nueva:

```js
import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
```

Es una trampa fácil de pisar: casi todos los tutoriales de internet siguen mostrando
`authenticator.generateSecret()`, que en v13 lanza un error de importación. Además
`verify` es ahora **asíncrona** y devuelve `{ valid }`, no un booleano.

El smoke test implementa TOTP a mano (HMAC-SHA1 + truncamiento dinámico, ~20 líneas)
para no depender de la librería que está probando, y de paso demostrar que el
algoritmo no tiene misterio.

### JWT en lugar de sesiones de servidor clásicas

Honestamente: **para esta app, las sesiones clásicas habrían sido más simples y
igual de seguras**. Se eligió JWT porque el objetivo pedagógico es precisamente
enseñar el ciclo de vida de un JWT y el problema de la revocación.

Y el resultado ilustra la lección: para hacer revocable un JWT hubo que añadir una
tabla de sesiones y una lectura de base de datos por petición, es decir, **reinventar
buena parte de la sesión de servidor** encima del token. Ver
[06 — Ciclo de vida del JWT](./06-ciclo-de-vida-del-jwt.md).

`@fastify/jwt` con HS256 (secreto simétrico) basta para un servicio único. Con varios
servicios verificando tokens, lo correcto sería RS256/EdDSA con clave pública, para
que verificar no implique poder firmar.

### React + Vite + MUI

- **Vite** compila el bundle e **inlinea `VITE_API_URL` en tiempo de build**, no de
  ejecución. Es la fuente de confusión más habitual al desplegar: cambiar la URL de
  la API exige reconstruir la imagen.
- **MUI 9** con un tema neobrutalista propio (`web/src/theme.js`): bordes gruesos,
  sombras duras, alto contraste. La estética es deliberadamente ruidosa para que en
  un proyector se vea qué está pasando.
- **React Router 7** con un componente `<Protected>` que es **solo UX**: comprueba
  `localStorage` para no mostrar pantallas que van a fallar. No es un control de
  seguridad y el documento [05](./05-autorizacion-rbac-abac.md) lo señala.

### `node:test` en lugar de Jest o Vitest

El runner nativo de Node cubre lo que hace falta (`describe`, `test`, `assert`) sin
una sola dependencia de desarrollo en el backend.

> **Gotcha detectado en este proyecto**: en Node 24, `node --test test/` (pasando el
> directorio) falla con un error críptico aunque los ficheros pasen individualmente.
> Por eso el script usa un glob explícito:
> ```json
> "test": "node --test 'test/*.test.js'"
> ```

## Resumen de versiones

| Componente | Versión | Papel |
|---|---|---|
| Node | 22 (imágenes) | runtime |
| Fastify | ^5.10.0 | servidor HTTP |
| @fastify/jwt | ^10.2.1 | firma y verificación de JWT |
| @fastify/cors | ^11.3.0 | CORS para acceso directo a la API |
| fastify-plugin | ^6.0.0 | decoradores globales |
| better-sqlite3 | ^13.0.2 | driver SQLite síncrono |
| otplib | ^13.4.1 | TOTP RFC 6238 |
| qrcode | ^1.5.4 | QR de enrolamiento |
| @simplewebauthn/server | ^13.3.2 | WebAuthn, lado servidor |
| @simplewebauthn/browser | ^13.3.0 | WebAuthn, lado navegador |
| React | ^19.2.8 | UI |
| Vite | ^8.1.5 | build |
| MUI | ^9.2.0 | componentes |
| React Router | ^7.18.2 | enrutado SPA |
| nginx | alpine | estáticos + proxy inverso |

Las versiones de `@simplewebauthn/server` y `/browser` **deben ir alineadas en major**:
el formato de las opciones y las respuestas cambia entre versiones mayores.

## Lo que deliberadamente no se usó

| Descartado | Por qué |
|---|---|
| **Clerk / Auth0 / Supabase Auth** | Resuelven exactamente lo que la clase debe aprender a construir. Un proveedor gestionado esconde el MFA, la rotación y la revocación tras una llamada de SDK — que es lo correcto en producción y lo inútil para enseñar. |
| **TypeScript** | Un paso de compilación más entre el alumno y el código que quiere leer. |
| **ORM (Prisma, Drizzle)** | El SQL explícito es parte de la lección: se ve el filtrado ABAC en la cláusula `WHERE`. |
| **Redis para sesiones** | Un servicio más para un beneficio nulo a esta escala. |
| **Kubernetes** | `docker compose up --build`, un comando. |
