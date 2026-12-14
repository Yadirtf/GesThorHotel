import { firmarPeticion, type PeticionFirmable } from '../src/index.js';

export const SECRETO = 'a'.repeat(32) + '-secreto-de-prueba';
export const OTRO = 'b'.repeat(40);
export const AHORA = 1_765_000_000;
export const PETICION: PeticionFirmable = {
  metodo: 'POST',
  ruta: '/api/v1/borde/x?y=1',
  cuerpo: '{"a":1}',
};

export const OPENSSL_SALUD_BORDE =
  'bbedad44d3d4f232d1b0644bda0d94dfb6c53a8a8a770c52c04b9a031854da25';
export const SOBRE = { emisor: 'salud-borde', destino: 'nucleo' };

export async function firmar(
  peticion = PETICION,
  secreto = SECRETO,
  ahora = AHORA,
  nonce?: string,
) {
  const datos = { ...SOBRE, secreto, ahora };
  const r = await firmarPeticion(peticion, nonce ? { ...datos, nonce } : datos);
  if (!r.ok) throw new Error(r.error);
  return r.valor;
}

/** El núcleo acepta a salud-borde con las llaves dadas y a nadie más. */
export const llaves =
  (...secretos: string[]) =>
  (emisor: string) =>
    emisor === 'salud-borde' ? secretos : [];
