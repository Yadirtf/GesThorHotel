const DE_COLOMBIA = /^(?:3\d{9}|60\d{8})$/;
const DEL_MUNDO = /^[1-9]\d{6,14}$/;

/**
 * Teléfono en E.164 («+573001234567»). Sin indicativo es de Colombia; el de otro país lo trae con «+» o «00».
 * null si no puede ser un teléfono.
 */
export function leerTelefono(texto: string): string | null {
  const limpio = texto
    .normalize('NFKC')
    .replace(/[\s.()\-‐-―]/g, '')
    .replace(/^00/, '+');
  if (DE_COLOMBIA.test(limpio)) return `+57${limpio}`;
  const cifras = limpio.replace(/^\+/, '');
  if (cifras.startsWith('57')) return DE_COLOMBIA.test(cifras.slice(2)) ? `+${cifras}` : null;
  return limpio.startsWith('+') && DEL_MUNDO.test(cifras) ? `+${cifras}` : null;
}
