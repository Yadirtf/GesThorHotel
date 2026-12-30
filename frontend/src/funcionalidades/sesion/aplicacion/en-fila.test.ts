import { describe, expect, it } from 'vitest';

import { exito, type Resultado } from '@gesthor/dominio';

import type { ErrorSesion, PasoEntrada } from '../dominio/sesion';
import { enFila } from './en-fila';
import type { ServicioSesion } from './puertos/servicio-sesion';

describe('Lo que cambia la cookie va de a uno (#104)', () => {
  it('entrar espera la renovación en camino, y falle o no la que iba, sigue', async () => {
    const orden: string[] = [];
    const soltar: (() => void)[] = [];
    const demora = <T>(nombre: string, valor: T, falla = false) => {
      orden.push(`sale ${nombre}`);
      return new Promise<Resultado<T, ErrorSesion>>((listo, no) => {
        soltar.push(() => {
          orden.push(`llega ${nombre}`);
          if (falla) no(new Error('se cortó'));
          else listo(exito(valor));
        });
      });
    };
    const vence = new Date(0);
    const paso: PasoEntrada = { tipo: 'abierta', venceEn: vence };
    const servicio = enFila({
      renovar: () => demora('renovar', vence, true),
      entrar: () => demora('entrar', paso),
      cerrar: () => demora('cerrar', undefined),
    } as Partial<ServicioSesion> as ServicioSesion);

    const renovacion = servicio.renovar().catch(() => 'se cortó');
    const entrada = servicio.entrar({ identificador: 'bea', contrasena: 'x' });
    expect(orden).toEqual(['sale renovar']);
    soltar[0]?.();
    expect(await renovacion).toBe('se cortó');
    await Promise.resolve();
    await Promise.resolve();
    expect(orden).toEqual(['sale renovar', 'llega renovar', 'sale entrar']);
    soltar[1]?.();
    expect(await entrada).toEqual(exito(paso));
    await Promise.resolve();
    await Promise.resolve();
    // Sin nadie delante sale en el acto: al cerrar, el token se olvida justo después.
    void servicio.cerrar();
    expect(orden.at(-1)).toBe('sale cerrar');
  });
});
