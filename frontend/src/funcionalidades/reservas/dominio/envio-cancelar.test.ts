import { describe, expect, it } from 'vitest';

import { alCerrar, alEnviar, alFallar, envioDe, type Pregunta } from './envio-cancelar';

const pregunta = (reservaId: string) =>
  ({ reserva: { reservaId }, accion: 'cancelar' }) as Pregunta;
const [A, B] = [pregunta('a'), pregunta('b')];

describe('lo que se mandó a cancelar', () => {
  it('un rechazo que no miró la reserva no aclara un intento sin respuesta', () => {
    const dudosa = alEnviar(alFallar(alEnviar([], A), 'a', 'sin-conexion'), A);
    for (const error of ['muy-seguido', 'sin-permiso', 'pide-contrasena'] as const) {
      expect(envioDe(alFallar(dudosa, 'a', error), 'a')?.error).toBe('inesperado');
      expect(envioDe(alFallar(alEnviar([], A), 'a', error), 'a')?.error).toBe(error);
    }
    const mirada = envioDe(alFallar(dudosa, 'a', 'cobro-cambio'), 'a');
    expect(mirada).toMatchObject({ error: 'cobro-cambio', dudoso: false });
  });

  it('dos reservas no se pisan, y al cerrar solo se olvida lo que ya se supo', () => {
    let envios = alEnviar(alEnviar([], A), B);
    envios = alCerrar(alFallar(envios, 'b', 'ya-no-activa'), 'b');
    expect(envioDe(envios, 'b')).toBeNull();
    expect(envioDe(alCerrar(envios, 'a'), 'a')?.error).toBeNull();
    expect(alCerrar(alFallar(envios, 'a', 'sin-conexion'), 'a')).toHaveLength(1);
  });
});
