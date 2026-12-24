# ADR-0016: Registro de actividad que nadie edita

- Estado: aceptada (2026-12-22, con la aprobación general para implementar el backlog).
- Historia: #67. Precisa ADR-0005, ADR-0008 y ADR-0009.

## Contexto

El dueño necesita saber quién cambió un precio, quitó un acceso o consultó un documento. Los módulos ya guardan cada
hecho en la outbox, en la misma transacción del cambio, pero la outbox es de trabajo: se marca como publicada y se
podrá purgar (#190). El registro debe durar más y no debe poder cambiarlo ni la propia API.

## Alternativas

| Opción                                                      | Resultado                                                                        |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Disparador que copia cada evento de la outbox (elegida)** | Va en la transacción del cambio: no hay hecho sin registro ni registro sin hecho |
| Que cada caso de uso escriba también en el registro         | Basta olvidarlo una vez para perder un hecho                                     |
| Consumir la outbox con una cola                             | Llega tarde y se puede perder si la cola falla                                   |
| Leer la outbox directamente                                 | Impide purgarla y mezcla dos tiempos de vida                                     |

## Decisión

1. **Tabla `auditoria` rellenada por disparadores** sobre la outbox y sobre las sesiones. Pertenecen a un rol propio,
   `gesthor_auditoria`. La API solo puede leerla, y un disparador rechaza `UPDATE`, `DELETE` y `TRUNCATE`,
   también en modo réplica. `registrado_en` es la hora de la base y delata un hecho anotado con otra fecha.
2. **De la empresa.** RLS filtra por `empresa_id`; la sede es un dato del hecho. La consulta exige `auditoria.ver`, que
   solo tiene el dueño, porque también muestra lo que hacen los administradores.
3. **Tipos de evento cerrados** en `TipoEvento`, cada uno con su grupo. Una prueba exige que toda ruta que cambia algo
   declare qué evento deja, o por qué ninguno; que de verdad lo deje lo prueba cada módulo. El frontend no compila si a un tipo le falta su frase.
4. **Se guardan ids; los nombres se leen al consultar.** El registro no lleva datos personales del huésped ni valores
   del documento. De lo que ya no existe queda el nombre que llevaba su evento o un texto genérico.
5. **Del equipo se guarda solo «celular» o «computador».** Ni la dirección de red ni el navegador: sirven para vigilar a
   una persona más que para explicar un cambio.
6. **Páginas por cursor** de fecha e id, no por número: mientras se lee entran hechos nuevos. Es opaco para el cliente, se
   valida al recibirlo y RLS vuelve a filtrar, así que alterarlo solo cambia desde dónde se lee. Hasta 92 días y 50
   hechos por consulta. Es la regla para las próximas listas que crecen sin límite.
7. **No se registra** lo que no es una decisión de alguien: renovar la sesión, pedir un desafío, los frenos por exceso
   de intentos y las purgas. Buscar huéspedes tampoco; ver un documento completo, sí.

## Consecuencias

- Un evento nuevo necesita su tipo, su grupo y su frase antes de poder publicarse.
- La outbox ya se puede purgar (#190): lo que importa para el dueño quedó copiado, también lo de antes de esta historia.
- Lo ocurrido antes de esta historia no tiene dispositivo, y de las sesiones solo se registra desde ahora.
- La tabla crece sin límite. Cuánto tiempo guardarla es una decisión del negocio que queda pendiente; borrar lo viejo
  exigirá otro ADR, porque hoy el disparador lo impide a propósito.
- Guardar un cambio o entrar depende de poder escribir en `auditoria`: si falla, el cambio tampoco se guarda. Una
  migración que la bloquee detiene los inicios de sesión; sus índices nuevos van con `CONCURRENTLY`.
- Quien lograra ejecutar SQL con el rol de la API no puede cambiar ni borrar hechos, ni fabricar los de identidad, pero sí
  agregar otros a su nombre dentro de su empresa.
- Quien administra la base puede quitar el disparador. Protege de la aplicación, no de quien tiene esa llave.
