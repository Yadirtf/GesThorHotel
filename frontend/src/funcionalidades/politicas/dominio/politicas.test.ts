import { describe, expect, it } from 'vitest';

import { frasesPoliticas, textoHora } from './frases-politicas';
import { aElegidas, dePoliticasElegidas, type Politicas, validarPoliticas } from './politicas';

const BASE: Politicas = {
  horaEntrada: '15:00',
  horaSalida: '12:00',
  diasCancelacionGratis: null,
  recibeNinos: true,
  recibeMascotas: false,
};

describe('políticas elegidas', () => {
  it('ida y vuelta sin perder nada', () => {
    for (const dias of [null, 0, 1, 3, 7] as const) {
      const p = { ...BASE, diasCancelacionGratis: dias, recibeMascotas: true };
      expect(dePoliticasElegidas(aElegidas(p))).toEqual(p);
    }
  });

  it('pide las dos horas y que la salida no sea después', () => {
    const e = aElegidas(BASE);
    expect(validarPoliticas(e)).toEqual({});
    expect(validarPoliticas({ ...e, horaEntrada: '12:00' })).toEqual({});
    expect(Object.keys(validarPoliticas({ ...e, horaEntrada: '', horaSalida: '' }))).toEqual([
      'horaEntrada',
      'horaSalida',
    ]);
    expect(validarPoliticas({ ...e, horaEntrada: '11:00' })).toEqual({
      horaSalida: 'El check-out no puede ser después del check-in',
    });
  });
});

describe('lo que se le dice al huésped', () => {
  it('la hora como se dice en voz alta', () => {
    expect(['00:00', '01:00', '11:00', '12:00', '13:00', '23:00'].map(textoHora)).toEqual([
      '12:00 de la noche',
      '1:00 a. m.',
      '11:00 a. m.',
      '12:00 del día',
      '1:00 p. m.',
      '11:00 p. m.',
    ]);
  });

  it('una frase por tema', () => {
    expect(frasesPoliticas(BASE)).toEqual([
      'Puedes llegar desde las 3:00 p. m. y la salida es hasta las 12:00 del día.',
      'Puedes cancelar sin costo.',
      'Recibimos niños; cada uno cuenta como una persona en el precio.',
      'No recibimos mascotas. Los perros guía y de asistencia sí pueden entrar.',
    ]);
  });

  it('dice hasta cuándo se cancela gratis y cuánto se cobra', () => {
    const de = (dias: 0 | 1 | 3) =>
      frasesPoliticas({ ...BASE, horaEntrada: '13:00', diasCancelacionGratis: dias })[1];
    expect(de(0)).toBe(
      'Cancelas gratis hasta la 1:00 p. m. del día de tu llegada. ' +
        'Si cancelas después o no llegas, se cobra el 20\u00a0% del valor total de la reserva.',
    );
    expect(de(1)).toMatch(
      /^Cancelas gratis hasta la 1:00 p\. m\. del día anterior a tu llegada\. /,
    );
    expect(de(3)).toMatch(/^Cancelas gratis hasta la 1:00 p\. m\., 3 días antes de tu llegada\. /);
  });
});
