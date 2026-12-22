import { describe, expect, it } from 'vitest';
import {
  POLITICA_POR_DEFECTO,
  type PoliticaSede,
  siguientePolitica,
} from '../../../src/modulos/reservas/dominio/politica-sede';

const con = (cambios: Partial<PoliticaSede> = {}) => ({ ...POLITICA_POR_DEFECTO, ...cambios });
const codigoDe = (r: ReturnType<typeof siguientePolitica>) =>
  r.ok ? r.valor.numero : r.error.codigo;

describe('políticas de la sede', () => {
  it('por defecto no cobran por cancelar: eso lo elige el hotel', () => {
    expect(POLITICA_POR_DEFECTO.diasCancelacionGratis).toBeNull();
  });

  it('la salida puede ser a la misma hora de la entrada, no después', () => {
    const vigente = { ...con(), numero: 0 };
    const pedir = (horaEntrada: string, horaSalida: string) =>
      codigoDe(siguientePolitica(vigente, 0, con({ horaEntrada, horaSalida })));
    expect(pedir('12:00', '12:00')).toBe(1);
    expect(pedir('00:00', '00:00')).toBe(1);
    expect(pedir('12:00', '13:00')).toBe('politicas.horas_invalidas');
    expect(pedir('09:00', '10:00')).toBe('politicas.horas_invalidas');
  });

  it('guardar las de por defecto sin cambiarlas también crea la versión 1: alguien las revisó', () => {
    expect(codigoDe(siguientePolitica({ ...con(), numero: 0 }, 0, con()))).toBe(1);
  });

  it('repetir lo mismo devuelve la vigente, aunque la versión sea vieja', () => {
    const vigente = { ...con({ recibeMascotas: true }), numero: 4 };
    const r = siguientePolitica(vigente, 3, con({ recibeMascotas: true }));
    expect(r.ok && r.valor).toBe(vigente);
  });

  it('con una versión vieja o inventada no pisa el cambio de otro', () => {
    const vigente = { ...con({ recibeMascotas: true }), numero: 4 };
    for (const vista of [0, 3, 5]) {
      expect(codigoDe(siguientePolitica(vigente, vista, con({ recibeNinos: false })))).toBe(
        'politicas.version_vieja',
      );
    }
    expect(codigoDe(siguientePolitica(vigente, 4, con({ recibeNinos: false })))).toBe(5);
  });

  it('si la primera reserva guardó las de por defecto, quien vio la 0 no choca', () => {
    const fijada = { ...con(), numero: 1 };
    expect(codigoDe(siguientePolitica(fijada, 0, con({ recibeMascotas: true })))).toBe(2);
  });
});
