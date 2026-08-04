# 10 — PWA: instalar la app en el teléfono

## Qué se buscaba

Poder usar la demo desde un teléfono, con icono en la pantalla de inicio y sin
barra del navegador, **sin reescribir el frontend**.

La decisión de fondo fue PWA frente a Capacitor:

| | PWA | Capacitor |
|---|---|---|
| WebAuthn / passkeys | Contexto de navegador real, funciona igual | WebView: hay que revalidar que respete passkeys |
| Cámara (`getUserMedia`) | Funciona con HTTPS | Funciona, con permisos nativos |
| Distribución | Una URL | Build nativo + revisión de Apple/Google |
| Coste de cambio | Configuración, cero código de app | Proyectos nativos que mantener |

Como los dos factores más interesantes de esta demo (**passkeys** y **rostro**)
dependen de APIs del navegador que ya funcionan, meter un WebView de por medio
solo añadía riesgo. Se eligió PWA.

## Las tres piezas

```mermaid
graph LR
    subgraph GEN["Generado por vite-plugin-pwa"]
        M["manifest.webmanifest<br/>nombre, iconos, standalone"]
        SW["sw.js<br/>service worker (Workbox)"]
    end
    subgraph FUENTE["En el repo"]
        I["index.html<br/>meta tags iOS + theme-color"]
        IC["public/*.png, *.svg<br/>iconos any + maskable"]
    end

    M --> INST["El navegador ofrece<br/>«Instalar app»"]
    IC --> INST
    I --> INST
    SW --> OFF["El shell arranca<br/>sin red"]
```

`index.html` lleva a mano lo que el manifest no cubre: iOS ignora el manifest
para el icono y para el modo standalone, así que necesita su propio
`apple-touch-icon` y `apple-mobile-web-app-capable` o «Añadir a pantalla de
inicio» abre una pestaña normal de Safari.

## Qué se cachea y qué no

Esta es la parte que importa en una app de autenticación:

```mermaid
graph TB
    REQ["Petición"] --> SW{"Service Worker"}

    SW -->|"index.html, JS de entrada,<br/>CSS, iconos"| PRE["<b>Precache</b><br/>588 KiB, al instalar"]
    SW -->|"/assets/face-api-*.js"| CF["<b>CacheFirst</b><br/>1.3 MB, al primer uso"]
    SW -->|"fonts.googleapis<br/>fonts.gstatic"| FN["<b>Fuentes</b><br/>SWR + CacheFirst"]
    SW -->|"cdn.jsdelivr.net<br/>face-api/model"| MOD["<b>Pesos del modelo</b><br/>~7 MB, 30 días"]
    SW -->|"/api/**"| NET["<b>Red, siempre</b><br/>nunca se cachea"]

    style NET fill:#FF6B4A,stroke:#0D0D0D,stroke-width:3px
```

| Recurso | Estrategia | Por qué |
|---|---|---|
| Shell (HTML, JS, CSS, iconos) | Precache | Es lo que permite arrancar sin red |
| Chunk de `face-api` | CacheFirst, fuera del precache | 1.3 MB que solo paga quien usa el factor facial |
| Fuentes de Google | SWR / CacheFirst | Estáticas e inmutables |
| Pesos de face-api (jsDelivr) | CacheFirst, 30 días | ~7 MB: rebajarlos en cada sesión hace inusable el factor |
| **El API** | **Ninguna — nunca** | Ver abajo |

### La regla que no se negocia: el API nunca se cachea

Cada respuesta del backend es **o autenticada o un challenge MFA de un solo
uso**. Un acierto de cache ahí sería dos cosas malas a la vez: datos obsoletos
y un riesgo de exposición — un challenge servido desde cache es un challenge
reutilizado, que es exactamente lo que un nonce existe para impedir.

Por eso no hay ninguna regla de `runtimeCaching` que apunte al API. No es que
«no haga falta»: es deliberado, y está comentado en `vite.config.js` para que
nadie lo añada por conveniencia más adelante.

Se verificó de las dos formas, porque el API puede estar en otro origen (en
producción, `VITE_API_URL` apunta a Render) o en el mismo (al probar detrás de
un túnel con el backend montado en `/api`):

- Cross-origin: tras dos peticiones al API a través de la página controlada por
  el SW → cero entradas en cualquier cache.
- Same-origin bajo `/api`: login real de `alice` devolviendo `mfaTicket` → cero
  entradas en cualquier cache.

## El chunk de 1.87 MB

`@vladmandic/face-api` trae TensorFlow.js dentro. Con un `import` estático,
todo eso caía en el chunk de entrada: **cualquiera que abriera el login
descargaba y parseaba 1.3 MB de tfjs** aunque nunca tocara el factor facial. Y
el service worker lo precacheaba encima, así que la instalación lo pagaba
también.

La solución es importarlo bajo demanda dentro de `getFaceApi()`, en
`web/src/auth/helpers/face-models.js`, y además excluir el chunk resultante del
precache (`globIgnores`) para que no vuelva a entrar por la puerta de atrás:

| | Antes | Después |
|---|---|---|
| Chunk de entrada | 1,869 kB (499 kB gzip) | **560 kB** (171 kB gzip) |
| Precache al instalar | 1,867 KiB | **588 KiB** |
| `face-api` | En el chunk de entrada | Chunk aparte, bajo demanda |

> [!IMPORTANT]
> `face-models.js` es el **único** sitio que toca `face-api`. Un `import`
> estático en cualquier otro archivo deshace el split en silencio: seguiría
> compilando y funcionando, solo que el bundle volvería a engordar.

## Cómo probarla

### En el escritorio

```bash
cd web && npm run build && npm run preview
```

`localhost` cuenta como contexto seguro, así que el service worker funciona sin
HTTPS. Chrome muestra el icono de instalar en la barra de direcciones. Para el
modo offline: DevTools → *Network* → `Offline` → recarga.

### En el teléfono

Hace falta **HTTPS de verdad**. Una IP de LAN por HTTP plano
(`http://192.168.x.x`) **no sirve**: no es contexto seguro, `navigator.serviceWorker`
ni existe y no hay opción de instalar. Es donde casi todo el mundo se atasca.

Opciones: desplegar, o exponer el preview por un túnel HTTPS
(`tailscale serve`, `cloudflared tunnel`). Como Vite rechaza cabeceras `Host`
desconocidas para frenar DNS rebinding, el host del túnel se declara por
entorno:

```bash
PREVIEW_ALLOWED_HOSTS=mi-host.ejemplo.ts.net npm run preview
```

Y el backend tiene que arrancar con el **mismo dominio** en `RP_ID` y `ORIGIN`,
o las passkeys fallan con `The RP ID ... is invalid for this domain`:

```bash
RP_ID=mi-host.ejemplo.ts.net \
ORIGIN=https://mi-host.ejemplo.ts.net \
docker compose up -d postgres server
```

> [!WARNING]
> El RP ID de WebAuthn **es** el dominio. Una passkey enrolada en `localhost` no
> sirve en el dominio del túnel ni en el de producción, y viceversa: hay que
> volver a enrolar en cada uno. No es un bug, es el anclaje al origen que hace
> que las passkeys resistan phishing.

## Qué NO resuelve

Conviene ser honesto sobre el alcance:

- **Offline sirve de poco aquí.** Arranca el shell, pero la app es 100 % dirigida
  por el API y todo está detrás de login. Sin red ves la pantalla de login y
  poco más. El valor real es *instalable + arranque instantáneo*, no trabajar
  desconectado.
- **No hay sincronización en segundo plano** ni notificaciones push.
- **`registerType: 'autoUpdate'`** hace que un deploy nuevo tome el control en
  cuanto se detecta, en vez de esperar a que se cierren todas las pestañas. Es
  lo correcto para un aula (nadie se queda con un shell viejo hablándole a un
  API nuevo), pero significa que puede recargar bajo los pies del usuario.
- **No está en las tiendas.** Eso sigue requiriendo Capacitor.
