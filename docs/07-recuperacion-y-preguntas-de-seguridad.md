# 07 — Recuperación de cuenta y por qué las preguntas de seguridad NO son seguras

> [!CAUTION]
> Las preguntas de seguridad de esta app son un **anti-patrón implementado a
> propósito**. Están aquí para poder atacarlas en vivo, no como recomendación.
> NIST las desaconseja explícitamente desde 2017.

## El flujo tal como está implementado

```mermaid
sequenceDiagram
    autonumber
    participant X as "Cualquiera, sin autenticar"
    participant Q as "POST /auth/recover/question"
    participant V as "POST /auth/recover/verify"
    participant R as "POST /auth/recover/reset"
    participant DB as SQLite

    X->>Q: "{ username: 'alice' }"
    Q->>DB: "SELECT security_question WHERE username = ?"
    alt el usuario no existe
        Q-->>X: "404 user not found"
        Note over X: ⚠️ oráculo de enumeración
    end
    Q-->>X: "{ question: 'Ciudad donde naciste' }"
    Note over X: ⚠️ la pregunta se entrega<br/>a quien la pida

    loop sin límite de intentos ⚠️
        X->>V: "{ username, answer }"
        V->>DB: "verifySecret(normalize(answer), hash)"
        alt incorrecta
            V-->>X: "401 wrong answer"
        end
    end
    V-->>X: "{ resetToken }  purpose=reset, 5 min"

    X->>R: "{ resetToken, newPassword }"
    R->>R: "checkPasswordPolicy()"
    R->>DB: "UPDATE password_hash"
    R->>DB: "revokeAllUserSessions()"
    R-->>X: "{ ok: true, sessionsRevoked: n }"
```

Lo que sí está bien hecho aquí, para no tirar al bebé con el agua:

- la respuesta se guarda como hash **scrypt con sal**, no en claro;
- se normaliza (`trim`, minúsculas, espacios colapsados) para que `" Bogotá "` y
  `"bogota"` no fallen por formato;
- el `resetToken` es de propósito acotado (`purpose: 'reset'`) y dura 5 minutos, así
  que no sirve como token de acceso;
- el reset **revoca todas las sesiones activas**, que es la respuesta correcta a un
  cambio de contraseña.

Nada de eso arregla el problema de fondo: **la respuesta a la pregunta no es un
secreto**.

## Problema 1 — Entropía ridícula

Una contraseña que cumple la política de esta app (10+ caracteres, letra, número,
símbolo) tiene decenas de bits de entropía. Una respuesta a "¿cuál es tu comida
favorita?" tiene, en la práctica, unos pocos.

```mermaid
graph LR
    subgraph "Espacio real de respuestas"
        C["Ciudad donde naciste<br/>~unos cientos de ciudades<br/>cubren a la mayoría de un país"]
        M["Nombre de tu mascota<br/>Luna, Max, Toby, Rocky...<br/>las 100 primeras cubren gran parte"]
        F["Comida favorita<br/>pizza, sushi, pasta, tacos...<br/>una decena domina"]
        A["Apellido de soltera de tu madre<br/>distribución de apellidos<br/>públicamente conocida"]
    end

    C --> D["Distribución fuertemente sesgada<br/>= entropía efectiva baja"]
    M --> D
    F --> D
    A --> D
    D --> B["Fuerza bruta con diccionario<br/>ordenado por frecuencia"]

    style D fill:#fdd
    style B fill:#fdd
```

El estudio de Google **"Secrets, Lies, and Account Recovery"** (Bonneau, Bursztein,
Caron, Jackson, Williamson — WWW 2015), sobre cientos de millones de respuestas
reales, midió esto de forma directa. Sus resultados más citados:

- con **un único intento**, un atacante acertaba la respuesta de "¿cuál es tu comida
  favorita?" en torno al **20 %** de los usuarios angloparlantes (la respuesta era
  "pizza");
- con **diez intentos**, el acierto para "ciudad de nacimiento" y "comida favorita"
  entre usuarios coreanos superaba el **40 %**;
- Google concluyó que las preguntas de seguridad **no son ni suficientemente seguras
  ni suficientemente fiables** para usarse como mecanismo único de recuperación.

Compárese: adivinar una contraseña que cumpla la política de esta app en diez
intentos es astronómicamente improbable. Adivinar la respuesta de seguridad en diez
intentos es, según esos datos, una apuesta razonable.

En esta demo **no hay ningún límite de intentos**, así que el atacante no tiene diez:
tiene infinitos.

## Problema 2 — La "respuesta" es información pública

```mermaid
graph TB
    subgraph "Fuentes abiertas"
        RS["Redes sociales<br/>fotos de la mascota con su nombre"]
        LI["LinkedIn / perfiles<br/>ciudad de nacimiento, colegio"]
        GN["Registros genealógicos<br/>apellido materno"]
        BR["Filtraciones previas<br/>respuestas reutilizadas en otro sitio"]
    end

    RS --> AT["Atacante"]
    LI --> AT
    GN --> AT
    BR --> AT
    AT --> RE["POST /recover/verify"]
    RE --> OK["resetToken"]
    OK --> PWN["control de la cuenta"]

    style PWN fill:#f99
```

Una contraseña es un secreto que el usuario **elige**. Una respuesta de seguridad es
un **hecho biográfico** que el usuario no controla, que no puede cambiar, y que otras
personas ya conocen.

Peor: cuanto más memorable es la pregunta —y por tanto más usable—, más pública
tiende a ser la respuesta. **Usabilidad y secreto están en conflicto directo**, y no
hay pregunta que resuelva las dos cosas.

El caso canónico es el compromiso de la cuenta de correo de Sarah Palin en 2008: sin
exploit ni malware, el atacante respondió a la pregunta de recuperación (dónde
conoció a su marido) con datos que estaban en su biografía pública.

## Problema 3 — Los usuarios no las recuerdan

La paradoja que las condena también por el lado de la usabilidad:

```mermaid
graph LR
    A["Respuesta honesta<br/>y memorable"] --> B["Fácil de adivinar<br/>❌ insegura"]
    C["Respuesta inventada<br/>y aleatoria"] --> D["El usuario la olvida<br/>❌ inútil como recuperación"]
    D --> E["Necesita otro mecanismo<br/>de recuperación..."]
    E --> F["...que es el que debería<br/>haber sido el principal"]

    style B fill:#fdd
    style D fill:#fdd
    style F fill:#ffd
```

El mismo estudio de Google midió que una fracción muy alta de usuarios —del orden
del 40 % de los angloparlantes estadounidenses— **no lograba recordar su propia
respuesta** cuando la necesitaba. Y encontró algo aún peor: los usuarios que
intentan endurecer sus respuestas inventándolas terminan usando patrones
predecibles, con lo que ni ganan seguridad ni conservan la memorabilidad.

Ante ese índice de fallo, la reacción típica de los sistemas es **relajar la
comparación** (ignorar mayúsculas, acentos, espacios, permitir coincidencia parcial),
que es exactamente lo que hace `normalizeSecurityAnswer()` en esta app. Cada
relajación mejora la usabilidad y **reduce todavía más el espacio de búsqueda del
atacante**.

## Problema 4 — Es un canal paralelo que esquiva tus otras defensas

Este es el argumento estructural, y el más importante.

```mermaid
graph TB
    subgraph "Puerta principal — bien defendida"
        P1["Contraseña con política"] --> P2["scrypt con sal"]
        P2 --> P3["Segundo factor obligatorio<br/>TOTP o WebAuthn"]
        P3 --> P4["Sesión revocable"]
    end

    subgraph "Puerta trasera — sin defensas"
        R1["¿Nombre de tu mascota?"] --> R2["Una cadena de baja entropía"]
        R2 --> R3["Sin segundo factor"]
        R3 --> R4["Sin límite de intentos"]
    end

    P4 --> ACC["Cuenta"]
    R4 --> ACC

    style P3 fill:#dfd
    style R3 fill:#f99
    style R4 fill:#f99
```

**La seguridad de un sistema es la de su camino más débil, no la del que diseñaste
con más cariño.** Invertir en MFA, en scrypt y en revocación inmediata y dejar
abierto un canal de recuperación de un solo factor y baja entropía es como poner una
puerta blindada y dejar la ventana abierta.

### ¿Es esto un bypass de MFA en esta app concreta?

Conviene ser preciso, porque el README lo resume de forma más agresiva de lo que el
código permite. Analizando `server/src/routes/auth.js`:

```mermaid
graph TB
    START["Atacante adivina la respuesta<br/>y resetea la contraseña"] --> LOGIN["POST /auth/login<br/>con la contraseña nueva"]
    LOGIN --> Q{"¿mfa_enrolled_at?"}

    Q -->|"NO es NULL — MFA activo"| MFA["200 { mfaTicket }"]
    MFA --> BLOCK["🛡️ El atacante NO puede pasar el paso 2.<br/>El segundo factor aguanta."]
    BLOCK --> DOS["Pero: contraseña cambiada +<br/>TODAS las sesiones revocadas<br/>= la víctima queda fuera<br/>denegación de servicio"]

    Q -->|"ES NULL — nunca terminó el enrolamiento"| ENR["403 { needsEnrollment: true,<br/>enrollToken }"]
    ENR --> TAKE["El atacante enrola SU PROPIO TOTP<br/>POST /auth/mfa/totp/enroll + verify"]
    TAKE --> PWN["💀 Toma de control total.<br/>MFA completamente sorteado."]

    style BLOCK fill:#dfd
    style DOS fill:#ffd
    style PWN fill:#f99
```

Conclusión honesta, en dos partes:

1. **Para cuentas con MFA enrolado, el segundo factor sí aguanta.** La recuperación
   compromete únicamente el factor "algo que sabes". Eso es un punto a favor del
   diseño y merece señalarse en clase: es la demostración práctica de para qué sirve
   MFA.
2. **Para cuentas registradas que nunca completaron el enrolamiento, hay toma de
   control total.** El `403` de login entrega un `enrollToken` válido a quien
   demuestre saber la contraseña, y el atacante acaba de fijarla él mismo. Enrola su
   propio autenticador y la cuenta es suya, sin haber tenido nunca un segundo factor
   que superar.
3. Y en ambos casos hay **DoS garantizado**: la víctima pierde su contraseña y todas
   sus sesiones porque alguien acertó el nombre de su perro.

En muchos sistemas reales el escenario es aún peor que el punto 2, porque el flujo de
recuperación también **desactiva o resetea el MFA** ("he perdido el teléfono"). Ahí
sí es un bypass completo por diseño. Ese es el motivo de la afirmación general de que
*el account recovery es el eslabón que rompe el MFA*.

## Qué dicen los estándares

**NIST SP 800-63B**, la referencia de referencia en autenticación digital, elimina la
autenticación basada en conocimiento (KBA) como autenticador aceptable. Su §5.1.1.2
es explícito:

> *Verifiers SHALL NOT prompt subscribers to use knowledge-based authentication (KBA)
> (e.g., "What was the name of your first pet?") or security questions when choosing
> memorized secrets.*

El razonamiento del documento es el mismo de arriba: las respuestas no son secretas,
no son revocables y no son renovables. No es una recomendación de estilo — es un
`SHALL NOT`.

En la misma línea: **OWASP** clasifica la recuperación de cuenta como parte de la
superficie de autenticación y exige que sea al menos tan fuerte como el mecanismo
principal; y **NCSC** (Reino Unido) desaconseja las preguntas de seguridad por
idénticos motivos.

## Qué hacer en su lugar

```mermaid
graph TB
    N["El usuario perdió el acceso"] --> T{"¿qué perdió?"}

    T -->|"la contraseña"| A["Enlace mágico al correo verificado<br/>de un solo uso, corta duración<br/>+ exigir el segundo factor igualmente"]
    T -->|"el segundo factor"| B["Códigos de respaldo<br/>generados en el enrolamiento<br/>alta entropía, un solo uso"]
    T -->|"ambos"| C["Segundo dispositivo ya registrado<br/>o verificación de identidad fuera de banda"]
    T -->|"ambos, sin nada registrado"| D["Proceso manual con soporte<br/>lento y deliberadamente costoso"]

    A --> R["Recuperación segura"]
    B --> R
    C --> R
    D --> R

    style R fill:#dfd
```

Reglas de diseño que se derivan de todo lo anterior:

| Principio | Qué significa en la práctica |
|---|---|
| **La recuperación es autenticación** | Debe ser tan fuerte como el login. Si el login pide dos factores, la recuperación también. |
| **Secretos de alta entropía** | Códigos de respaldo aleatorios, no hechos biográficos. |
| **Registrar varios autenticadores** | Dos llaves, o passkey + TOTP: la mejor recuperación es no necesitarla. |
| **Limitar la tasa y alertar** | Rate limiting por cuenta y por IP, y notificar al usuario todo intento de recuperación. |
| **Sin oráculos de enumeración** | Responder siempre lo mismo exista o no la cuenta. |
| **Deliberadamente lento** | En recuperación, la fricción es una característica, no un defecto. |
| **Registrar y notificar** | Un cambio de contraseña o de MFA debe generar aviso al usuario por un canal ya verificado. |

## Ejercicio propuesto para la clase

Con la app levantada, y usando solo la información pública de la tabla de usuarios
del README:

1. `POST /api/auth/recover/question` con `{"username":"noexiste"}` y con
   `{"username":"alice"}`. Comparar las respuestas: **`404` frente a `200`**. Acabas
   de construir un enumerador de usuarios válidos.
2. Escribir un bucle de veinte intentos contra `/api/auth/recover/verify` con un
   diccionario de ciudades. Observar que **ninguna petición es rechazada por exceso
   de intentos**.
3. Al acertar, resetear la contraseña. Comprobar que alice queda fuera: sus sesiones
   están revocadas y su contraseña ya no es la suya.
4. Intentar entrar como alice con la contraseña nueva. Ver que **el TOTP detiene el
   ataque** — el MFA cumple su función.
5. Ahora repetir todo con una cuenta recién registrada desde `/registro` que
   **nunca completó el enrolamiento**. Observar que el login devuelve un
   `enrollToken`, enrolar un TOTP propio, y entrar. **La cuenta es tuya.**
6. Discutir: ¿qué habría impedido cada paso? Rate limiting, respuestas uniformes,
   exigir MFA también en recuperación, y no entregar un `enrollToken` a quien solo
   presenta una contraseña recién reseteada por un canal débil.
