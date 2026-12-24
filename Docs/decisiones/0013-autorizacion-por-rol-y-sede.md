# ADR-0013: Autorización por rol y sede

- Estado: aceptada (2026-12-16, historia #61).
- Precisa ADR-0005 (contexto y RLS) y ADR-0012 (sesiones). Cierra el punto abierto en
  `Docs/arquitectura/estandar-backend.md` sobre dónde vive la autorización.

## Contexto

Un hotel tiene varias sedes y personas con oficios distintos: la recepcionista de la sede Centro no debe ver la
caja de la sede Playa, y el contador no debe asignar habitaciones. La misma persona puede tener roles distintos en
sedes distintas. El dueño responde por toda la empresa. Hay que decidir dónde se guarda el rol, cómo se decide si
una petición puede hacer algo, y qué pasa cuando a alguien le quitan un rol con la sesión abierta.

## Alternativas

|       | Opción                                                                                                    | A favor                                                                                                                         | En contra                                                                      |
| ----- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **A** | **Permisos como capacidades, con una matriz rol → permisos en el dominio; roles leídos en cada petición** | **Cambiar quién puede qué es editar la matriz con su prueba, no 80 controladores; quitar un rol vale en la siguiente petición** | **Una consulta más por petición**                                              |
| B     | Roles en las rutas (`@Roles('administrador')`)                                                            | Simple al principio                                                                                                             | Cada cambio de política toca muchos controladores; mezcla oficio con capacidad |
| C     | Roles dentro del token de acceso                                                                          | Sin consulta                                                                                                                    | Un rol quitado sigue valiendo hasta 10 minutos; el token crece con cada sede   |

## Decisión

A.

1. **Datos.** El dueño es `miembros.es_dueno` y vale en toda la empresa, también en las sedes futuras: no tiene
   filas de rol. Los demás tienen como mucho un rol por sede en `public.roles_sede` (`administrador`, `recepcion`,
   `ama-de-llaves`, `mantenimiento`, `contador`). Siempre queda al menos un dueño activo: lo comprueba el dominio
   con la empresa bloqueada (`SELECT … FOR UPDATE`) y, como red, un disparador diferido (`GT002`).
2. **Permisos.** `src/compartido/dominio/permisos.ts` define los permisos y la matriz. Cada historia que agrega una
   acción agrega su permiso y las filas de los roles que lo tienen, con su prueba. El dueño tiene todos.
3. **Rutas.** Toda ruta con sesión declara `@Requiere(permiso)` o `@SoloSesion()`. La guarda global
   `AutorizacionGuard` (módulo de empresas) corre después de la de autenticación y falla cerrada: una ruta sin
   declarar responde 403 `acceso.sin_politica`, y `politica-rutas.e2e.test.ts` exige que no haya ninguna y fija la
   lista exacta de `@SoloSesion`.
4. **Sede activa.** Llega en la cabecera `x-gesthor-sede`. Sin ella, sirve la única sede de la persona; con
   varias responde 409 `sede.elegir`. Sede ajena, inexistente, mal escrita o sin rol: el mismo 403
   `acceso.denegado`, para no delatar nada. Cambiar de sede no toca el servidor.
5. **Contexto.** La guarda resuelve en una consulta (con `gesthor_app`, RLS por empresa y el ejecutor sin sede de
   ADR-0012) el miembro, sus sedes y su rol en cada una, y deja `AccesoDePeticion` en la petición. Los casos de uso
   arman con eso el `ContextoEmpresa` (sede activa y sedes permitidas) de ADR-0005.
6. **PIN.** Un token con `amr = pin` (#66) no vale en rutas con permiso hasta que esa historia marque cuáles lo
   aceptan.
7. **Baja.** Dar de baja a alguien revoca sus sesiones en esa empresa (motivo `baja`): al reactivarlo no revive
   un refresh viejo. Su token deja de servir en la siguiente petición.
8. **Auditoría.** Cada cambio del equipo deja un evento en el outbox, solo con ids (`empresas.roles-cambiados`,
   `miembro-desactivado`, `miembro-reactivado`, `dueno-cambiado`). La tabla y la consulta son de #67.

## Excepciones y precisiones

- **RLS de `roles_sede`.** Su política filtra solo por empresa, no por `app.sedes`: esa lista sale de esta misma
  tabla. El alcance por sede lo decide el dominio (`PoliticaEquipo`). `catalogo.test.ts` la lista como excepción.
- **Ejecutor sin sede.** La lectura de accesos (`AccesosPg`) usa el ejecutor de identidad, porque la sede aún no
  se conoce; dependency-cruiser solo lo permite en ese archivo y en la composición del módulo.
- **Nombres del equipo.** Empresas no lee las tablas de identidad. Identidad publica en su `index.ts` el puerto
  `DirectorioCuentas` y lo implementa con la función definer `plataforma.equipo_de_empresa()`, que devuelve nombre
  y correo de las cuentas de la empresa del contexto, y nada más. La función, `sincronizar_pertenencia` y el
  motivo `baja` de `plataforma.sesiones` son de identidad aunque viajen en la migración 0008: las migraciones son
  una sola secuencia para toda la base.
- **Administrador.** Da solo roles operativos (recepción, ama de llaves, mantenimiento) en las sedes que
  administra; no toca dueños, administradores ni contadores, ni a sí mismo. Administrador y contador solo los da un
  dueño, y solo un dueño nombra o quita dueños, nunca a sí mismo. Reactivar a alguien dado de baja también es solo
  del dueño: el sistema no guarda quién dio la baja y un administrador no debe deshacer la de un dueño. En la lista
  del equipo el administrador ve a la gente de sus sedes y a los dueños activos, sin el correo de estos (Ley 1581).
- **Quien actúa se relee.** Los cambios del equipo releen al actor con la empresa bloqueada: si otro lo degradó
  mientras su petición viajaba, actúa con lo que tiene ahora.
- **Orden de las guardas.** NestJS corre las `APP_GUARD` en el orden en que registra los módulos: `IdentidadModule`,
  `EmpresasModule` y `SuscripcionesModule` (sesión, permiso y módulo). `orden-guardas.test.ts` mira los imports de
  `AppModule` y `modulos.e2e.test.ts` el orden real de la app armada.
- **Disparador del último dueño.** `exigir_dueno_activo` corre como invocador, con RLS: un proceso que actualice
  `miembros` sin `app.empresa_id` no ve filas y el cambio falla cerrado.

## Consecuencias

- Una consulta indexada más por petición con permiso (`miembros_cuenta_unica` y la llave de `roles_sede`).
- Entre la guarda y la transacción de negocio queda una ventana de milisegundos en la que un rol recién quitado
  todavía vale. Se acepta.
- Hasta #62 los administradores entran sin 2FA; conviene hacer #62 enseguida.
- La matriz de permisos vive en un solo archivo. Cuando varias historias la toquen a la vez, se parte en un
  catálogo por módulo con un agregador (lo propuso el arquitecto). Desde #64 cada permiso tiene su módulo
  (`MODULO_DE_PERMISO`) y `ModulosGuard`, que corre después de esta guarda, niega si está apagado en la sede
  (ADR-0011); para #63, `AccesosPg` filtrará las sedes inactivas.

## Invitaciones y personal sin correo (#61 parte B)

- **Enlace de un solo uso.** Quien invita (dueño, o administrador con roles operativos en sus sedes) recibe un
  token de 256 bits que la app pone en el fragmento: `/invitacion#token`. La base guarda solo su SHA-256
  (`plataforma.tokens_invitacion`), vale 72 h y reenviar lo reemplaza. No se guarda el correo de la persona: el
  enlace viaja por WhatsApp y quien lo tiene es el invitado. Como mucho 50 invitaciones sin aceptar por empresa,
  vencidas incluidas, porque cada una reserva un usuario.
- **Usuario o correo** (decidido por el dueño del producto). El personal sin correo entra con un usuario corto
  (`ana.brisas`) hecho con su primer nombre y la sede. Es único en todo el sistema (`plataforma.usuarios`)
  porque el inicio de sesión no lleva empresa; si existe se numera (`ana.brisas2`). `cuentas.correo` admite
  NULL y `exigir_pertenencia` exige correo o usuario. `POST /sesion` recibe `identificador`; con `@` busca por
  correo y sin `@` por usuario, con el mismo freno y el mismo error. Quien invita ve el usuario asignado y puede
  deducir que el anterior existe: se acepta, porque no es un dato personal y requiere `equipo.gestionar`.
- **Aceptar.** Una sola función de `gesthor_identidad` (`aceptar_invitacion`, la ejecuta `gesthor_sesion`) crea
  la cuenta o usa la existente, el miembro y sus roles, marca la invitación, quema el token y deja el evento. El
  miembro nuevo solo entra si `registrar_pertenencia` ve la invitación recién aceptada, y `gesthor_app` no puede
  escribir `miembro_id` ni `aceptada_en`: nadie cuelga una cuenta ajena de su empresa. Una cuenta existente se
  une probando su contraseña (con el freno de `/sesion`) y solo si su correo está confirmado (ADR-0012); hasta
  la confirmación de correo (#156) los dueños actuales no pueden unirse a otro hotel. Una invitación aceptada o
  anulada no cambia más (disparador `invitacion_sin_vuelta`).
- **Defensa ante una inyección en `gesthor_app`.** `emitir_token_invitacion` solo emite para una invitación
  pendiente creada por un dueño o administrador activo, y con vigencia de 72 h como mucho. Una inyección con
  `gesthor_app` aún podría crear una invitación a nombre de un dueño: el evento `empresas.invitacion-aceptada`
  queda en el outbox para avisarle (#67).
- **Retiro de vencidas (#170).** Una invitación vencida se ve como «Venció» y se puede renovar durante
  `RETENCION_VENCIDA_MS` (30 días, dominio de empresas); la lista dice cuándo se retira. Pasado ese plazo,
  `PurgarInvitaciones` la anula con `plataforma.purgar_invitaciones`, libera su usuario y deja
  `empresas.invitacion-anulada` con `motivo: 'vencida'`. Ese evento lo firma el **sistema**: usuario
  `00000000-0000-0000-0000-000000000000` y la primera sede de la invitación; ningún consumidor debe atribuirlo a
  una persona. La función toma la invitación con `SKIP LOCKED` antes que su enlace (el mismo orden que anular,
  reenviar y aceptar) y rechaza fechas de menos de 30 días, así una inyección en `gesthor_app` no retira
  invitaciones que aún se pueden renovar. Las funciones que fijan una empresa (`ver_invitacion`,
  `aceptar_invitacion`, `purgar_invitaciones`) guardan el contexto de quien llama al entrar y lo devuelven al
  salir (no con `SET` en la definición: en Neon la migración no puede fijar `app.*` en una función).
- **Turnstile obligatorio (#170).** Los usuarios son predecibles (`nombre.sede`): en producción la API no
  arranca sin `TURNSTILE_SECRETO` (ni con la clave de prueba de Cloudflare), y unirse con una cuenta existente
  muestra el mismo reto que `/sesion` cuando se pasa el tope de intentos.
