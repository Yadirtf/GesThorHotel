# ADR-0011: Catálogo de módulos y derechos por empresa y sede

- Estado: aceptada (2026-12-14, historia #45, PR 148).
- La implementan #60 (catálogo y cálculo), #64 (derechos y guarda), #68 (menú), #74 (pruebas por
  tiempo), #77 (armador de plan) y #82 (cambios de plan).
- Amplía `Docs/arquitectura/arquitectura-limpia.md`: el dominio del backend, del frontend y de los
  Workers puede importar `@gesthor/catalogo`, además de `@gesthor/dominio`.
- **[ADR-0020](0020-planes-y-precios-desde-la-consola.md) reemplaza lo que aquí se dice de precios**: ya no van en el
  catálogo, sino en la oferta que se publica desde la consola. Lo demás sigue vigente.
- Precisa ADR-0005 §5: el catálogo de módulos ya no es una tabla de `plataforma`.

## Contexto

GesThorHotel se vende por módulos: un núcleo que todo hotel tiene y módulos opcionales (POS, lavandería,
motor de reservas, eventos…). El mismo catálogo lo leen la landing y el armador de plan (#77), la consola
SaaS (#20), la API que cobra (#7) y el menú del hotel (#68). Si cada uno guarda su lista o calcula el precio
a su manera, el hotel ve un precio en la landing y paga otro. Además hay que decidir qué pasa con los datos
cuando un módulo se apaga, se vence una prueba o el hotel deja de pagar.

## Alternativas

**Dónde vive el catálogo**

|       | Opción                                                                                | A favor                                                                                                                           | En contra                                                                                           |
| ----- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **A** | **Paquete del workspace `@gesthor/catalogo`: datos y reglas como código, versionado** | **Una sola fuente para landing, consola, API y Workers; cada cambio de precio pasa por PR, pruebas y revisión; funciona sin red** | **Cambiar un precio exige desplegar**                                                               |
| B     | Tabla en PostgreSQL editable desde la consola                                         | Precio sin desplegar                                                                                                              | La landing estática necesita una API para mostrar precios; un error de digitación cobra mal a todos |
| C     | Archivo JSON en un bucket                                                             | Sin desplegar                                                                                                                     | Sin tipos ni pruebas; otra pieza que asegurar                                                       |

**Cómo se guardan los derechos**

|        | Opción                                                                                  | A favor                                                                                    | En contra                                                  |
| ------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| I      | Una columna `modulos text[]` en la sede                                                 | Simple                                                                                     | Sin historia ni vencimientos; no se sabe quién lo encendió |
| **II** | **Bitácora de movimientos solo de inserción, y el estado vigente calculado desde ella** | **Auditoría, pruebas por tiempo y regalos con el mismo modelo; nada que editar ni borrar** | **Una consulta más elaborada para el estado**              |

## Decisión

A y II.

### El catálogo (`paquetes/catalogo`, #60)

- `@gesthor/catalogo` es **política comercial de la plataforma**, no dominio transversal: por eso no entra en
  `@gesthor/dominio` (ADR-0007). Es un paquete ESM igual que aquel y solo depende de él; ESLint lo exige y
  dependency-cruiser y eslint-plugin-boundaries lo permiten, con su fixture, en las capas que ya aceptan
  `@gesthor/dominio`. Agregarle algo pasa por el agente `arquitecto`.
- Un **módulo** tiene `codigo` estable (`kebab-case`), nombre, descripción corta, `tipo` (`nucleo` u
  `opcional`), `estado` (`disponible` o `proximamente`), su épica, sus `dependencias` y su **precio mensual
  por sede** en `Dinero` COP; el catálogo valida que no tenga centavos. Dos formas de precio:
  - `por-habitacion`: valor por habitación con un mínimo por sede. Lo usa el núcleo ($6.000 por habitación,
    mínimo $99.000).
  - `fijo`: valor fijo por sede. Lo usan los módulos opcionales.
- El **núcleo** siempre está en el plan y no se puede quitar.
- Cada **versión** del catálogo (`AAAA-MM-DD` desde la que rige) se publica una vez y no cambia nunca: una
  prueba guarda la huella de cada versión publicada y falla si se edita. Un precio nuevo es una versión
  nueva. Una suscripción guarda la versión con la que se contrató (#82). Los códigos retirados quedan en
  una lista y una prueba impide reutilizarlos.
- Las dependencias forman un grafo sin ciclos; una prueba lo verifica sobre el catálogo real, junto con
  que toda dependencia exista y que un módulo disponible no dependa de uno `proximamente`.
- Mientras #43 no fije los precios, el catálogo lleva la marca `provisional`.

### El precio (#60)

- `cotizarPlan(catalogo, plan)` recibe las sedes (habitaciones de cada una) y los módulos de cada sede, y
  devuelve líneas por sede y módulo, subtotal, IVA y total en `Dinero`. Es la única función que calcula
  precios: la landing, la consola, la API y el cobro la llaman igual.
- Un plan que activa un módulo sin sus dependencias, repite un módulo, usa un código desconocido o un módulo
  `proximamente`, o trae una sede sin habitaciones, devuelve un error de dominio en vez de un precio.
- En el navegador `cotizarPlan` solo muestra. **Lo que se cobra lo calcula el núcleo**: cuenta las
  habitaciones desde el inventario de cada sede en cada ciclo (nunca las que declara el cliente), usa la
  versión contratada y fija el monto que va a Wompi. Al llegar el webhook se comparan monto en centavos,
  moneda y referencia antes de otorgar nada.
- **Dónde vive el número de habitaciones (#160).** La sede no lo guarda: el registro no lo pide. Hay tres
  datos distintos y cada uno tiene su dueño: las habitaciones **declaradas** para cotizar van en la orden
  de alta de cada sede (#75), junto a la versión del catálogo; las **reales** son las filas activas de la
  tabla de habitaciones de la sede (#65, #78), y se cuentan, nunca se copian en un contador; las
  **facturadas** las fija cada ciclo de cobro al contar el inventario y quedan en el cargo, que no se edita.
- El IVA es una tasa de cada versión del catálogo (`Porcentaje`). Se calcula una vez sobre el subtotal y se
  redondea a pesos con redondeo comercial.
- **La tasa de IVA no está confirmada.** La DIAN trata la computación en la nube, incluido el modelo SaaS,
  como servicio excluido (art. 476 E.T., Oficio 13566 de 2026), y deja al contribuyente verificar si su
  servicio encaja. Cobrar IVA a un servicio excluido es tan error fiscal como no cobrarlo a uno gravado.
  La versión provisional usa 19 % solo para mostrar precios. La marca `ivaConfirmado` en falso **bloquea el
  primer cobro real** hasta que un contador la confirme: el código de #75 solo acepta llaves de prueba de Wompi
  ([ADR-0021](0021-pago-del-plan-con-wompi.md)).
- CONTA manda en la factura: la historia que facture el plan trae una prueba de contrato que compara `cotizarPlan` con lo que factura
  CONTA para los mismos planes.

### Los derechos (#64, #74)

- Los guarda el módulo del backend **`suscripciones`**, dueño también de la mora y de la versión contratada.
  Otros módulos y la guarda lo consultan por su `index.ts`, nunca por sus tablas.
- **Solo `suscripciones` crea movimientos, y solo desde dos caminos:** un pago aprobado o el token de
  plataforma de la consola. Un `otorgar` con origen `suscripcion` exige `pago_ref`, único por
  `(empresa_id, pago_ref)` (ver «Precisiones de #64»), que apunta a un cobro de Wompi verificado. Ninguna ruta con token de usuario del
  hotel crea movimientos (el cambio de plan de #82 crea una orden de cobro, no un derecho); una prueba lo
  verifica. El caso de uso valida el código del módulo contra el catálogo y rechaza los retirados.
- Tabla `movimientos_derecho`, **dato de sede** según ADR-0005 §4: `empresa_id`, `sede_id not null` con
  llave foránea `(empresa_id, sede_id)` a la sede, `modulo`, `tipo` (`otorgar`, `revocar`, `prorrogar`),
  `origen` (`suscripcion`, `prueba` o `regalo`), `desde` y `vence_en` (`timestamptz`), actor, motivo y
  `pago_ref`, `creado_en` y un `id` secuencial. Índice por `(empresa_id, sede_id, modulo, id)`. RLS y prueba de aislamiento como toda
  tabla de negocio.
- **Excepción escrita a ADR-0005 §1:** `gesthor_app` solo tiene `SELECT` e `INSERT` en esa tabla, sin `UPDATE`
  ni `DELETE`. La prueba de roles lo verifica.
- El estado vigente se **calcula al leer** desde los movimientos de cada módulo y sede, en orden de `id`
  (nunca de `creado_en`, que puede empatar), comparando
  `desde` y `vence_en` con el instante de la petición (no con la fecha hotelera): `activo`, `solo-lectura`
  (venció, se revocó o la suscripción está en mora) o `sin-contratar`. Un cron solo avisa antes de vencer. La mora prevalece sobre regalos y pruebas, y un
  movimiento nuevo nunca acorta un derecho pagado.
- Revocar un módulo del que dependen otros activos se rechaza, salvo que se revoquen juntos.
- **Solo lectura nunca borra datos**: el hotel sigue viendo y exportando lo suyo.
- La consola otorga pruebas y regalos con un **token de plataforma de escritura acotada**: de vida corta,
  atado a una sola empresa y a la ruta de derechos, emitido solo a operadores con 2FA. El operador sale del
  token, nunca del cuerpo; el motivo es obligatorio. Es distinto del «entrar como el hotel» de ADR-0005, que
  sigue siendo solo lectura.
- `prueba` y `regalo` llevan `vence_en` obligatorio, con un tope de días por versión del catálogo. Un regalo
  por encima del tope o una segunda prórroga seguida necesitan la aprobación de un segundo operador. Hay una
  sola prueba por módulo y NIT, aunque se cree otra empresa.

### Dónde se aplica

- **API:** `@RequiereModulo('pos')` y su guarda consultan `suscripciones` una vez por petición y reutilizan el
  resultado. En `solo-lectura` pasan los `GET` y las rutas marcadas `@PermitidoEnSoloLectura` (exportaciones
  por `POST`); el resto recibe `403` con código `modulo.solo_lectura`. En `sin-contratar` todo recibe
  `modulo.no_contratado`. El núcleo no se marca: lo cubre la mora.
- En `solo-lectura` la guarda abre `ejecutarEnEmpresa` con `soloLectura` (transacción `READ ONLY`), así que un
  `GET` con efectos tampoco escribe. Las rutas `@SoloBorde`, los trabajos en cola y los crons de un módulo
  consultan el mismo estado antes de escribir.
- **Frontend:** el menú (#68) y las rutas se arman con el mismo estado; una ruta de un módulo apagado
  explica qué pasa y cómo activarlo, en vez de un error.
- **Workers de cobro:** piden al núcleo, por una ruta firmada `@SoloBorde` (ADR-0010), el total ya
  calculado. El Worker nunca calcula el monto; si no reconoce la versión contratada, falla cerrado.
- El esquema `plataforma` de ADR-0005 §5 ya no tiene tabla de catálogo. Dónde viven el contrato de
  suscripción y su versión de catálogo lo decide #75.

### Precisiones de #64

- **Dos caminos encienden módulos:** el pago aprobado (#82, ADR-0021) y las pruebas y regalos de la consola (#74).
  #64 trajo la bitácora, el cálculo, la guarda y el caso de uso `CambiarDerechos`, sin ninguna ruta. dependency-cruiser
  (`derechos-sin-otros-caminos`) impide que una ruta u otro módulo importe ese caso de uso o el puerto que escribe;
  cada camino nuevo amplía esa lista a la vista de la revisión. `prorrogar`, el segundo operador y la prueba única por
  NIT son de #74; el tope de días por prueba o regalo ya se aplica al otorgar.
- **Tramos, no un vencimiento.** Cada `otorgar` abre un tramo `[desde, vence_en)` y nunca acorta otro: pagar enero
  y marzo no regala febrero. `revocar` corta, en su instante, los tramos de **su origen**; retirar un módulo
  registra un corte por cada origen gratis vivo. «Nunca acorta un derecho pagado» vale para otorgar y prorrogar, no para
  revocar. Lo que se revoca antes de empezar cuenta como nunca contratado.
- **Devolver un pago corta solo ese pago (#82).** El `revocar` lleva el `pago_ref` y corta los tramos que abrió ese pago,
  sin importar en qué orden llegaron. Lo que cubre otro pago sigue encendido. Precisa el corte «de su origen» de arriba.
- **Un pago cubre varios módulos y sedes.** El único es `(empresa_id, pago_ref, sede_id, modulo, tipo)`, no
  `(empresa_id, pago_ref)`. Repetir un pago no hace nada, ni siquiera si el módulo se apagó después: un aviso
  tardío no lo reenciende. El mismo pago con otras fechas es un error. Que un pago no sirva a dos empresas lo
  garantiza #76.
- **Una transacción por sede**, porque RLS solo deja escribir en la sede activa. Quien otorgue en varias (#82)
  reintenta las que falten. Un bloqueo por empresa y sede ordena los cambios: el orden de `id` es el de
  confirmación dentro de la sede.
- **Dependencias.** Al encender, la dependencia debe cubrir sin huecos todo el tiempo pedido de ahora en adelante.
  Al retirar se miran en todas las versiones del catálogo, así un módulo retirado también se puede apagar. #82
  decide con qué versión se renueva un módulo retirado que el hotel ya pagó.
- **Quién actúa** (`actor_id`) lo pone la base desde el contexto de la transacción y `gesthor_app` no puede
  escribir esa columna. Evita errores del código; no protege de una inyección SQL (ADR-0005, límite conocido).
- **La guarda exige el módulo del permiso** (`MODULO_DE_PERMISO`, exhaustivo: un permiso nuevo no compila sin
  decir de qué módulo es) y además los de `@RequiereModulo` en la clase y en el método, para lo que un permiso no alcanza a decir. Un código
  inventado, retirado o el núcleo impide arrancar. En rutas públicas, de borde o `@SoloSesion` no hay sede: la
  guarda las rechaza. Las rutas `@SoloBorde`, las colas y los crons llaman a `ConsultarDerechos`.
- **Alcance por sede.** En una ruta de módulo opcional, las sedes que nunca tuvieron el módulo salen del contexto:
  una consulta de varias sedes no muestra datos de una que no lo contrató. Al escribir salen también las apagadas,
  porque RLS comprueba la sede activa en lo que se inserta, pero un `UPDATE` o `DELETE` alcanza las filas de todas
  las sedes del contexto.
- **Solo lectura.** La guarda marca `soloLectura` en el acceso y `contextoDe` (`compartido/aplicacion/acceso`) la
  pasa a la transacción; los módulos no arman el contexto de otra forma (`contexto-solo-por-fabrica`). Si aun así
  algo intenta escribir, la base lo rechaza y el cliente recibe `403 modulo.solo_lectura`. Un `POST` con
  `@PermitidoEnSoloLectura` tampoco puede escribir, ni eventos. Ese rechazo de la base se registra y se reporta: es
  un defecto de la ruta, que deja al hotel sin ver lo suyo.
- **Reloj.** Los cambios usan la hora de la base y la guarda, la de la API: un cambio puede tardar en verse lo que
  difieran, normalmente milisegundos. Se acepta.

### Precisiones de #65

- **Qué habitación cuenta.** `public.habitaciones` (módulo `habitaciones`, permiso `habitaciones.gestionar`, del
  núcleo) guarda el inventario de cada sede. Cuentan las de estado `activa`; una `inactiva` ni se vende ni se cobra y
  conserva su historia. Sucia, limpia o fuera de servicio por un daño es el estado del día (#81), va aparte y no la
  saca del cobro.
- **Eliminar es solo para lo creado por error.** Si otra tabla ya apunta a la habitación (reservas, #73), su llave
  foránea, sin `CASCADE`, lo impide y la API pide desactivarla.
- **Pendiente para #90.** Si solo se cuenta lo activo el día del corte, la factura baja con desactivar la víspera y
  reactivar al día siguiente, o con eliminar una habitación sin historia y volver a crearla. La outbox deja constancia
  de los cuatro cambios (`habitaciones.creadas`, `eliminada`, `desactivada` y `reactivada`): #90 decide si cobra el
  máximo del ciclo a partir de ellos.

### Precisiones de #68

- **Qué ve la app.** `GET /api/v1/mi-acceso` dice, por sede, los módulos opcionales `activo` o `solo-lectura`, y solo los
  de los permisos de quien pregunta: qué más contrató el hotel no es asunto de un empleado. Lo que falta no está
  contratado. Hoy todos los permisos son del núcleo, así que la lista sale vacía y no se consulta la base.
- **Consecuencia.** Para que un módulo opcional tenga entrada en el menú, necesita al menos un permiso propio en
  `MODULO_DE_PERMISO`; con `@RequiereModulo` solo no basta.
- **Sentido de la dependencia.** `empresas` usa `ConsultarDerechos` por el `index` de `suscripciones`, detrás de su
  puerto `ModulosDeSede`. `suscripciones` ya no puede importar `empresas`: sería un ciclo.
- Si la lectura de los derechos falla, mi acceso falla. No se inventa un menú sin los módulos que el hotel paga.

### Precisiones de #74

Donde esta sección difiere de «Los derechos» y de «Precisiones de #64» (`prorrogar`, el token de plataforma y el
segundo operador), manda esta.

- **Sin token de plataforma.** Cada petición de la consola dice de qué hotel es (por su NIT en #74, por su identificador
  desde #112), y la función de la base (`empresa_para_operador` o `hotel_para_operador`) comprueba
  en la base que la sesión es de un operador vigente (cuenta nombrada, contraseña y código, ADR-0020) antes de decir de
  qué hotel es. No queda abierto un permiso sobre un hotel entre una petición y otra, que es lo que el token acotado
  buscaba limitar. #112 lo revisa si la consola llega a mostrar datos de operación del hotel.
- **El NIT viaja en el cuerpo**, nunca en la dirección ni en los registros: el de una persona natural es su cédula. No
  hay lista de hoteles; llega con #112 (ver «Precisiones de #112»).
- **No hay `prorrogar`.** Alargar es dar otro regalo: un tramo nuevo dice lo mismo, con su motivo y su autor.
- **Tampoco hay segundo operador.** Lo que se pasa de un tope se rechaza. Los topes: los días por entrega de la versión
  del catálogo (30) y, sumando pruebas y regalos, dos veces eso por módulo y sede (60). Lo encimado cuenta una vez y lo
  revocado no cuenta. Se mide en tiempo, no en días sueltos: el día en que se da cuenta solo lo que le quedaba.
- **Una prueba por módulo y hotel**, en cualquiera de sus sedes: índice único por empresa y módulo. El NIT ya es único
  entre empresas.
- **Idempotencia.** La pantalla genera `solicitudId`. Repetirla no da nada, ni después de apagar; con otros datos, o en otra
  sede, es un conflicto (la restricción `movimientos_derecho_solicitud_en_una_sede` lo asegura entre sedes).
- **Vence a medianoche de Colombia** contando el día en que se da, para no cortar un turno.
- **La base también exige al operador**: un disparador rechaza una prueba o un regalo cuyo autor no lo sea. Frena un
  error del código, no una inyección SQL, que podría fijar otro autor (ADR-0005, límite conocido).
- **Se acepta** que una sede desactivada en el instante en que se le da el módulo se quede con él: no tiene efecto
  mientras esté inactiva.
- **El aviso se calcula al leer** (`GET /api/v1/avisos-de-modulos`), sin cron: desde 7 días antes hasta 15 después, solo
  al dueño (`suscripcion.ver`), en Inicio. Cuando exista el correo saliente se podrá avisar también por ahí.
- **En el registro del hotel** queda que GesThorHotel lo dio y hasta cuándo; el motivo, no.
- **Hoy no se puede dar nada**: todos los opcionales están `proximamente`. El primero que pase a `disponible` se puede
  dar sin más cambios.
- **Retirar** una prueba o un regalo antes de tiempo llegó con #112 (ver «Precisiones de #112»).

### Precisiones de #77

- **Dos preguntas, no siete pasos.** El armador (`/arma-tu-plan`) pregunta lo que cambia el precio: habitaciones de cada
  sede y módulos. El tipo de hotel no lo cambia, y los datos y el pago son del registro y de #75. No pide datos.
- **El plan vive en la dirección** (`?con=<plan>&plan=20:facturacion-electronica,8`). Es entrada sin confianza: lo que el catálogo no
  vende se descarta. #75 recibe habitaciones y módulos, nunca el precio.

## Consecuencias

- Un cambio de precio es un PR revisado, con una versión nueva del catálogo y pruebas de planes de ejemplo.
  La consola no edita precios; sí otorga regalos y pruebas, que quedan auditados.
- El precio de la landing y el cobrado coinciden por construcción, porque salen de la misma función.
- Los precios de los módulos opcionales son provisionales hasta #43, y la tasa de IVA lo es hasta que la
  confirme un contador; sin esa confirmación no hay cobro real.
- Agregar un módulo exige: código nuevo en el catálogo, su épica y, si tiene rutas, permisos asociados a él en `MODULO_DE_PERMISO`.

### Precisiones de #112

- **La lista de clientes** (`GET /api/v1/consola/hoteles`) muestra de cada hotel su razón social, cuándo se registró, sus
  sedes activas, su plan y sus módulos activos; 25 por página, el más nuevo primero. No lleva el NIT, porque serían las
  cédulas de todos los clientes en bloque, ni dinero, correos o habitaciones, que ningún criterio pide.
- **Tres lecturas entre hoteles, una por módulo dueño del dato** (`empresas`, `cobros` y `suscripciones`), en funciones de
  la base que solo responden a un operador con su sesión. Cada una entra a los hoteles de la página de uno en uno, con su
  contexto, así que RLS sigue aplicando; al terminar deja el contexto como estaba. Son tres consultas por página.
- **`gesthor_consola`** es el dueño de esas funciones: un rol sin entrada que solo lee, columna por columna, y no alcanza
  el NIT. Va aparte de `gesthor_identidad`, que lee credenciales y no debe ver además planes y derechos.
- **El estado de un módulo se sigue calculando en un solo lugar** (`coberturaDe`). La base solo deja fuera lo que venció
  hace más de un día, que ya no puede estar activo; una prueba lo compara con la bitácora completa. Por eso la lista dice
  qué está activo, no qué hubo.
- **El cursor es el hotel, no su fecha**: la fecha perdería sus microsegundos en el camino y dos registros del mismo
  instante se saltarían.
- **Un NIT reservado sin su empresa** (solo tras un borrado manual) sale como «Hotel sin datos»: si se omitiera, la página
  quedaría corta y taparía a los clientes que siguen.
- **No queda registro de quién leyó la lista**: hoy hay un solo operador y no lleva documentos ni contactos. Será
  obligatorio cuando haya otro operador o la consola muestre datos de la operación.
- **Toda ruta `consola…` exige un operador**: una prueba falla si alguna lo olvida.
- **La ficha** (`GET /api/v1/consola/hoteles/{hotelId}`) sí muestra el NIT, porque es un hotel a la vez, y los módulos de
  cada sede activa con sus últimos 20 cambios y su motivo. No dice quién los hizo: hoy solo hay un operador.
- **Un hotel se nombra por su identificador**, también al dar: un NIT solo va en el cuerpo de la búsqueda.
- **Desde la consola solo se retira lo que se regaló.** Lo pagado lo corta la devolución de su pago, que es la que
  devuelve el dinero; la base rechaza un corte de suscripción sin pago. `CambiarDerechos` ya no tiene «apagar».
- **Retirar lleva el vencimiento que vio quien retira.** Si cambió hasta cuándo llega, responde 409. Repetirlo no
  hace nada. No deja encendido un módulo sin otro que necesita, ni corta una prueba que un pago ya hecho continúa.
- **Se acepta** que un retiro atrasado corte un regalo dado después en la misma sede y con el mismo último día: no se
  distinguen por el vencimiento. Solo puede pasarle a un operador consigo mismo, queda en la bitácora y se arregla dándolo
  otra vez.
- **La base exige al operador también al retirar**, con el mismo disparador que al dar.
- **El hotel ve en su Actividad** que GesThorHotel lo retiró, no el motivo. Sus datos quedan en solo lectura.
