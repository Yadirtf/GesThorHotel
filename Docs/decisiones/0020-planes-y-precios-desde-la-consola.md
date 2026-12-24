# ADR-0020: Planes y precios editables desde la consola

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historia:** #219 (depende de #60 y #77)
- Reemplaza la opción A de ADR-0011 en lo que toca a precios. Precisa ADR-0005 §5 (esquema `plataforma`), ADR-0012
  (sesiones) y ADR-0013 (autorización).

## Contexto

ADR-0011 dejó los precios en código: cambiarlos exigía un PR y un despliegue. Quien vende el producto pidió crear y
editar los planes sin tocar el código. Lo que preocupaba entonces sigue siendo cierto: un error de digitación cobraría
mal a todos, y el precio que se ve debe ser el que se cobra.

## Opciones

|       | Opción                                                          | A favor                                                                  | En contra                                                              |
| ----- | --------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| A     | Seguir en código                                                | Revisión por PR                                                          | La persona que decide el precio depende de un despliegue               |
| B     | Tabla que se edita en vivo                                      | Simple                                                                   | Un error se ve al instante; no se sabe qué precio tenía quien contrató |
| **C** | **Borrador que se edita y versiones publicadas que no cambian** | **Se revisa antes de publicar; lo contratado apunta a una versión fija** | **Dos pasos para cambiar un precio**                                   |

## Decisión

1. **Dos cosas distintas.** El _catálogo_ (`@gesthor/catalogo`) dice qué sabe hacer el software: módulos, dependencias,
   si ya funcionan y el IVA. Va en código, porque cambia con el código. La _oferta_ dice qué se vende y a cuánto: planes
   y módulos sueltos. Va en la base.
2. **Un plan** tiene nombre, una frase, precio por habitación, mínimo por sede y los módulos que trae. Hasta 6. Un
   _módulo suelto_ tiene un precio fijo por sede. En pesos enteros, con topes que atajan un cero de más.
3. **El borrador es la oferta número 0.** Se guarda entero, con una revisión: si otra pestaña lo cambió, la segunda recibe
   409 y no pisa nada. **Publicar** lo copia a la versión siguiente, y un disparador `ENABLE ALWAYS` impide cambiarla o
   borrarla. Lo contratado (#75, #82) guardará el número de versión y el `planId`.
4. **Una sola función lee y otra calcula.** `leerOferta` valida lo mismo en la consola, en la API y en la página pública;
   `cotizarPlan(oferta, plan)` es la única que calcula precios. La base repite los topes como última defensa.
5. **No se vende lo que no existe.** Un plan con un módulo `proximamente` se muestra «En camino» y no se puede elegir ni
   contratar. No puede ser el recomendado, y hace falta al menos un plan disponible para publicar.
6. **Quién la edita.** El operador: una cuenta en `plataforma.operadores`, que debe tener segundo factor. Se nombra a mano
   con SQL en Neon y ninguna ruta puede hacerlo. La sesión debe haber dado el código, sin PIN y fuera de un dispositivo
   compartido. `@SoloOperador()` lo exige en la API, y las funciones que escriben lo comprueban otra vez en la base con el
   id de la sesión.
7. **Quién la escribe en la base.** Las funciones `guardar_oferta` y `publicar_oferta`, de un rol sin inicio de sesión
   (`gesthor_oferta`). `gesthor_app` solo lee: una inyección SQL en la API no cambia un precio sin una sesión de operador.
8. **La página pública** (`GET /api/v1/oferta`) devuelve la última publicada, con un minuto de caché. Sin ninguna, dice que
   aún no hay precios. Ya no hace falta `ARMADOR_ABIERTO`: mientras no se publique, no hay precio que ver.
9. **La versión `2026-12-14` del catálogo se retira.** Llevaba precios y nadie contrató con ella. Es la única excepción a
   «una versión publicada no cambia»: desde ahora rige sin excepciones para las dos, catálogo y oferta.

## Consecuencias

- Un precio nuevo se ve en un minuto y sin desplegar. A cambio, ya no lo revisa otra persona: por eso el borrador, la
  pantalla de revisión y los topes.
- La migración 0031 deja tres planes recomendados **en borrador**. Nada se ve hasta que el operador publique.
- La landing no lleva cifras: enlaza al armador.
- Quitar un plan de la oferta no afecta a quien ya lo contrató: su versión sigue ahí.
- Agregar un módulo al catálogo no lo pone a la venta: hay que incluirlo en un plan o darle precio.
- **El catálogo manda sobre lo publicado.** `leerOferta` usa siempre el catálogo vigente. Quitar un módulo, o darle una
  dependencia nueva, deja sin leer una oferta que lo traiga: ese PR debe decirlo y hay que publicar otra enseguida.
- La consola abre un borrador así quitándole lo que ya no existe y agregando lo que cada módulo ahora necesita, y avisa
  que lo publicado no se puede leer. Al guardarlo queda listo para publicar.
- **Dos pestañas a la vez.** Si el borrador cambió, no se guarda nada. Quien lo decide pone sobre lo último solo los datos
  que tocó; un plan que la otra pestaña quitó no vuelve por guardar encima.
- Lo contratado guarda también la versión del catálogo (#75, [ADR-0021](0021-pago-del-plan-con-wompi.md)). **Pendiente
  antes del cobro real:** publicar debe pedir otra vez el código de verificación (#224).
- **Pendiente si hay más de un operador:** hoy queda quién publicó, no quién escribió cada precio del borrador.
- Las dos funciones que escriben entran por el ejecutor de identidad, que pone la cuenta en la transacción:
  dependency-cruiser abre esa excepción solo para `oferta`.
- `@SoloOperador()` es la puerta de toda la consola. Las pruebas y los regalos (#74) la usan y no necesitan el token
  acotado por empresa que preveía ADR-0011: ver allí «Precisiones de #74».
