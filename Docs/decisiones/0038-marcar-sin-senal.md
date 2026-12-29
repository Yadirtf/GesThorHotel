# ADR-0038: Una marca hecha sin señal vale solo si nadie usó la habitación desde que se vio

- **Estado:** Aceptada
- **Fecha:** 2026-12-29
- **Historia:** #104
- Precisa ADR-0018 (punto 8) y ADR-0025.

## Contexto

En los pisos no siempre hay señal. Quien limpia marca «limpia» en su celular y eso llega minutos u horas después. Mientras tanto
el huésped pudo volver, usar el baño y hacer el check-out. Si la habitación ya estaba sucia, seguía sucia: comparar solo el estado
que se veía dejaría limpia una habitación usada, y recepción la entregaría.

## Opciones

|       | Opción                                                          | A favor                                             | En contra                                                                 |
| ----- | --------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------- |
| A     | Comparar la hora del celular con la del último cambio           | Fácil de explicar                                   | El reloj del celular puede estar mal, o mentir                            |
| B     | Una tabla con cada operación recibida                           | Se sabe siempre si una se aplicó                    | Otra tabla que aislar y purgar, para una pregunta que nadie hace          |
| **C** | **Cada cambio deja un id en la habitación; la marca dice cuál vio** | **Una columna decide el conflicto y la repetición** | **Rechaza a quien limpió después de un cambio que no alcanzó a ver** |

## Decisión

1. **`estados_habitacion.cambio_id` es otro en cada uso,** también de sucia a sucia: check-out, llegada deshecha, cambio de
   habitación o volver al inventario. La API escribe aunque ya esté sucia, y un disparador estrena el id en cada escritura. La API
   anterior no escribía de sucia a sucia: la app empieza a guardar marcas cuando ya no queda ninguna en línea.
2. **La marca lleva su propio id, el cambio que se veía y el día de la lista.** Al aplicarse, su id queda como `cambio_id`: si llega
   otra vez se reconoce y no hace nada, aunque ya sea otro día o la tenga otra persona.
3. **Nunca se manda la hora del celular.** Actividad muestra cuándo llegó la marca.
4. **Si algo no coincide, no se aplica** y la persona vuelve a mirar. Es preferible un toque de más que entregar una habitación sucia.
5. **Solo vale el mismo día.** Mañana la habitación puede seguir igual y haber dormido alguien.
6. **Quien limpia no saca de «fuera de servicio» ni de «inspeccionada»,** aunque conozca ese cambio. Si pide limpia y ya la
   inspeccionaron, se da por hecha.
7. **Una marca por petición, en orden.** Son decenas, no miles, y cada una tiene su respuesta.

## Consecuencias

- `cambioId` va en `GET limpieza/mis-tareas` y en ninguna otra lectura. Es aleatorio: no dice quién ni cuándo.
- El check-out anotado tarde no ensucia lo que se limpió después de esa salida (ADR-0035), y ahí tampoco estrena el id: ya está
  limpia.
- La forma anterior del pedido, con `estadoVisto`, sigue igual para quien marca con señal desde la app anterior.
- Una marca que se aplicó y luego dejó de valer responde «cambió» si se repite. Es lo que la persona necesita saber.
- Lo guardado en el celular no prueba quién marcó: quien pueda abrir las herramientas del navegador en una tableta compartida puede dejar
  una marca a nombre de otra persona, y saldrá con la sesión de ella. La API la limita a sus habitaciones, a ese día y al cambio que
  se veía.
- Mientras el servicio falle, el reintento de cada 30 segundos cuenta como uso para la API. El cierre por falta de uso lo hace el
  navegador, que solo mira los toques.
