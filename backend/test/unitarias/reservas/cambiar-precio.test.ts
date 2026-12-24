import { Dinero, type Fecha } from '@gesthor/dominio';
import { beforeEach, describe, expect, it } from 'vitest';
import { alargar, cotizar, H102, mover, preparar, sede, subirTarifa } from './apoyo-cambiar';
import { uuid } from './reservas-en-memoria';

const PLAN = {
  ...{ planId: uuid(70), nombre: 'Semana', suplemento: null, descuento: 10 },
  noReembolsable: false,
  convenio: false,
};
beforeEach(preparar);

/** Cuánto vale una reserva a la que se le agregan noches (#85). */
describe('el precio de las noches nuevas', () => {
  it('las noches que ya tenía conservan su precio y la nueva vale lo de hoy', async () => {
    subirTarifa();
    expect(await cotizar(alargar)).toMatchObject({
      ...{ totalAntes: '360000.00', total: '560000.00', agregadas: 1, quitadas: 0 },
    });
    expect(await mover(alargar)).toBe('reserva.precio_cambio');
    expect(await mover({ ...alargar, totalVisto: '540000.00' })).toBe('reserva.precio_cambio');
    expect(await mover({ ...alargar, totalVisto: '560000.00' })).toBe(
      '2027-01-10 2027-01-13 560000.00',
    );
  });

  it('agregar en las dos puntas no depende del precio de las noches de en medio', async () => {
    const [enero, precio] = [uuid(50), Dinero.dePesos(200_000n)];
    const temporada = (id: string, dia: Fecha) => ({
      ...{ temporadaId: id, nombre: dia, estanciaMinima: null, desde: dia, hasta: dia },
      precios: [{ tipoId: uuid(1), precio, porPersonas: null }],
    });
    sede.tarifas.base = [];
    sede.tarifas.temporadas.push(
      temporada(enero, '2027-01-09' as Fecha),
      temporada(uuid(51), '2027-01-12' as Fecha),
    );
    expect(await cotizar({ entrada: '2027-01-09', salida: '2027-01-13' })).toMatchObject({
      ...{ total: '760000.00', agregadas: 2, quitadas: 0 },
    });
  });

  it('la noche nueva cobra a sus personas y lleva su plan', async () => {
    const adicional = { incluidas: 1, precio: Dinero.dePesos(30_000n) };
    sede.tarifas.base[0] = { ...sede.tarifas.base[0]!, porPersonas: { una: null, adicional } };
    expect(await cotizar(alargar)).toMatchObject({ total: '570000.00' });
    sede.tarifas.planes.push(PLAN);
    sede.reservas[0] = { ...sede.reservas[0]!, planId: PLAN.planId };
    expect(await cotizar(alargar)).toMatchObject({ total: '549000.00' });
  });

  it('con el convenio con que se vendió, aunque su empresa ya no lo tenga', async () => {
    sede.tarifas.planes.push({ ...PLAN, convenio: true });
    sede.reservas[0] = { ...sede.reservas[0]!, planId: PLAN.planId };
    expect(await cotizar(alargar)).toMatchObject({ total: '522000.00' });
  });

  it('con su plan archivado no se le agregan noches, pero sí se mueve', async () => {
    sede.reservas[0] = { ...sede.reservas[0]!, planId: uuid(70) };
    expect(await cotizar(alargar)).toBe('reserva.plan_archivado');
    expect(await mover({ habitacionId: H102 })).toMatch(/360000\.00$/);
  });

  it('sin precio para la noche nueva no se alarga', async () => {
    sede.tarifas.base = [];
    expect(await cotizar(alargar)).toBe('estadia.sin_precio');
    expect(await mover({ ...alargar, totalVisto: '540000.00' })).toBe('estadia.sin_precio');
  });

  it('si otra persona ya la dejó igual pero por otro total, vale el que se le dijo', async () => {
    expect(await mover({ ...alargar, totalVisto: '540000.00' })).toMatch(/540000\.00$/);
    expect(await mover({ ...alargar, totalVisto: '560000.00' })).toBe('reserva.precio_cambio');
  });
});
