# 04 — MFA: TOTP y WebAuthn

## Los tres factores, y cuáles usa la app

```mermaid
graph TB
    subgraph "Algo que SABES"
        K["Contraseña<br/>scrypt + salt"]
    end
    subgraph "Algo que TIENES"
        H["Secreto TOTP<br/>en el teléfono<br/>RFC 6238"]
    end
    subgraph "Algo que ERES"
        B["Biometría del dispositivo<br/>WebAuthn / passkey<br/>huella, Face ID, Windows Hello"]
    end

    K --> MFA{"Autenticación<br/>multifactor"}
    H --> MFA
    B --> MFA
    MFA --> A["Acceso concedido"]

    style K fill:#fdd
    style H fill:#ffd
    style B fill:#dfd
```

La app exige **siempre dos factores**: contraseña + uno de los otros dos. La
elección se hace en el enrolamiento y queda fijada en `users.mfa_type`.

> El "algo que eres" de WebAuthn es una simplificación pedagógica útil pero
> imprecisa: técnicamente el factor de posesión es el **dispositivo con su clave
> privada**, y la biometría es lo que desbloquea esa clave localmente
> (`userVerification: 'required'`). La huella nunca viaja al servidor.

## Enrolamiento: el embudo obligatorio

Ninguna cuenta obtiene un token de acceso sin haber pasado por aquí.

```mermaid
stateDiagram-v2
    [*] --> Registrado: "POST /auth/register<br/>201 + enrollToken"

    Registrado --> ElijeFactor: "SPA /enrolar"
    note right of Registrado
        mfa_enrolled_at IS NULL
        Login devuelve 403 needsEnrollment
        con un enrollToken fresco
    end note

    ElijeFactor --> TOTP: "el usuario elige app autenticadora"
    ElijeFactor --> WebAuthn: "el navegador soporta<br/>platform authenticator"

    TOTP --> SecretoGenerado: "POST /mfa/totp/enroll<br/>secreto + QR"
    SecretoGenerado --> Enrolado: "POST /mfa/totp/verify<br/>código correcto"
    SecretoGenerado --> SecretoGenerado: "código incorrecto → 401"

    WebAuthn --> RetoPendiente: "POST /webauthn/register-options"
    RetoPendiente --> Enrolado: "POST /webauthn/register-verify<br/>attestation válida"

    Enrolado --> [*]: "mfa_enrolled_at = unixepoch()<br/>mfa_type fijado"

    note right of Enrolado
        enrollGuard devuelve 409
        a partir de aquí: no se puede
        re-enrolar con el mismo token
    end note
```

El guardián `enrollGuard()` hace tres comprobaciones en cada endpoint de
enrolamiento:

1. el `Bearer` es un JWT válido con `purpose === 'enroll'`;
2. el usuario del claim `sub` existe;
3. **`mfa_enrolled_at` sigue siendo `NULL`** — si no, `409 MFA already enrolled`.

Ese tercer punto es lo que impide que un `enrollToken` filtrado sirva para
sustituir el segundo factor de una cuenta ya protegida.

## TOTP — RFC 6238

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuario
    participant W as SPA
    participant S as Servidor
    participant DB as SQLite
    participant P as "App autenticadora"

    Note over U,P: Enrolamiento

    W->>S: "POST /auth/mfa/totp/enroll<br/>Bearer enrollToken"
    S->>S: "generateSecret() — base32 aleatorio"
    S->>DB: "UPDATE users SET totp_secret = ?"
    S->>S: "generateURI() → otpauth://totp/..."
    S->>S: "QRCode.toDataURL()"
    S-->>W: "{ secret, otpauthUrl, qrDataUrl }"
    W->>U: muestra el QR
    U->>P: escanea el QR
    Note over P: El secreto queda en el teléfono.<br/>A partir de aquí ambos lados<br/>lo comparten.

    P->>U: "código de 6 dígitos, ventana de 30 s"
    U->>W: teclea el código
    W->>S: "POST /auth/mfa/totp/verify { code }"
    S->>S: "verifyTotp(secret, token)"
    alt inválido
        S-->>W: 401 invalid TOTP code
    end
    S->>DB: "mfa_type='totp', mfa_enrolled_at=now"
    S-->>W: "{ enrolled: true }"
```

### Cómo funciona el código de 6 dígitos

```mermaid
graph LR
    T["tiempo Unix<br/>ahora"] --> C["contador =<br/>floor(t / 30)"]
    K["secreto compartido<br/>base32"] --> H["HMAC-SHA1(secreto, contador)"]
    C --> H
    H --> TR["truncamiento dinámico<br/>RFC 4226"]
    TR --> M["mod 10^6"]
    M --> D["6 dígitos"]

    style K fill:#fdd
```

Ambos lados calculan lo mismo de forma independiente: **no hay red entre el
teléfono y el servidor**. Por eso el TOTP funciona en avión, y por eso también su
seguridad depende de que el reloj de los dos lados esté sincronizado.

`scripts/smoke-test.mjs` reimplementa este algoritmo en 20 líneas y sin
dependencias, precisamente para demostrar que no tiene magia.

### Debilidades reales de TOTP

| Debilidad | Explicación | Mitigación |
|---|---|---|
| **Phishing** | El código es solo 6 dígitos: si el usuario lo teclea en un sitio falso, el atacante lo reenvía al sitio real en segundos | WebAuthn: la firma está atada al origen |
| **Secreto compartido** | El servidor debe guardar el secreto para verificar. Una filtración de la base compromete el segundo factor de todos | Cifrar `totp_secret` con una clave externa a la BD |
| **SIM swap / captura de pantalla** | El secreto vive en un dispositivo que puede ser comprometido | Autenticador con almacenamiento seguro |
| **Sin anti-replay** | En esta demo, un código válido puede usarse más de una vez dentro de su ventana | Guardar `(user, código)` usados hasta que caduque la ventana |

Esa última fila es una carencia **de esta implementación concreta**, anotada también
en [09](./09-limitaciones-y-deuda-de-seguridad.md).

## WebAuthn — criptografía de clave pública

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuario
    participant A as "Autenticador<br/>Touch ID / Windows Hello"
    participant B as Navegador
    participant S as Servidor
    participant DB as SQLite

    Note over U,DB: Enrolamiento — registro de credencial

    B->>S: "POST /auth/webauthn/register-options"
    S->>S: "generateRegistrationOptions()<br/>authenticatorAttachment: platform<br/>userVerification: required"
    S->>DB: "saveChallenge('enroll:ID', challenge, 600s)"
    S-->>B: "{ challenge, rp, user, pubKeyCredParams }"

    B->>A: "navigator.credentials.create()"
    A->>U: "pide huella / rostro / PIN"
    U->>A: verificación local
    A->>A: "genera par de claves<br/>para ESTE origen"
    A-->>B: "{ credentialId, publicKey, attestation }"
    Note over A: La clave PRIVADA nunca sale<br/>del hardware seguro.

    B->>S: "POST /webauthn/register-verify { response }"
    S->>DB: "consumeChallenge('enroll:ID') — un solo uso"
    S->>S: "verifyRegistrationResponse()<br/>valida challenge, origin y rpID"
    alt falla
        S-->>B: 400 verification failed
    end
    S->>DB: "INSERT credential_id, public_key, counter"
    S->>DB: "mfa_type='webauthn', mfa_enrolled_at=now"
    S-->>B: "{ enrolled: true }"
```

```mermaid
sequenceDiagram
    autonumber
    participant U as Usuario
    participant A as Autenticador
    participant B as Navegador
    participant S as Servidor
    participant DB as SQLite

    Note over U,DB: Login paso 2 — firma de un reto

    B->>S: "POST /auth/login/webauthn-options { mfaTicket }"
    S->>DB: "SELECT credential_id, transports WHERE user_id"
    S->>S: "generateAuthenticationOptions()<br/>allowCredentials"
    S->>DB: "saveChallenge('mfa:ID', challenge, 120s)"
    S-->>B: "{ challenge, allowCredentials }"

    B->>A: "navigator.credentials.get()"
    A->>U: biometría
    A->>A: "firma(challenge + origin + rpIdHash + counter)<br/>con la clave privada"
    A-->>B: assertion

    B->>S: "POST /auth/login/webauthn-verify { ticket, response }"
    S->>DB: "consumeChallenge('mfa:ID')"
    S->>DB: "SELECT credencial WHERE credential_id AND user_id"
    alt credencial desconocida
        S-->>B: 400 unknown credential
    end
    S->>S: "verifyAuthenticationResponse()<br/>con la CLAVE PÚBLICA guardada"
    alt firma inválida
        S-->>B: 401 verification failed
    end
    S->>DB: "UPDATE counter = newCounter"
    Note over S,DB: Si el contador no avanzara,<br/>indicaría credencial clonada.
    S->>DB: "createSession()"
    S-->>B: "{ accessToken, refreshToken }"
```

### Por qué WebAuthn es resistente al phishing

```mermaid
graph TB
    subgraph "Ataque de phishing a TOTP"
        V1["Víctima en<br/>banco-falso.com"] --> C1["teclea 483920"]
        C1 --> AT1["Atacante"]
        AT1 -->|"reenvía el mismo código"| R1["banco-real.com"]
        R1 --> OK1["✅ acepta<br/>el código es válido"]
    end

    subgraph "Ataque de phishing a WebAuthn"
        V2["Víctima en<br/>banco-falso.com"] --> C2["navigator.credentials.get()"]
        C2 --> AU2["Autenticador"]
        AU2 --> S2["firma incluyendo<br/>origin = banco-falso.com"]
        S2 --> AT2["Atacante"]
        AT2 -->|"reenvía la firma"| R2["banco-real.com"]
        R2 --> NO2["❌ rechaza<br/>expectedOrigin no coincide"]
    end

    style OK1 fill:#fdd
    style NO2 fill:#dfd
```

La firma WebAuthn cubre el **origen** desde el que se pidió. Un sitio de phishing no
puede producir una firma válida para el dominio real, aunque el usuario coopere al
100 %. Eso es algo que ningún código de 6 dígitos puede lograr.

Por eso `config.rpID` y `config.origin` no son detalles de despliegue: **son la
ancla de seguridad**. Si se configuran mal, WebAuthn deja de proteger.

## TOTP frente a WebAuthn

| | TOTP | WebAuthn |
|---|---|---|
| Qué guarda el servidor | secreto compartido | solo la clave pública |
| Filtración de la BD | compromete el segundo factor | inofensiva para el factor |
| Resistente a phishing | **no** | **sí** — la firma está atada al origen |
| Requiere hardware especial | no, cualquier smartphone | sí, autenticador de plataforma o llave |
| Requiere HTTPS | no | sí, salvo `localhost` |
| Funciona sin conexión | sí | sí |
| Portabilidad entre dispositivos | copiando el secreto | passkeys sincronizadas |
| Complejidad de implementación | baja | media-alta |

Recomendación práctica: **WebAuthn como opción por defecto, TOTP como respaldo**
para quien no tenga un dispositivo compatible. Que es exactamente lo que hace la
pantalla `/enrolar`: detecta si hay autenticador de plataforma disponible
(`bioAvailable`) y ofrece la biometría primero.

## Lo que la demo hace bien y lo que no

**Bien:**

- No existe cuenta usable sin segundo factor (`mfa_enrolled_at` como interruptor).
- El `mfaTicket` está separado del token de acceso y el guardián lo rechaza.
- Los retos WebAuthn son de un solo uso y con expiración, con tests que lo prueban.
- `userVerification: 'required'` fuerza verificación del usuario, no un simple toque.
- El contador anti-clonado se actualiza en cada autenticación.

**No tan bien** — ver [09](./09-limitaciones-y-deuda-de-seguridad.md):

- Un solo factor por cuenta: no hay TOTP *y* WebAuthn a la vez, ni varias
  credenciales, ni códigos de respaldo. Perder el dispositivo es perder la cuenta.
- Sin rate limiting: los 6 dígitos del TOTP son fuerza bruta viable sin límite de
  intentos.
- Sin anti-replay del código TOTP dentro de su ventana.
- El `mfaTicket` no es de un solo uso: es reutilizable durante sus 2 minutos.
- Los secretos TOTP se guardan en claro y, en la siembra de demo, se exportan a un
  fichero JSON.
