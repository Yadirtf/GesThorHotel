import { Algorithm, hash } from '@node-rs/argon2';
import type { Hasheador } from '../aplicacion/puertos/hasheador';

/** Parámetros mínimos de OWASP para Argon2id (ADR-0012): 19 MiB, 2 iteraciones, paralelismo 1. */
export const PARAMETROS_ARGON2 = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export class HasheadorArgon2 implements Hasheador {
  hashear(contrasena: string): Promise<string> {
    return hash(contrasena, PARAMETROS_ARGON2);
  }
}
