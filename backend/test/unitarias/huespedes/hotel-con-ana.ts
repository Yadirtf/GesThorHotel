import { expect } from 'vitest';
import { armar, codigo, CONTACTO, pedido, recepcion } from './huespedes-en-memoria';

export { armar, codigo, CONTACTO, leido, pedido, recepcion } from './huespedes-en-memoria';

/** Un hotel con el contacto para datos personales puesto. */
export async function hotel(...opciones: Parameters<typeof armar>) {
  const h = armar(...opciones);
  expect(codigo(await h.contacto.definir(recepcion, CONTACTO))).toBe('ok');
  return h;
}
/** Un hotel con Ana registrada. */
export async function conAna() {
  const h = await hotel();
  const ana = pedido();
  expect(codigo(await h.registrar.ejecutar(recepcion, ana))).toBe('ok');
  return { h, ana, id: ana.huespedId };
}
