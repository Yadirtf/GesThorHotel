import { createHash } from 'node:crypto';

/** SHA-256 de un texto: así se guardan los refresh y las claves de freno, nunca en claro. */
export const huella = (texto: string): Buffer =>
  createHash('sha256').update(texto, 'utf8').digest();
