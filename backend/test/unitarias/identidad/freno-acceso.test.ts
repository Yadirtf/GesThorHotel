import { describe, expect, it } from 'vitest';
import {
  bloqueoVigente,
  contarIntento,
  type EstadoFreno,
  registrarFallo,
} from '../../../src/modulos/identidad/dominio/freno-acceso';

const T0 = new Date('2026-12-15T12:00:00Z');
const mas = (ms: number) => new Date(T0.getTime() + ms);
const MIN = 60_000;

function fallar(veces: number, desde: EstadoFreno | null = null, ahora = T0): EstadoFreno | null {
  let estado = desde;
  for (let i = 0; i < veces; i++) estado = registrarFallo(estado, ahora);
  return estado;
}

describe('freno de acceso', () => {
  it('los primeros 4 fallos no bloquean', () => {
    const estado = fallar(4);
    expect(estado).toMatchObject({ fallos: 4, bloqueadoHasta: null });
    expect(bloqueoVigente(estado, T0)).toBeNull();
  });

  it('desde el 5.º fallo bloquea 1, 2, 4, 8 y como máximo 15 minutos', () => {
    const duraciones = [5, 6, 7, 8, 9, 10].map((n) => {
      const hasta = fallar(n)?.bloqueadoHasta;
      return hasta ? (hasta.getTime() - T0.getTime()) / MIN : null;
    });
    expect(duraciones).toEqual([1, 2, 4, 8, 15, 15]);
  });

  it('el bloqueo termina a su hora', () => {
    const estado = fallar(5);
    expect(bloqueoVigente(estado, mas(59_000))).toEqual(mas(MIN));
    expect(bloqueoVigente(estado, mas(MIN))).toBeNull();
  });

  it('los fallos se olvidan tras 15 minutos sin otro fallo', () => {
    const viejo = fallar(4);
    expect(registrarFallo(viejo, mas(15 * MIN + 1))).toMatchObject({
      fallos: 1,
      bloqueadoHasta: null,
    });
    expect(registrarFallo(viejo, mas(15 * MIN))).toMatchObject({ fallos: 5 });
  });

  it('el contador tiene tope para no pasar del límite de la tabla', () => {
    expect(fallar(1200)?.fallos).toBe(1000);
  });

  it('el olvido cuenta desde el fin del bloqueo, no desde el último fallo', () => {
    const bloqueado = fallar(9); // 15 minutos de bloqueo
    expect(registrarFallo(bloqueado, mas(25 * MIN))).toMatchObject({ fallos: 10 });
    expect(registrarFallo(bloqueado, mas(30 * MIN + 1))).toMatchObject({ fallos: 1 });
  });

  it('contar un intento: con bloqueo vigente no cuenta; el 5.º abre el bloqueo en el mismo paso', () => {
    const cuatro = fallar(4);
    const quinto = contarIntento(cuatro, T0);
    expect(quinto.intento).toEqual({ yaBloqueado: false, bloqueadoHasta: mas(MIN) });
    const sexto = contarIntento(quinto.estado, mas(30_000));
    expect(sexto.intento).toEqual({ yaBloqueado: true, bloqueadoHasta: mas(MIN) });
    expect(sexto.estado).toBe(quinto.estado);
    expect(contarIntento(null, T0).intento).toEqual({ yaBloqueado: false, bloqueadoHasta: null });
  });
});
