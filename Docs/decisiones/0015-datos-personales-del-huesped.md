# ADR-0015: Datos personales del huésped

- Estado: aceptada (2026-12-22, con la aprobación general para implementar el backlog).
- Historia: #72. Precisa ADR-0005 y ADR-0012.

## Contexto

El perfil del huésped guarda nombre, celular y documento de personas que no usan el sistema. La Ley 1581 exige su
autorización previa y que el hotel pueda demostrarla. Recepción debe encontrar a quien ya vino con solo su número, y
una copia de la base no debe entregar los documentos.

## Alternativas

| Opción                                                    | Resultado                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------- |
| **Cifrado en la API y huella HMAC para buscar (elegida)** | La base nunca ve el número; solo se busca exacto                          |
| Cifrado de Neon en disco                                  | No protege de una consulta, una copia ni una fuga de la conexión          |
| `pgcrypto`                                                | El número y la llave viajan en cada consulta y pueden quedar en registros |
| SHA-256 sin llave                                         | Se revierte probando todas las cédulas en minutos                         |

## Decisión

1. **De la empresa, no de la sede.** Un huésped es uno para toda la cadena; RLS filtra solo por `empresa_id`.
2. **Documento cifrado** con AES-256-GCM. El dato asociado incluye empresa, huésped y tipo: copiarlo a otra ficha lo
   vuelve ilegible.
3. **Se busca por huella**: HMAC-SHA256 de empresa, tipo y número. La misma cédula en dos hoteles no se relaciona, y la
   restricción única impide registrarla dos veces en uno.
4. **Llave propia**, `CLAVE_DATOS_HUESPEDES`, con una subllave HKDF para cifrar y otra para la huella. La crea el
   despliegue. Al rotarla, la anterior se queda: se busca con ambas y, antes de guardar, se toma un turno por cada
   huella y se comprueba que ninguna ficha tenga ese documento, porque la restricción única no ve que dos huellas son
   del mismo número. Se rota en dos despliegues, para que ninguna instancia desconozca la llave de la otra. No se rota
   por segunda vez hasta volver a cifrar lo guardado con la primera: esa tarea es una historia aparte.
5. **El número completo no sale** en la ficha ni en la búsqueda, solo su final. Verlo es una acción aparte, con tope por
   cuenta, que deja un evento antes de responder. Buscar, registrar y corregir el documento también tienen tope: su
   respuesta confirma si un número está en el hotel. Buscar es `POST`: el número no queda en direcciones ni registros. Los
   eventos no llevan datos personales.
6. **La autorización se guarda con el perfil o no se guarda nada.** Es una fila que no cambia: decisión, versión del
   texto, responsable que se le leyó, canal, quién y cuándo; por WhatsApp, también a qué celular se envió. Retirarla
   agrega otra y bloquea la ficha. Volver a darla cita la decisión que se veía: un sí que llega tarde no vale.
7. **Los textos viven en el código, por fecha.** Uno publicado no se edita; una prueba guarda su huella. El contacto del
   hotel está en `responsables_datos`, también sin edición: cada autorización cita el que se leyó.

8. **Por nombre se busca con la contraseña** (#84). Con PIN, solo por el número completo: quien toma el equipo de recepción
   no puede recorrer la lista de huéspedes. Vale el comienzo de cada palabra, sin tildes ni mayúsculas, con una de tres
   letras o más, hasta 10 resultados y con su propio tope por cuenta, también por día: nadie copia la lista del hotel. Quien retiró su autorización no aparece.
9. **El buscador vive en la app, no en la API.** Cada módulo busca lo suyo con sus permisos y sus topes; la barra junta
   lo que responden. Una ruta única tendría que conocer las reglas de todos.
10. **La empresa o agencia por la que viene** (#92) solo se guarda si el texto que aceptó la nombra; `cubreCompania` lo dice
    por versión y la pantalla no compara fechas. Quien aceptó uno anterior acepta el vigente antes de asociarla. Retirar la
    autorización la oculta, no la borra: la API permite quitarla, la pantalla no lo ofrece y reaparece si autoriza otra vez.
    Borrarla del todo va con la supresión de datos. Con PIN no se ve ni se cambia. El evento dice que cambió, no cuál es: una persona y su
    empresa juntas son un dato personal. Las búsquedas no la llevan.
    Una reserva con huésped y empresa exige el mismo texto; con empresa y sin huésped no hay dato personal. `reserva-creada` no la lleva.

## Consecuencias

- Si se pierde la llave, los documentos guardados quedan ilegibles. Hay que guardar una copia fuera de Render.
- No hay búsqueda por parte del número: está cifrado.
- `huespedes.nombre_busqueda` repite el nombre sin tildes para poder buscarlo rápido. Lo calcula la base: no se
  desactualiza y se borra con la ficha.
- El celular va sin cifrar: se usa para contactar y hay que listarlo. Lo protegen RLS y los permisos.
- Registrar huéspedes está cerrado en producción (`HUESPEDES_ABIERTO`) hasta aprobar el texto.
- `huespedes.documento-revelado` es la constancia de quién vio un número. La retención de la outbox (#190) no puede
  purgarlo hasta que la auditoría (#67) lo haya copiado.
- Los topes por cuenta se cuentan en la memoria de la API: se reinician con cada despliegue y valen por instancia. Antes
  de tener más de una hay que contarlos en Redis.
- «Enviar por WhatsApp» abre un enlace con el celular del huésped, que queda en el historial del navegador de recepción.
  Se acepta: sin él habría que buscar el contacto a mano, y el enlace no lleva nombre ni documento.
- La razón social y el NIT se leen del módulo `empresas` por su puerto `DATOS_LEGALES_EMPRESA`.
- Falta suprimir los datos a pedido del huésped: va en su propia historia, con lo que la ley obliga a conservar.
