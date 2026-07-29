# 05 — Autorización: RBAC y ABAC

Autenticación responde *¿quién eres?*. Autorización responde *¿qué puedes hacer?*.
Esta app combina los dos modelos clásicos para enseñar la diferencia.

```mermaid
graph LR
    subgraph RBAC["RBAC — Role-Based Access Control"]
        R1["El permiso depende del ROL"]
        R2["admin puede entrar a /admin/*<br/>user no"]
        R3["Decisión binaria, tabla estática"]
    end

    subgraph ABAC["ABAC — Attribute-Based Access Control"]
        A1["El permiso depende de ATRIBUTOS<br/>del sujeto Y del recurso"]
        A2["¿soy el dueño?<br/>¿coincide mi departamento?<br/>¿la nota es compartida?"]
        A3["Decisión evaluada por recurso"]
    end

    style RBAC fill:#fdd
    style ABAC fill:#dfd
```

## Dónde se decide cada cosa

```mermaid
graph TB
    REQ["Petición entrante"] --> AUTH["plugins/auth.js<br/>authenticate"]
    AUTH -->|401| X1["firma inválida, expirado,<br/>es un ticket, o sesión revocada"]
    AUTH --> ROUTE{"¿qué ruta?"}

    ROUTE -->|"/admin/*"| RB["plugins/auth.js<br/>requireAdmin<br/>RBAC"]
    RB -->|"role != admin"| X2["403 admin role required"]
    RB --> ADM["routes/admin.js"]

    ROUTE -->|"/notes/*"| AB["routes/notes.js<br/>canRead / comprobación de dueño<br/>ABAC"]
    AB -->|"no cumple"| X3["403 + campo policy explicando por qué"]
    AB --> NOT["notas filtradas"]

    style AUTH fill:#9cf
    style RB fill:#fdd
    style AB fill:#dfd
```

Las respuestas `403` incluyen un campo `policy` con la regla que se incumplió:

```json
{
  "error": "forbidden",
  "policy": "ABAC: not owner, not same department (shared note), not admin"
}
```

Eso es una **decisión pedagógica, no de producción**. En un sistema real, explicar
la política a quien acaba de ser rechazado le regala un mapa del modelo de
autorización. Aquí es justo lo que se quiere mostrar en clase.

## RBAC — el rol

```mermaid
graph LR
    U["JWT claim<br/>role"] --> D{"role === 'admin'?"}
    D -->|sí| OK["continúa"]
    D -->|no| NO["403 admin role required<br/>policy: RBAC: role != admin"]
```

Implementación completa, en `server/src/plugins/auth.js`:

```js
app.decorate('requireAdmin', async (request, reply) => {
  if (request.user.role !== 'admin') {
    return reply.code(403).send({ error: 'admin role required', policy: 'RBAC: role != admin' });
  }
});
```

Y se aplica a **todas** las rutas de `/admin` de una sola vez, con un hook de ámbito
de plugin en `server/src/routes/admin.js`:

```js
app.addHook('preHandler', app.authenticate);
app.addHook('preHandler', app.requireAdmin);
```

Ese patrón importa: la puerta se cierra a nivel del grupo de rutas, no ruta por
ruta. Añadir un endpoint nuevo a `admin.js` lo deja protegido por omisión. El error
clásico —olvidar el guardián en la ruta recién creada— se vuelve imposible.

> El rol también se comprueba en el frontend (`<Protected adminOnly>` en `App.jsx`),
> pero eso es **solo UX**: evita mostrar un enlace que va a fallar. Cualquiera puede
> editar `localStorage` y navegar a `/admin`; verá la pantalla, y todas sus
> peticiones recibirán `403`. La autorización de verdad vive en el servidor.

## ABAC — los atributos

La política, tal cual está en `server/src/routes/notes.js`:

```mermaid
graph TB
    START["¿puede el usuario U<br/>leer la nota N?"] --> ADM{"U.role === 'admin'?"}
    ADM -->|sí| YES["✅ permitido<br/>(override RBAC)"]
    ADM -->|no| OWN{"N.owner_id === U.sub?"}
    OWN -->|sí| YES
    OWN -->|no| VIS{"N.visibility === 'department'?"}
    VIS -->|no, es private| NO["❌ 403"]
    VIS -->|sí| DEP{"N.owner_department === U.department?"}
    DEP -->|sí| YES
    DEP -->|no| NO

    style YES fill:#dfd
    style NO fill:#fdd
```

Para **borrar** la regla es más estricta: solo el dueño o un admin. El atributo
`visibility` no interviene — compartir una nota con tu departamento no da permiso de
borrado a tus compañeros.

```mermaid
graph LR
    D["DELETE /notes/:id"] --> Q{"U.role === 'admin'<br/>O<br/>N.owner_id === U.sub"}
    Q -->|sí| OK["✅ borrada"]
    Q -->|no| NO["❌ 403<br/>policy: only the owner or an admin"]
```

### La matriz de acceso de los datos sembrados

Sujetos: `admin` (it), `alice` y `bob` (ventas), `carol` (ingeniería).

| Nota | Dueño | Visibilidad | admin | alice | bob | carol |
|---|---|---|:--:|:--:|:--:|:--:|
| Pendientes personales | alice | private | ✅ | ✅ | ❌ | ❌ |
| Objetivos Q3 | alice | department | ✅ | ✅ | ✅ | ❌ |
| Pipeline clientes | bob | department | ✅ | ✅ | ✅ | ❌ |
| Notas del gimnasio | bob | private | ✅ | ❌ | ✅ | ❌ |
| Runbook despliegues | carol | department | ✅ | ❌ | ❌ | ✅ |
| Ideas refactor | carol | private | ✅ | ❌ | ❌ | ✅ |

Los casos que el smoke test verifica explícitamente:

- bob, **del mismo departamento que alice**, no puede leer la nota `private` de
  alice → `403`. Compartir departamento no implica ver todo.
- carol no ve **ninguna** nota de ventas en su listado, ni siquiera las
  `department` → aislamiento por atributo.
- admin ve las seis, incluidas las privadas → override por RBAC.

### Filtrado en la consulta, no en memoria

El listado `GET /notes` no trae todas las notas para filtrarlas después: la política
se traduce a la cláusula `WHERE`.

```sql
-- usuario normal
WHERE n.owner_id = ?
   OR (n.visibility = 'department' AND u.department = ?)
```

```sql
-- admin: sin WHERE
```

Dos razones:

1. **Seguridad.** Los datos que el usuario no puede ver nunca entran en el proceso.
   Un bug de serialización o un log demasiado verboso no pueden filtrarlos si nunca
   se leyeron.
2. **Rendimiento.** El filtro corre en el motor, con índices.

La función `canRead()` sí existe en memoria, pero solo para `GET /notes/:id`, donde
ya hay una fila concreta que evaluar. Las dos rutas expresan la misma política; es
una duplicación consciente que en un sistema mayor se resolvería con un motor de
políticas único (OPA, Cedar, Casbin) que emita tanto el predicado SQL como la
decisión puntual.

## Un matiz importante: los atributos viven en el JWT

```mermaid
sequenceDiagram
    participant A as Admin
    participant DB as SQLite
    participant B as "bob, con JWT vigente"

    Note over B: JWT firmado con<br/>role: user, department: ventas<br/>emitido hace 1 minuto

    A->>DB: "cambia el departamento de bob a 'it'"
    B->>DB: "GET /notes con el JWT viejo"
    Note over B,DB: authenticate pasa: la sesión sigue activa
    DB-->>B: "notas de VENTAS<br/>(el claim department dice ventas)"

    Note over B: Hasta 5 minutos después,<br/>al refrescar el token,<br/>bob no verá su nuevo departamento.
```

**La revocación es inmediata; el cambio de atributos no lo es.** El `sid` se
consulta en base de datos en cada petición, pero `role` y `department` se leen del
payload firmado y solo se refrescan al emitir un token nuevo. La ventana es igual al
TTL del access token: 5 minutos.

Las tres salidas posibles:

| Opción | Coste | Cuándo |
|---|---|---|
| Aceptar la ventana de 5 min | cero | atributos que cambian poco |
| Revocar las sesiones del usuario al cambiarle el rol | una llamada extra | lo razonable aquí; `revokeAllUserSessions()` ya existe |
| Leer rol y departamento de la BD en cada petición | un `SELECT` más por request | atributos críticos que cambian a menudo |

Esta demo elige la primera y la documenta. La segunda sería la mejora más barata: el
panel admin ya tiene el botón de revocar todas las sesiones de un usuario, solo
faltaría dispararlo automáticamente al editar sus atributos.
