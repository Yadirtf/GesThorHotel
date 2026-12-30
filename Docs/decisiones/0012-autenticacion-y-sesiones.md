# ADR-0012: Autenticación, identidad y sesiones

- Estado: aceptada (2026-12-14, historia #46, PR 150).
- La implementan #58 (registro), #59 (inicio de sesión), #61 (roles por sede), #62 (2FA), #63 (sedes) y el
  modo guiado (#19).
- Precisa ADR-0005 §1 y §2 (ver «Excepciones y precisiones»).

## Contexto

El personal del hotel entra muchas veces al día, a veces en un celular compartido, y no tolera pasos de más.
Al mismo tiempo, una cuenta de dueño robada expone huéspedes, caja y facturas de toda la cadena. Hay que
decidir quién guarda las credenciales, cómo se representa a una persona que trabaja en varias empresas,
cómo vive la sesión entre la app (Cloudflare) y la API (Render), y cómo se corta una sesión robada.

## Alternativas

|       | Opción                                                                                   | A favor                                                                                                                              | En contra                                                                                                                     |
| ----- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| **A** | **Módulo propio: Argon2id, token de acceso corto y refresh rotativo en cookie httpOnly** | **Sin otro servicio que operar ni pagar; PIN del modo guiado y textos en español a la medida; encaja con RLS y `ejecutarEnEmpresa`** | **Somos responsables del código sensible: exige pruebas de ataque y revisión de seguridad en cada cambio**                    |
| B     | Keycloak autoalojado                                                                     | Completo (2FA, SSO, políticas)                                                                                                       | Otro servicio Java con base propia en Render; pantallas difíciles de adaptar; el PIN por dispositivo no existe                |
| C     | Zitadel u otro servicio gestionado                                                       | Menos operación                                                                                                                      | Costo por usuario activo; datos de identidad fuera; el PIN tampoco existe; dependencia en el camino crítico de cada recepción |

## Decisión

A.

### Módulos y capas

- `modulos/identidad/`: cuentas, contraseñas, sesiones, 2FA, dispositivos y PIN. Exporta por su `index.ts`
  los casos de uso y la guarda de autenticación, nunca su infraestructura.
- `modulos/empresas/`: empresas, sedes y miembros; dueño de #58 y #63. El caso de uso `RegistrarEmpresa`
  vive aquí y llama a `identidad` por su `index.ts`, dentro de la misma transacción de `ejecutarEnEmpresa`,
  con los ids generados antes para cumplir el `WITH CHECK` y el disparador de la outbox.
- Argon2 (`@node-rs/argon2`, binario precompilado sin `postinstall`) y `jose` quedan detrás de puertos. Una
  regla de dependency-cruiser, con su fixture, solo los deja en `identidad/infraestructura`.

### Identidad

- Una **cuenta** es una persona: `plataforma.cuentas` (`id`, correo normalizado único, nombre, hash Argon2id,
  estado, `creada_en`). El secreto TOTP vive aparte, en `plataforma.segundos_factores` (ver Segundo factor). No es por empresa porque el inicio de sesión ocurre antes de
  saber la empresa, y una persona puede trabajar en varias (un contador, un administrador de dos hoteles).
- La pertenencia a una empresa es dato de negocio: `miembros` (`empresa_id`, `cuenta_id`, estado), con su
  única política de RLS por empresa. Para saber en qué empresas está una cuenta al entrar existe
  `plataforma.pertenencias (cuenta_id, empresa_id)`, que se llena en la misma transacción que crea el miembro.
- El NIT es único entre todas las empresas mediante `plataforma.nits_registrados (nit)`, reservado en la
  misma transacción del registro. La misma tabla sirve para «una prueba por módulo y NIT» (ADR-0011).
- Contraseñas: Argon2id con los parámetros mínimos de OWASP (19 MiB, 2 iteraciones, paralelismo 1), de 10
  a 128 caracteres, sin reglas de composición, rechazando las 10 000 más comunes. El hash se rehace al
  entrar si los parámetros subieron. Si el correo no existe, se calcula igual un hash ficticio para que el
  tiempo de respuesta no lo delate.

### Acceso a las tablas de plataforma

- `gesthor_app` no lee ni escribe `cuentas`, `sesiones`, `pertenencias` ni `nits_registrados`. Usa funciones
  `SECURITY DEFINER` con `search_path` fijo cuyo dueño es un rol nuevo, `gesthor_identidad` (`NOLOGIN`, sin
  `BYPASSRLS`, sin miembros). Las tablas son del dueño de las migraciones; `gesthor_identidad` solo tiene
  los permisos que sus funciones necesitan.
- Ninguna función actúa sobre una cuenta elegida libremente por la API:
  - leer la credencial recibe un correo y devuelve el hash solo para compararlo;
  - cambiar el hash exige el hash vigente o un token de restablecimiento de un solo uso;
  - listar empresas y revisar sesiones leen la cuenta de `app.cuenta_id`, que solo fija la capa de sesión
    tras validar el token.
- Una prueba mantiene la lista cerrada de funciones `SECURITY DEFINER` de todos los esquemas, y las de roles
  y permisos de plataforma incluyen a `gesthor_identidad` y sus `EXECUTE`.

### Sesión

- **Token de acceso:** JWT EdDSA (Ed25519) de 10 minutos. Lleva `alg` fijo, `iss`, `aud`, `kid` (para rotar),
  `sub` (cuenta), `emp` (empresa), `sid` (sesión), `amr` (`pwd`, `otp` o `pin`) y `jti`. No lleva roles ni
  sedes. En cada petición, dentro de la transacción y tras fijar `app.empresa_id`, la API comprueba que la
  sesión `sid` siga viva y que el miembro esté activo, y lee sus sedes y roles. Así, revocar o quitar un
  permiso vale de inmediato. Vive solo en memoria del navegador, nunca en `localStorage`.
- **Sede activa:** llega en la cabecera `x-gesthor-sede` y se valida contra las sedes del miembro. Cambiar
  de empresa pide un token nuevo; la sesión guarda la empresa vigente.
- **Refresh:** 256 bits aleatorios, guardado como SHA-256 en `plataforma.sesiones` con familia, empresa,
  dispositivo e IP aproximada; vence tras 12 horas sin uso y a los 30 días como máximo. Viaja en la cookie
  `__Host-gesthor_sesion` (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`). Cada uso lo rota. Para
  pestañas simultáneas, el refresh anterior se acepta 30 segundos y solo devuelve el mismo par ya emitido.
- **App y API en el mismo sitio.** Una cookie `SameSite=Strict` solo viaja si la app y la API comparten
  sitio; hoy no lo comparten (`*.workers.dev` y `*.onrender.com`). La persona decidió el 2026-12-14 un
  dominio propio (p. ej. `app.dominio.co` y `api.dominio.co`), no un proxy. Mientras no exista, el inicio de
  sesión funciona en desarrollo pero no en producción. Los archivos que suben los usuarios se sirven desde
  otro dominio registrable.
- **CSRF y XSS:** iniciar sesión, renovar y cerrar sesión exigen el `Origin` exacto de la app y la cabecera
  `x-gesthor-csrf`. La app mantiene su CSP estricta (sin `unsafe-inline` en scripts), porque un XSS anularía
  ambas defensas.

### Cómo se corta una sesión robada

- Reusar un refresh ya rotado (fuera de los 30 s, y salvo la respuesta perdida de ADR-0040) revoca toda su familia y deja un aviso en la cuenta, que
  la app muestra al entrar; el correo llega con el Worker de notificaciones.
- Cerrar sesión revoca el refresh. Cambiar la contraseña, el correo o la 2FA, o «cerrar todas mis sesiones»,
  revoca todas las familias de la cuenta. Como la API revisa `sid` en cada petición, el token de acceso
  también deja de valer al instante.
- Fuerza bruta: el freno es por la pareja cuenta e IP (1, 2, 4… hasta 15 minutos tras 5 fallos) más un límite
  por IP. Bloquear a un tercero a propósito queda acotado a esos 15 minutos, y el dueño con 2FA puede entrar
  desde otra red. El mensaje de error nunca dice si el correo existe.

### Segundo factor (#62)

- TOTP obligatorio para dueño y administradores. Si aún no lo tienen, su sesión solo sirve para inscribirlo.
  Se exige en cada emisión de token según el rol en `emp`; ascender a alguien a administrador revoca sus
  sesiones.
- Un mismo código TOTP no se acepta dos veces. TOTP y códigos de recuperación tienen su propio límite de
  intentos. Diez códigos de recuperación de un solo uso, con hash.
- Quitar la 2FA o cambiar el correo o la contraseña pide de nuevo contraseña y TOTP. Restablecer la
  contraseña por correo no salta el TOTP.
- El secreto se guarda cifrado con AES-256-GCM con la llave `CLAVE_CIFRADO_IDENTIDAD` (en Render, nunca en el
  repositorio), usando la cuenta como dato asociado.

Precisiones al implementarlo (2026-12-16):

- Tablas: `plataforma.segundos_factores` (una fila por cuenta con la app conectada: secreto cifrado, huella
  de la llave, último paso usado y freno), `plataforma.codigos_recuperacion` (SHA-256 de `cuenta_id:código`)
  y `plataforma.desafios_acceso`, el paso entre la contraseña y el código: de un solo uso, 5 intentos,
  `verificar` 5 min o `inscribir` 15 min (guarda el secreto nuevo hasta confirmarlo). Un solo desafío vivo
  por cuenta. No hay «sesión que solo sirve para inscribirse»: `POST /sesion` responde `abierta`,
  `segundo-factor` o `inscribir-segundo-factor`, y la sesión (método `otp`) se abre con
  `POST /sesion/segundo-factor` o `/sesion/segundo-factor/activar`.
- La base es la red: `abrir_sesion` solo abre sesiones `pwd` y rechaza (GT003) a quien debe dar el código;
  `rotar_sesion` y `sesion_vigente` dejan de aceptar las que no son `otp` en cuanto la cuenta lo exige (en vez
  de revocar al ascender).
- El freno es por cuenta y cuenta el intento antes de comprobar el código, bajo el bloqueo de su fila: desde
  el quinto, 1, 2, 4… hasta 60 minutos. Solo un acierto lo olvida.
- TOTP RFC 6238 propio sobre `node:crypto` (SHA-1, 30 s, 6 cifras, ±1 paso). Llave derivada por HKDF-SHA256;
  la huella guardada dice con qué llave se cifró cada secreto.
- Rotar `CLAVE_CIFRADO_IDENTIDAD`: pasar la vigente a `CLAVE_CIFRADO_IDENTIDAD_ANTERIOR` y poner la nueva.
  Hoy nada vuelve a cifrar los secretos viejos, así que la anterior no se puede quitar mientras quede uno
  cifrado con ella (pendiente: recifrar al verificar). Sin la llave, o sin poder descifrar, la API responde
  503 y lo avisa al arrancar. El despliegue la crea solo si falta, antes de migrar, y nunca la reemplaza: si
  no puede confirmar con Render que no existe, falla. Guárdala también en el gestor de contraseñas.
- Riesgo aceptado hasta tener correo (#156): quien roba la contraseña de un dueño que aún no conectó su app
  puede conectar la suya primero. Mitigación pendiente: avisar por correo al activar y restablecer por otro
  dueño o soporte (#62 parte 2, #118).

### Dispositivos compartidos y PIN del modo guiado

- Un **dispositivo de confianza** lo inscribe un administrador y queda atado a una sede, con su propia cookie
  y un vencimiento de 90 días; se revoca desde la administración.
- En un dispositivo inscrito, cualquier sesión (con PIN o con contraseña) vence a los 15 minutos sin uso,
  para que no quede abierta para la siguiente persona.
- PIN de 6 cifras por persona y hotel, con hash Argon2id. Lo que lo protege es el bloqueo y el dispositivo
  inscrito, no el hash. Cada persona lo crea en «Tu cuenta» con su contraseña; nadie lo asigna ni lo ve.
  Se rechazan los que se prueban primero: seguidas, repetidas, parejas o bloques de tres (`esPinObvio`).
- Dueños, administradores y quien tenga conectada la app de códigos no usan PIN: siempre dan el segundo factor.
- Cinco fallos en 24 horas bloquean el PIN de esa persona en ese dispositivo; veinte, el PIN de todos en ese
  dispositivo. El intento se cuenta antes de comparar, para que una ráfaga no pase del tope, y con el cupo de
  Argon2 ya tomado, para que un 503 no gaste ninguno; un acierto devuelve solo el suyo. Los dos bloqueos quedan
  en la actividad. La persona se desbloquea entrando ahí con su contraseña o creando un PIN nuevo.
- Quien sube a administrador deja de entrar con PIN en el acto, también con la sesión abierta. Si vuelve a su rol sin
  haber conectado la app, su mismo PIN sirve otra vez: es suyo y lo creó con su contraseña. Dejar el hotel o
  conectar la app sí lo borran.
- Riesgo aceptado: volver a marcar el dispositivo empieza sus topes de cero. Solo puede el dueño o el
  administrador, y queda en la actividad.
- Crear un PIN tiene su propio freno de contraseñas equivocadas: quien encuentra una sesión abierta no la
  puede usar para adivinar la contraseña. Cambiarlo, quitarlo o dejar el hotel cierra las sesiones con PIN.
- El token con `amr=pin` se rechaza por defecto con 403 `cuenta.requiere_contrasena`: solo pasa por las rutas
  marcadas `@PermitidoConPin`, y solo en la sede del dispositivo. Hoy son su perfil, su acceso, la
  disponibilidad, las políticas, crear y ver reservas, y buscar por número exacto o registrar un huésped
  (#80, ADR-0017); check-in, check-out y tareas se suman con su historia. Nunca caja,
  anulaciones, configuración, otras sedes ni documentos y firmas de huéspedes (Ley 1581). La lista cerrada
  vive en `backend/test/e2e/pin.e2e.test.ts`: sumar una ruta es una decisión de seguridad.
- La app pide la contraseña dentro de la misma pantalla y sigue donde iba. La lista de nombres del turno solo
  la ve quien tiene la cookie del dispositivo.
- Pendiente: cuando exista el cambio de contraseña, debe borrar también los PIN de la cuenta.

### Registro (#58)

- El registro público crea en una sola transacción la cuenta, la empresa, la reserva del NIT, su primera
  sede, el miembro dueño y su pertenencia. El NIT se valida con su dígito de verificación.
- **No abre sesión**: responde 201 y la app lleva al inicio de sesión (#59). Así #58 no depende del sitio de
  la cookie.
- Tiene límite por IP y no se abre a Internet en producción sin Cloudflare Turnstile.
- Un NIT ya registrado se rechaza con un mensaje que ofrece reclamarlo por soporte (el NIT de una empresa es
  público en el RUES). Mientras no exista el Worker de notificaciones, un correo ya registrado se informa
  para que la persona inicie sesión; cuando exista, la respuesta será neutra y el aviso llegará por correo.
- La cuenta queda `sin-verificar` hasta confirmar el correo: no puede pasar al primer cobro real ni aceptar
  invitaciones, y vence si no se verifica en 7 días.

### Precisiones al implementarlo (#59)

- **Gracia de 30 s:** en vez de guardar el par ya emitido (habría que guardar el refresh en claro), el
  refresh anterior responde 409 `sesion.reintentar`. La otra pestaña ya dejó la cookie nueva en el mismo
  navegador, así que la app solo reintenta. Fuera de los 30 s es reuso y revoca la sesión, salvo
  que la cookie nueva nunca se haya usado (ADR-0040).
- **Familia = sesión:** cada fila de `plataforma.sesiones` es una familia; su refresh vigente es el único
  hash guardado ahí y los ya usados van a `plataforma.refresh_usados`. El reuso queda con
  `motivo_revocacion = 'reuso'`; el aviso en la app y el correo llegan con las notificaciones.
- **Rol propio para emitir sesiones (`gesthor_sesion`):** `app.usuario_id` lo fija el mismo rol que llama a
  `abrir_sesion`, así que no basta como frontera. Solo `gesthor_sesion`, con su conexión
  `DATABASE_URL_SESION` que usa solo la capa de sesión, puede leer credenciales y abrir, rotar o cerrar
  sesiones, y lleva los frenos. `gesthor_app` solo ejecuta `sesion_vigente` y `mi_cuenta`. Una inyección SQL
  en un módulo de negocio no puede emitir sesiones ni leer hashes. Las pruebas de ataque lo verifican.
- **Rutas cerradas por defecto:** la guarda global exige sesión en toda ruta salvo `@Publica()` (salud,
  registro, iniciar, renovar y cerrar sesión) y `@SoloBorde()`. Una prueba recorre las rutas y exige esa
  lista exacta de públicas. `IdentidadModule` se importa en `AppModule`.
- **`amr` al renovar:** la sesión guarda `metodo` (`pwd`, `otp` o `pin`) y el token renovado lo conserva, así
  que una sesión de PIN nunca pasa a valer como contraseña.
- **Fuerza bruta:** comprobar el bloqueo, contar el intento y abrir el bloqueo es una sola sentencia atómica
  que corre antes de calcular Argon2: en una ráfaga en paralelo, los intentos que llegan tras el 5.º fallo ni
  comprueban la contraseña, tampoco la correcta. Los fallos se olvidan 15 minutos después del último fallo o
  del fin del último bloqueo, lo que llegue después. Una prueba compara el freno en SQL con el del dominio. La IPv6 cuenta por su /64, tanto en
  el freno como en el límite por IP (10 intentos por minuto en `POST /sesion`, 30 en `/sesion/renovar`).
  La clave del freno es el SHA-256 de correo e IP. El tope suave por correo desde cualquier IP llegó con #153
  (ver abajo).
- **IP aproximada:** la sesión guarda la IPv4 /24 o la IPv6 /48, no la dirección exacta (Ley 1581).
- **Iniciar sesión con otra sesión en el navegador** cierra la anterior en el servidor (equipos compartidos).
- **Llave:** `CLAVE_SESION` es una semilla Ed25519 de 64 hex que el despliegue crea en Render;
  `CLAVE_SESION_ANTERIOR` permite rotar. Sin ella, en producción las rutas de sesión responden 503; fuera de
  producción la API genera una al arrancar.
- **Varias empresas:** si la cuenta pertenece a más de una, iniciar sesión responde 409
  `sesion.elegir_empresa` y la elección llega con `empresaId`. La pantalla para elegir es de #61.

### Precisiones al implementarlo (#153, antes de abrir el registro)

- **Turnstile:** el servidor verifica cada token en `siteverify` de Cloudflare y exige que venga de la acción
  del formulario (`registro` o `sesion`) y de un host de `ORIGENES_CORS`. Falla cerrado si Cloudflare no
  responde. El registro lo exige siempre, después de validar la empresa y antes del hash. Desde #170 la API
  no arranca en producción sin `TURNSTILE_SECRETO`, abierto o no el registro: los usuarios del personal son
  predecibles (`nombre.sede`) y sin Turnstile no habría tope por identificador, ni al entrar ni al aceptar una
  invitación con una cuenta existente. Fuera de producción, sin secreto, no se exige y no hay tope por
  correo, solo el freno por pareja. La app carga el script solo al pintar el reto, y la CSP permite `challenges.cloudflare.com` en
  `script-src` y `frame-src`.
- **Tope suave por correo:** `plataforma.topes_correo` cuenta, en un upsert atómico y antes del hash, cada
  intento con ese correo desde cualquier IP, exista o no la cuenta. Pasados 10, cada intento responde 428
  `sesion.verificacion_requerida` hasta que traiga un token válido, aunque la contraseña sea la buena. Se
  olvida una hora después del último intento, y entrar bien descuenta su propio intento. No bloquea: un
  tercero no puede dejar fuera al dueño. El freno por pareja corre antes y, si bloquea, el intento no cuenta.
- **Semáforo de Argon2:** a lo sumo 4 cálculos a la vez por instancia (76 MiB), hasta 32 en espera y como
  mucho 2 s; pasado eso, 503 `servicio.saturado` con `Retry-After`. No se reporta a Sentry. Iniciar sesión
  comprueba el cupo antes de contar el intento: en una ola de peticiones, quien recibe 503 no suma al freno
  ni al tope. Queda pendiente un límite por /48 y pedir el reto mientras el semáforo esté lleno (#157).
- **Purga:** cada minuto mientras haya trabajo y hasta cada hora sin él, en lotes de 1000 con `SKIP LOCKED`,
  `gesthor_sesion` borra los frenos sin bloqueo olvidados (15 min), los topes sin intentos en una hora y,
  por `plataforma.purgar_sesiones` (definer de `gesthor_identidad`), las sesiones vencidas o revocadas hace
  más de 30 días con sus `refresh_usados`. `gesthor_sesion` no tiene `DELETE` sobre las sesiones.
- **Contraseñas comunes:** las de 10 a 128 caracteres de las 100 000 más usadas según el NCSC (unas 9 100),
  más las propias en español, en `dominio/datos/contrasenas-filtradas.json`.
- **Cuentas sin verificar:** vencer a los 7 días necesita primero el correo de confirmación; queda en #156.

### Gestionar la verificación (#176)

- **Reautenticación.** Generar códigos de recuperación, cambiar de celular y restablecer a otro piden otra vez
  contraseña y código (de la app o de recuperación). El intento se cuenta antes en el mismo freno de la cuenta
  que el segundo paso de entrar (`contar_reautenticacion`), y la base vuelve a confirmar bajo bloqueo que el
  hash no cambió, que el paso es nuevo o que el código de recuperación no se usó (`probar_reautenticacion`,
  interna). Un rechazo responde 403 `cuenta.reautenticacion_invalida`, nunca 401: la sesión sigue sirviendo.
  Una sesión de PIN no puede intentarlo (403 `cuenta.requiere_contrasena`).
- **Cambio de celular.** Desafío nuevo `reinscribir` (15 minutos, 5 intentos) con el secreto nuevo cifrado; el
  celular anterior sirve hasta confirmar con el primer código del nuevo. Confirmar actualiza el factor (nunca
  lo inserta, así que no revive uno restablecido) y cierra las demás sesiones de la cuenta.
- **Restablecer.** Solo un dueño activo (`equipo.restablecer_verificacion`, fuera de la matriz), nunca a sí
  mismo, solo a un miembro activo que sea dueño o administrador (a quien el rol se la exige: a los demás
  quitarla los dejaría entrando solo con contraseña) y nunca a una cuenta con pertenencias en otra empresa.
  Borra el factor (los códigos caen en cascada), gasta sus desafíos y revoca todas sus sesiones. Un error de
  regla con credenciales válidas no cierra el freno del dueño.
- **Orden de bloqueo.** Todas las funciones toman primero los desafíos de la cuenta y luego los factores, en
  orden de `cuenta_id`, igual que 0012, para que un inicio de sesión en curso no se trabe con ellas.
- **Límite conocido.** La comprobación en la base protege contra carreras y reuso de códigos, no contra la
  conexión `gesthor_sesion` comprometida: esa conexión ya lee hashes y fija `app.usuario_id`.

### Dispositivos compartidos (#203)

- **Qué es.** El computador, la tableta o el celular que usan varias personas del turno. Lo marca un dueño o quien
  administra la sede, desde el propio dispositivo, por 90 días y con tope de 20 por sede. Queda atado por la cookie
  `__Host-gesthor_dispositivo` (`HttpOnly`, `SameSite=Strict`); la base guarda solo su hash.
- **La cookie no abre nada.** Solo hace más corta la sesión que se abra ahí. Perderla o borrarla deja la sesión con los
  plazos de siempre; por eso el PIN (#66) solo servirá con ella.
- **Se cierra a los 15 minutos sin uso.** El límite lo hace cumplir la base: `sesion_vigente` y `rotar_sesion` comparan
  `sesiones.activa_en`. En la base son 16, porque el uso se anota a lo sumo una vez por minuto y no debe cortar
  antes de lo que la app promete. Renovar el token no cuenta como uso, o la pestaña olvidada se mantendría abierta sola.
  Tampoco una consulta que la app repite sola: su ruta lleva `@SinContarUso()` (#81, ADR-0018). Las dos rutas del
  estado de las habitaciones se abren con PIN: es lo que más se hace durante el turno. También ver la cuenta de una
  reserva y agregarle consumos; registrar un pago, no (#86, ADR-0024).
- **La app lo dice antes.** Cuenta tocar, escribir o desplazarse, entre todas las pestañas; avisa en el último minuto y
  cierra. Como se puede escribir mucho rato sin pedir nada, si hubo uso le pregunta a la API quién es cada minuto. Lo
  que no se guardó se pierde a propósito: la pantalla puede tener datos de huéspedes.
- **Entre pestañas.** Cerrar en una olvida lo cargado en las demás, porque la cookie ya puede ser de otra persona. Si la
  API no confirmó un cierre, o el dispositivo llevaba más de 15 minutos quieto, abrir la app cierra en vez de recuperar.
- **Quitarlo** cierra las sesiones de esa empresa abiertas en él, menos la de quien lo quita. Marcar uno que ya lo era
  reemplaza al anterior, aunque sea de otra sede que esa persona no administra: tiene el dispositivo en la mano.
- **De otra empresa.** Quien trabaja en dos hoteles puede entrar al otro desde ahí: el límite vale igual, pero no se dice
  el nombre que le puso el primero.

### Excepciones y precisiones a ADR-0005

- §1: las funciones `SECURITY DEFINER` de `gesthor_identidad` corren antes de conocer la empresa, así que no
  pueden filtrar por ella. Es una excepción explícita, acotada por los contratos de arriba y vigilada por la
  lista cerrada de la prueba.
- §2: la empresa sale de `emp`; las sedes permitidas se leen de los roles del miembro en la transacción, no
  del token; la sede activa llega en `x-gesthor-sede` y se valida contra ellas.

## Consecuencias

- Dependencias nuevas en el backend: `@node-rs/argon2` y `jose`. Las revisa el agente de seguridad.
- Secretos nuevos en Render: la llave privada Ed25519 de los tokens (`CLAVE_SESION`, desde #59) y
  `CLAVE_CIFRADO_IDENTIDAD` (#62). Se crean en el despliegue como `SECRETO_BORDE` (ADR-0010) y admiten una
  anterior para rotar.
- Todo cambio en `identidad` pasa por el agente de seguridad y trae pruebas de ataque: reuso de refresh,
  CSRF, enumeración, fuerza bruta, PIN fuera de su alcance y funciones definer con cuentas ajenas.
