import { randomBytes } from 'node:crypto';
import { Algorithm, hash, verify } from '@node-rs/argon2';
import type { Hasheador } from '../aplicacion/puertos/hasheador';

/** Parámetros mínimos de OWASP para Argon2id (ADR-0012): 19 MiB, 2 iteraciones, paralelismo 1. */
export const PARAMETROS_ARGON2 = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

export class HasheadorArgon2 implements Hasheador {
  /** Hash de una contraseña al azar, con los mismos parámetros: se calcula una vez y se reusa. */
  private ficticio: Promise<string> | null = null;

  hashear(contrasena: string): Promise<string> {
    return hash(contrasena, PARAMETROS_ARGON2);
  }

  async verificar(hashGuardado: string, contrasena: string): Promise<boolean> {
    try {
      return await verify(hashGuardado, contrasena);
    } catch {
      return false;
    }
  }

  async compararSinCuenta(contrasena: string): Promise<void> {
    this.ficticio ??= hash(randomBytes(32).toString('base64url'), PARAMETROS_ARGON2);
    await this.verificar(await this.ficticio, contrasena);
  }
}
