# ADR-0012: Autenticación, identidad y sesiones

- Estado: propuesta (2026-12-14, historia #46). Queda aceptada al fusionar su PR.
- La implementan #58 (registro), #59 (inicio de sesión), #61 (roles por sede), #62 (2FA) y el modo
  guiado (#19).

## Contexto

El personal del hotel entra muchas veces al día, a veces en un celular compartido, y no tolera pasos de más.
Al mismo tiempo, una cuenta de dueño robada expone huéspedes, caja y facturas de toda la cadena. Hay que
decidir quién guarda las credenciales, cómo se representa a una persona que trabaja en varias empresas,
cómo vive la sesión entre la app (Cloudflare) y la API (Render), y cómo se corta una sesión robada.

## Alternativas

| | Opción | A favor | En contra |
| --- | --- | --- | --- |
| **A** | **Módulo propio `identidad`: Argon2id, token de acceso corto y refresh rotativo en cookie httpOnly** | **Sin otro servicio que operar ni pagar; PIN del modo guiado y textos en español a la medida; encaja con RLS y `ejecutarEnEmpresa`** | **Somos responsables del código sensible: exige pruebas y revisión de seguridad en cada cambio** |
| B | Keycloak autoalojado | Completo (2FA, SSO, políticas) | Otro servicio Java con base propia en Render; pantallas difíciles de adaptar; el PIN por dispositivo no existe |
| C | Zitadel u otro servicio gestionado | Menos operación | Costo por usuario activo; datos de identidad fuera; el PIN tampoco existe; dependencia en el camino crítico de cada recepción |

## Decisión

A.

### Identidad

- Una **cuenta** es una persona: `plataforma.cuentas` (`id`, correo normalizado único, nombre, hash
  Argon2id, estado, intentos fallidos, `bloqueada_hasta`, secreto TOTP cifrado, `creada_en`). Vive en
  `plataforma` y no por empresa porque el inicio de sesión ocurre antes de saber la empresa, y una persona
  puede trabajar en varias (un contador, un administrador de dos hoteles).
- `gesthor_app` no lee `plataforma.cuentas` directamente. Usa funciones `SECURITY DEFINER` con contrato
  estrecho y `search_path` fijo: crear cuenta, leer la credencial de un correo, registrar un intento y
  cambiar el hash. Su dueño es un rol nuevo, `gesthor_identidad` (`NOLOGIN`, sin `BYPASSRLS`), que solo
  tiene permisos sobre `cuentas` y `sesiones`. Cada función tiene su prueba de permisos.
- La pertenencia a una empresa es un dato de negocio: `miembros` (`empresa_id`, `cuenta_id`, estado) con
  RLS por `empresa_id`. Los roles por sede (#61) cuelgan del miembro. Saber en qué empresas está una cuenta
  al entrar es otra función de `gesthor_identidad`, que solo devuelve ids y nombres de esas empresas. Para
  eso `miembros` tiene una política de lectura exclusiva de ese rol, filtrada por la cuenta que pide.
- Contraseñas: Argon2id con los parámetros mínimos de OWASP (19 MiB, 2 iteraciones, paralelismo 1), al
  menos 10 caracteres, sin reglas de composición, y rechazo de las 10 000 más comunes. Se rehace el hash al
  entrar si los parámetros subieron.

### Sesión

- **Token de acceso:** JWT EdDSA (Ed25519) de 10 minutos con `sub` (cuenta), `emp` (empresa), `sid`
  (sesión) y `jti`. No lleva roles ni sedes: se leen en cada petición, para que quitar un permiso valga de
  inmediato. Vive solo en memoria del navegador, nunca en `localStorage`.
- **Refresh:** 256 bits aleatorios, guardado como SHA-256 en `plataforma.sesiones` con familia, dispositivo,
  IP aproximada y vencimientos (12 horas de inactividad, 30 días como máximo). Viaja en la cookie
  `__Host-gesthor_sesion` (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`). Cada uso lo rota.
- **App y API en el mismo sitio.** Una cookie `SameSite=Strict` solo viaja si la app y la API comparten
  sitio; hoy no lo comparten (`*.workers.dev` y `*.onrender.com`). Cómo se logra (dominio propio o proxy
  `/api` en el Worker del frontend) lo decide la persona antes de #59; el resto de este ADR no cambia.
- **CSRF:** además de `SameSite=Strict`, renovar y cerrar sesión exigen `Origin` exacto de la app y la
  cabecera `x-gesthor-csrf`, que un formulario de otro sitio no puede poner.

### Cómo se corta una sesión robada

- Reusar un refresh ya rotado revoca **toda su familia** y avisa al dueño de la cuenta.
- Cerrar sesión revoca el refresh en el servidor. Cambiar la contraseña, activar 2FA o «cerrar todas mis
  sesiones» revoca todas las familias de la cuenta.
- Un token de acceso robado vale como mucho 10 minutos y no sirve para renovar.
- Bloqueo progresivo por cuenta (1, 2, 4… hasta 15 minutos tras 5 fallos) y límite por IP con el limitador
  existente. El mensaje de error nunca dice si el correo existe.

### Segundo factor (#62)

- TOTP obligatorio para dueño y administradores antes de su segunda sesión; opcional para el resto.
- El secreto se guarda cifrado con AES-256-GCM, con una llave de `CLAVE_CIFRADO_IDENTIDAD` (Render, nunca en
  el repositorio) y la cuenta como dato asociado. Diez códigos de recuperación de un solo uso, con hash.

### PIN del modo guiado

- Solo en un **dispositivo de confianza**: un administrador lo inscribe y el dispositivo recibe su propio
  refresh, atado a una sede. Sin dispositivo inscrito no hay PIN.
- PIN de 4 a 6 dígitos por persona, con hash Argon2id. Cinco fallos seguidos bloquean el PIN de esa persona
  en ese dispositivo y piden la contraseña.
- La sesión por PIN tiene alcance limitado: check-in, check-out, tareas de camarera y consultas de su sede.
  Nada de caja, anulaciones, configuración ni datos de otras sedes. Vence a los 15 minutos sin uso.

### Registro (#58)

- El registro público crea en una sola transacción la cuenta, la empresa, su primera sede y el miembro
  dueño. El NIT se valida con su dígito de verificación y es único entre todas las empresas.
- Protegido por límite por IP. Antes de abrir el registro a Internet se agrega Cloudflare Turnstile.
- La verificación del correo llega con el Worker de notificaciones; mientras tanto la cuenta queda
  `sin-verificar` y no puede pasar al primer cobro real.

## Consecuencias

- Dependencias nuevas en el backend: `@node-rs/argon2` (binario precompilado, sin `postinstall`) y `jose`.
  Las revisa el agente de seguridad.
- Secretos nuevos en Render: la llave privada Ed25519 de los tokens y `CLAVE_CIFRADO_IDENTIDAD`. Se crean
  en el despliegue como `SECRETO_BORDE` (ADR-0010) y admiten una anterior para rotar.
- Todo cambio en `identidad` pasa por el agente de seguridad y trae pruebas de ataque: reuso de refresh,
  CSRF, enumeración de correos, fuerza bruta y PIN fuera de su alcance.
