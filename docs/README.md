# Documentación — Notas Seguras

Documentación técnica de la demo de clase **Notas Seguras**: una app de notas
construida para enseñar, con código real y ejecutable, cómo se combinan
autenticación multifactor, autorización y ciclo de vida de tokens.

> [!WARNING]
> Todo el repositorio es una **demo de aula**. Credenciales, secretos TOTP y
> respuestas de seguridad son ficticios y públicos. El capítulo
> [09 — Limitaciones y deuda de seguridad](./09-limitaciones-y-deuda-de-seguridad.md)
> enumera de forma explícita qué está simplificado y por qué no se debe copiar
> a producción tal cual.

## Índice

| # | Documento | Qué responde |
|---|---|---|
| 01 | [Arquitectura e infraestructura](./01-arquitectura-e-infraestructura.md) | Cómo se despliega, qué contenedores hay, cómo viaja una petición |
| 02 | [Modelo de datos](./02-modelo-de-datos.md) | Qué tablas existen y qué garantiza cada una |
| 03 | [Flujos de autenticación](./03-flujos-de-autenticacion.md) | Registro, login en dos pasos, refresh, logout |
| 04 | [MFA — TOTP y WebAuthn](./04-mfa.md) | Los dos segundos factores, enrolamiento y verificación |
| 05 | [Autorización — RBAC y ABAC](./05-autorizacion-rbac-abac.md) | Quién puede ver y borrar qué, y por qué |
| 06 | [Ciclo de vida del JWT](./06-ciclo-de-vida-del-jwt.md) | Sesiones, rotación de refresh y revocación inmediata |
| 07 | [Recuperación y preguntas de seguridad](./07-recuperacion-y-preguntas-de-seguridad.md) | El anti-patrón: por qué las preguntas de seguridad no son seguras |
| 08 | [Stack tecnológico](./08-stack-tecnologico.md) | Qué se usó, qué alternativas había, qué se sacrificó |
| 09 | [Limitaciones y deuda de seguridad](./09-limitaciones-y-deuda-de-seguridad.md) | Inventario honesto de lo que falta para producción |
| 10 | [PWA — instalar en el teléfono](./10-pwa.md) | Cómo se empaqueta el frontend, qué cachea el service worker y qué nunca |

## Mapa mental de la demo

```mermaid
graph LR
    ROOT(("Notas<br/>Seguras"))

    ROOT --> AUT["Autenticación"]
    ROOT --> AZ["Autorización"]
    ROOT --> SE["Sesiones"]
    ROOT --> AP["Anti-patrones"]

    AUT --> A1["Contraseña — algo que sabes"]
    AUT --> A2["TOTP — algo que tienes"]
    AUT --> A3["WebAuthn — algo que eres"]
    AUT --> A4["Login en 2 pasos con ticket MFA"]

    AZ --> B1["RBAC: rol admin frente a user"]
    AZ --> B2["ABAC: dueño y departamento"]
    AZ --> B3["Política evaluada en el servidor"]

    SE --> C1["JWT de acceso, 5 min"]
    SE --> C2["Refresh opaco, 7 días"]
    SE --> C3["Rotación en cada uso"]
    SE --> C4["Revocación inmediata vía sid"]

    AP --> D1["Preguntas de seguridad"]
    AP --> D2["Tokens en localStorage"]
    AP --> D3["Sin rate limiting"]

    style AUT fill:#9cf
    style AZ fill:#dfd
    style SE fill:#fc9
    style AP fill:#fdd
```

## Cómo leer esta documentación

- **Si vas a dar la clase**: 03 → 04 → 05 → 06 → 07. Ese es el guion narrativo.
- **Si vas a tocar el código**: 01 → 02 → 08.
- **Si vas a criticar el diseño** (el ejercicio más útil): 07 → 09.
