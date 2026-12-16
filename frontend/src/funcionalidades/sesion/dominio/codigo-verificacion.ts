/**
 * Formas de los códigos del segundo paso (#62). La API decide si valen; aquí solo se evita mandar algo que no
 * puede serlo y se ayuda a leerlos.
 */
const CODIGO_APP = /^\d{6}$/;
const CODIGO_RECUPERACION = /^[0-9A-Z]{16}$/;

const limpiar = (texto: string) => texto.replace(/[\s-]/g, '');

/** Error del código de la app, o undefined si tiene la forma: 6 cifras (espacios y guion se ignoran). */
export function validarCodigoApp(texto: string): string | undefined {
  const limpio = limpiar(texto);
  if (limpio === '') return 'Escribe el código de 6 cifras que muestra tu app';
  return CODIGO_APP.test(limpio) ? undefined : 'El código tiene 6 cifras';
}

/** Error del código de recuperación, o undefined: 16 letras y números, con o sin guiones. */
export function validarCodigoRecuperacion(texto: string): string | undefined {
  const limpio = limpiar(texto).toUpperCase();
  if (limpio === '') return 'Escribe uno de tus códigos de recuperación';
  return CODIGO_RECUPERACION.test(limpio)
    ? undefined
    : 'Los códigos de recuperación tienen 16 letras y números, como ABCD-EFGH-JKMN-PQRS';
}

/** El código de la app sin espacios, para enviarlo. */
export const codigoAppLimpio = (texto: string): string => limpiar(texto);

/** El secreto en grupos de 4, para copiarlo a mano en la app sin perderse. */
export const secretoEnGrupos = (secreto: string): string =>
  secreto.match(/.{1,4}/g)?.join(' ') ?? secreto;

/** Un código de recuperación en 4 grupos de 4 (ABCD-EFGH-JKMN-PQRS), venga como venga. */
export const codigoRecuperacionEnGrupos = (codigo: string): string =>
  limpiar(codigo)
    .toUpperCase()
    .match(/.{1,4}/g)
    ?.join('-') ?? codigo;

/** Archivo de texto con los códigos de recuperación, para guardarlo fuera del celular. */
export function textoCodigosRecuperacion(codigos: readonly string[], cuenta: string): string {
  return [
    'GesThorHotel: códigos de recuperación',
    `Cuenta: ${cuenta}`,
    '',
    'Cada código sirve una sola vez para entrar si no tienes tu celular.',
    'Guárdalos en un lugar seguro, fuera del celular (en papel o en tu computador).',
    '',
    ...codigos.map(codigoRecuperacionEnGrupos),
    '',
  ].join('\n');
}
