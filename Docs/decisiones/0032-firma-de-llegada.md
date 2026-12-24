# ADR-0032: La firma de llegada se guarda cifrada en PostgreSQL, junto a la hoja que se mostró

- **Estado:** Aceptada
- **Fecha:** 2026-12-24
- **Historia:** #98
- Precisa ADR-0015 (datos del huésped y su llave) y ADR-0014 (transacción entre módulos). Sigue a ADR-0031.

## Contexto

Quien llega puede firmar una constancia. La historia pide guardarla en un almacenamiento privado, con URL firmada y vencimiento corto.
La firma es un dato personal, y quizá sensible: hay que poder decir qué se firmó, con qué permiso, y quién la vio.

## Opciones

|       | Opción                                         | A favor                                                       | En contra                                                  |
| ----- | ---------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| A     | Imagen en un almacén de archivos con URL firmada | Es lo que dice la historia                                  | Otro servicio y otra llave; la URL sirve a quien la tenga  |
| B     | Imagen en la base                              | Un solo lugar                                                 | Pesa, y lleva más de lo necesario                          |
| **C** | **Puntos del dibujo, cifrados, en PostgreSQL** | **Misma transacción, RLS y respaldo; unos 2 KB por firma**    | **Crece la base: cerca de 25 MB por hotel grande al año**  |

## Decisión

1. **Una firma por llegada, en `firmas_llegada`, y no cambia.** La API no puede actualizarla ni borrarla. Si firmó otra persona, se
   deshace la llegada.
2. **La hoja se guarda como se mostró,** en el mismo cifrado que la firma: el nombre, la habitación, la sede o la salida pueden cambiar
   después. El servidor la arma y da su huella; al firmar se compara, y si algo cambió no se guarda. La huella no se guarda: un SHA-256 de
   un nombre y unas fechas se adivina probando.
3. **Solo el dibujo, o el nombre escrito.** Sin tiempos, presión ni velocidad: con eso no se reconoce a nadie por cómo firma. El
   nombre escrito es para quien no puede dibujar; prueba menos, porque pudo escribirlo otra persona.
4. **Cifrado con una subllave propia de `CLAVE_DATOS_HUESPEDES`** y atado a empresa, sede, llegada y huésped: copiada a otra fila no se
   abre. Otra variable sería otro secreto en el mismo servidor.
5. **En vez de URL firmada, `POST …/firma/ver`.** No hay una dirección que copiar o reenviar: cada vista exige sesión con contraseña,
   permiso, tope por cuenta y deja constancia antes de responder. No ocupa el turno de ventas. Es más estricto que una URL, que vale para cualquiera hasta que vence.
6. **Hace falta que el permiso la nombre.** El texto de autorización del 2026-12-25 dice que la firma es voluntaria y qué se guarda de ella.
   A quien aceptó uno anterior se le pregunta. Un disparador exige que sea la llegada vigente y que la última autorización sea un sí;
   que ese texto la nombre lo comprueba el dominio, para no migrar con cada texto. Si después acepta uno que no la nombra, tampoco se ve.
7. **Nunca frena la llave.** Se ofrece después del check-in. «No quiso» y «firmó en papel» no se anotan: nadie usaría ese dato.
8. **`huespedes` responde en la transacción de `reservas`** quién firma y si lo autoriza (`PERMISOS_DE_FIRMA`): sin eso, alguien
   podría retirar su permiso mientras se guarda.

## Consecuencias

- Al retirar el permiso, la firma deja de verse; no se borra hasta #196, que debe hacerlo en todas las sedes del huésped.
- Si se deshace la llegada, su firma queda como prueba y solo la abre quien puede deshacer llegadas de otros.
- La regla de rotación de ADR-0015 vale también aquí: no se rota por segunda vez la llave sin volver a cifrar documentos y firmas.
- `reservas.firma-vista` es constancia, como ver un documento: la limpieza de la actividad (#190) no la borra antes que lo demás.
- No se presenta como firma electrónica con valor legal: es una constancia. Falta que un abogado confirme el texto, el plazo de
  conservación y que un dibujo sin tiempos no es un dato biométrico.
- Pasar a un almacén de archivos cambia `RepositorioFirmas` y pide una migración; ni las rutas ni las pantallas.
- Revisar si algún día se guardan fotos o documentos, o si las firmas pesan en la base.
