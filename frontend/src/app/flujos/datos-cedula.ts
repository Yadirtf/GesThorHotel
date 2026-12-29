/** Lo que entrega el lector al ver una cédula amarilla, de personas inventadas (solo pruebas). */
const codigoDe = (campos: readonly (readonly [number, string])[]) =>
  campos.reduce(
    (texto, [desde, valor]) => texto.slice(0, desde) + valor + texto.slice(desde + valor.length),
    '\0'.repeat(531),
  );
const COMUNES = [
  [24, 'PubDSK_1'],
  [152, '19880412'],
] as const;
export const CODIGO_CEDULA = codigoDe([
  ...COMUNES,
  [48, '0052876345'],
  [58, 'PEÑARANDA'],
  [81, 'GÓMEZ'],
  [104, 'MARÍA'],
  [127, 'DE LOS ÁNGELES'],
]);
export const CEDULA_DE_PEDRO = codigoDe([
  ...COMUNES,
  [48, '0041234567'],
  [58, 'ROJAS'],
  [104, 'PEDRO'],
]);
/** La franja de la cédula digital de la misma persona. */
export const FRANJA_CEDULA = [
  'ICCOL0041720141<<<<<<<<<<<<<<<',
  '8804123F3308143COL52876345<<<2',
  'PENARANDA<GOMEZ<<MARIA<DE<LOS<',
].join('\n');
export const FRANJA_PASAPORTE = [
  'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<',
  'L898902C36UTO7408122F1204159ZE184226B<<<<<10',
].join('\n');
