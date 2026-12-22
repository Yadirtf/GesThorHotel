import { randomBytes } from 'node:crypto';
import { Algorithm, hash, verify } from '@node-rs/argon2';
import type { Semaforo } from '../../../compartido/infraestructura/concurrencia/semaforo';
import type { Comparar, Hasheador } from '../aplicacion/puertos/hasheador';

/** Parámetros mínimos de OWASP para Argon2id (ADR-0012): 19 MiB, 2 iteraciones, paralelismo 1. */
export const PARAMETROS_ARGON2 = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

/**
 * 4 a la vez son 76 MiB, holgado en la instancia más pequeña de Render (512 MiB) y lo que da el pool de libuv
 * por defecto. Hasta 32 esperan turno, como mucho 2 s; con un cálculo de ~50 ms eso drena de sobra.
 */
export const LIMITES_ARGON2 = { maximo: 4, enEspera: 32, esperaMs: 2_000 } as const;

/** Un hash mal formado no lanza: no coincide. */
const comparar = (hashGuardado: string, secreto: string) =>
  verify(hashGuardado, secreto).catch(() => false);

/**
 * Cada cálculo reserva 19 MiB y ocupa un hilo del pool de libuv. El semáforo limita cuántos corren a la vez
 * en la instancia (#153): una ráfaga de registros o inicios de sesión recibe 503 reintentable en vez de
 * agotar la memoria. Los que esperan turno no tienen el hash a medias: aún no empezaron.
 */
export class HasheadorArgon2 implements Hasheador {
  /** Hash de una contraseña al azar, con los mismos parámetros: se calcula una vez y se reusa. */
  private ficticio: Promise<string> | null = null;

  constructor(private readonly semaforo: Semaforo) {}

  saturado(): boolean {
    return this.semaforo.lleno();
  }

  hashear(contrasena: string): Promise<string> {
    return this.semaforo.ejecutar(() => hash(contrasena, PARAMETROS_ARGON2));
  }

  verificar(hashGuardado: string, contrasena: string): Promise<boolean> {
    return this.semaforo.ejecutar(() => comparar(hashGuardado, contrasena));
  }

  async conCupo<T>(trabajo: (comparar: Comparar) => Promise<T>): Promise<T> {
    const ficticio = await this.hashFicticio();
    return this.semaforo.ejecutar(() =>
      trabajo(async (hashGuardado, secreto) => {
        const coincide = await comparar(hashGuardado ?? ficticio, secreto);
        return hashGuardado !== null && coincide;
      }),
    );
  }

  async compararSinCuenta(contrasena: string): Promise<void> {
    await this.verificar(await this.hashFicticio(), contrasena);
  }

  /** Se calcula fuera del semáforo, una sola vez por proceso; las comparaciones sí entran. */
  private hashFicticio(): Promise<string> {
    return (this.ficticio ??= hash(randomBytes(32).toString('base64url'), PARAMETROS_ARGON2));
  }
}
