import { describe, expect, it } from 'vitest';

import { detallesDe } from './detalles';
import { movimientoDe } from './ejemplos';
import { contar } from './frases';
import { hoyEnColombia } from './por-dia';

const frase = (parcial: Parameters<typeof movimientoDe>[0]) =>
  contar(movimientoDe({ autor: null, ...parcial }));

describe('el soporte de GesThorHotel en la actividad (#118)', () => {
  it('dice que entró, que no puede cambiar nada y por qué', () => {
    const cambios = [
      { campo: 'motivoSoporte' as const, de: null, antes: null, despues: 'La caja no cuadra' },
    ];
    const parcial = { tipo: 'identidad.soporte-iniciado' as const, detalle: { cambios } };
    expect(frase(parcial)).toEqual({
      quien: null,
      que: 'Soporte de GesThorHotel entró a ver tu hotel, sin poder cambiar nada',
    });
    expect(detallesDe(movimientoDe(parcial), hoyEnColombia())).toEqual([
      'Por qué: La caja no cuadra',
    ]);
  });

  it('y cuándo terminó', () => {
    const tipo = 'identidad.soporte-terminado' as const;
    expect(frase({ tipo }).que).toBe('Soporte de GesThorHotel terminó su visita');
    expect(frase({ tipo, detalle: { variante: 'vencio' } }).que).toBe(
      'Soporte de GesThorHotel terminó su visita: se acabó el tiempo',
    );
  });
});
