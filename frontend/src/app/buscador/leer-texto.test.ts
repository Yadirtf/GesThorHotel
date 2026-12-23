import { describe, expect, it } from 'vitest';

import { leerTexto } from './leer-texto';

describe('Lo que se escribe en el buscador (#84)', () => {
  it.each([
    ['Hab 305', '305', 'habitacion'],
    ['habitación  305', '305', 'habitacion'],
    ['cuarto 12', '12', 'habitacion'],
    ['reserva 1042', '1042', 'reserva'],
    ['Res. #1042', '#1042', 'reserva'],
  ])('«%s» ya dice qué busca', (escrito, texto, solo) => {
    expect(leerTexto(escrito)).toEqual({ texto, solo });
  });

  it.each(['reserva', 'Habib Reyes', 'resto 10', '1042', 'AB123456'])(
    '«%s» se busca en todo',
    (escrito) => {
      expect(leerTexto(escrito)).toEqual({ texto: escrito, solo: null });
    },
  );
});
