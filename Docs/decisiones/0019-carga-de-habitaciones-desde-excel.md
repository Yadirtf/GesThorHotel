# ADR-0019: Carga de habitaciones desde Excel, leída en el dispositivo y creada en cola

- **Estado:** Aceptada
- **Fecha:** 2026-12-23
- **Historia:** #78 (depende de #65 y #54)

## Contexto

Un hotel que llega ya tiene sus habitaciones en una hoja. La historia pide una plantilla, los errores por fila antes
de guardar y que la importación corra en cola y sea idempotente. Un `.xlsx` es un zip con XML escrito por terceros:
abrirlo es la parte peligrosa.

## Opciones

| | Opción | A favor | En contra |
| --- | --- | --- | --- |
| A | Subir el archivo y leerlo en la API | Un solo lector | Descomprimir archivos ajenos en el proceso que atiende a todos los hoteles; hay que guardar el archivo |
| **B** | **Leerlo en el navegador y enviar las filas en JSON** | **Un archivo hostil solo afecta a quien lo abre; no se guarda ni viaja el archivo** | **La API valida todo otra vez** |

## Decisión

1. **Se lee en el dispositivo** con `fflate` (MIT, sin dependencias, 7,5 KB comprimido) y un lector propio con topes de
   tamaño, filas y columnas. La plantilla también se arma ahí, con los tipos de la sede en una lista.
2. **Tres columnas:** número, piso y tipo. El tipo debe existir, porque trae camas y capacidad y de él cuelga la tarifa.
   El piso que no existe se crea: solo tiene nombre, y la pantalla lo muestra antes de confirmar.
3. **Un número que ya existe no es un error:** se deja como está. Así se puede subir otra vez la misma lista, y crear
   una a mano mientras tanto no tumba las demás.
4. **La misma regla dos veces.** `prepararImportacion` corre al pedir la carga y al procesarla. Se guardan los nombres,
   no los ids. Entran todas las que faltan o ninguna.
5. **Una tabla,** `importaciones_habitaciones`. Las filas van en `jsonb` y se vacían al terminar; el evento solo lleva el
   id, porque la outbox no tiene RLS y su carga no pasa de 16 KB. Las terminadas se retiran a los 30 días, al pedir otra.
6. **Estados:** pendiente, lista o fallida. Un problema de los datos la deja fallida con sus motivos y cierra la entrega;
   solo una falla técnica se reintenta.
7. **Idempotencia.** El id lo pone la app y una huella distingue el reintento de otro archivo. El manejador
   `habitaciones.importar` solo trabaja sobre una pendiente, con el mismo turno por sede que los demás cambios del
   inventario: entregarla dos veces no repite nada.
8. **Si la cola no responde.** Una por sede a la vez. A los 2 minutos se ve demorada y otra la puede reemplazar; a la hora
   ya no se procesa. Cubre las colas apagadas, Redis caído y el evento que una versión vieja de la API marque publicado
   sin conocer el manejador durante un despliegue.
9. **Auditoría:** `habitaciones.importacion-solicitada` y `habitaciones.importadas`, con cuántas. No dice cuáles.

## Consecuencias

- Es el primer manejador de la cola en producción: el arranque debe decir «Colas encendidas con 1 manejador(es)».
- Hasta 500 filas por archivo, el tope de la sede, que caben en los 100 KB del cuerpo.
- El permiso se mira al pedir la carga. Si la persona lo pierde después, la carga termina igual, dentro de la hora.
- El lector propio se mantiene aquí: cubre lo que escriben Excel, Google Sheets y LibreOffice, no todo el formato.
- Pegar filas copiadas o subir `.csv` queda para otra historia: el dominio ya recibe filas, no archivos.
