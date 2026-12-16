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

| | Opción | A favor | En contra |
| --- | --- | --- | --- |
| **A** | **Permisos como capacidades, con una matriz rol → permisos en el dominio; roles leídos en cada petición** | **Cambiar quién puede qué es editar la matriz con su prueba, no 80 controladores; quitar un rol vale en la siguiente petición** | **Una consulta más por petición** |
| B | Roles en las rutas (`@Roles('administrador')`) | Simple al principio | Cada cambio de política toca muchos controladores; mezcla oficio con capacidad |
| C | Roles dentro del token de acceso | Sin consulta | Un rol quitado sigue valiendo hasta 10 minutos; el token crece con cada sede |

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
- **Nombres del equipo.** `gesthor_app` no lee `plataforma.cuentas`: la función definer `equipo_de_empresa()`
  devuelve nombre y correo de las cuentas de la empresa del contexto, y nada más.
- **Administrador.** Da solo roles operativos (recepción, ama de llaves, mantenimiento) en las sedes que
  administra; no toca dueños, administradores ni contadores, ni a sí mismo. Administrador y contador solo los da un
  dueño, y solo un dueño nombra o quita dueños, nunca a sí mismo.

## Consecuencias

- Una consulta indexada más por petición con permiso (`miembros_cuenta_unica` y la llave de `roles_sede`).
- Entre la guarda y la transacción de negocio queda una ventana de milisegundos en la que un rol recién quitado
  todavía vale. Se acepta.
- Hasta #62 los administradores entran sin 2FA; conviene hacer #62 enseguida.
