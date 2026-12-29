import type { Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { type Estadia, type Habitacion, leerVistaLlegadas, turnoDe } from './turno';

const HOY = '2026-12-31' as Fecha;
const estadia = (numero: number, entrada: string, salida: string): Estadia => ({
  ...{ reservaId: `r${numero}`, numero, huesped: null, personas: 2, tipoVendidoId: null },
  grupo: null,
  alojado: false,
  yaSalio: false,
  ...{ entrada: entrada as Fecha, salida: salida as Fecha },
});
const habitacion = (
  numero: string,
  estado: Habitacion['estado'],
  ...estadias: readonly Estadia[]
): Habitacion => ({ habitacionId: `h${numero}`, numero, tipoId: 't', estado, estadias });
const turno = (...habitaciones: readonly Habitacion[]) => turnoDe({ hoy: HOY, habitaciones });
const llega = estadia(1, HOY, '2027-01-02');
const numeros = (lista: readonly { readonly estadia: Estadia }[]) =>
  lista.map((m) => m.estadia.numero);

describe('el turno de hoy', () => {
  it('separa quién llega, quién sale y quién llegaba ayer; una sola noche va en dos listas', () => {
    const { llegan, salen, llegabanAyer } = turno(
      habitacion('101', 'limpia', llega),
      habitacion('102', 'sucia', estadia(2, '2026-12-30', HOY)),
      habitacion('103', 'sucia', estadia(3, '2026-12-30', '2027-01-04')),
      habitacion('104', 'sucia', estadia(4, '2026-12-28', '2027-01-04')),
    );
    expect(numeros(llegan)).toEqual([1]);
    expect(numeros(salen)).toEqual([2]);
    expect(numeros(llegabanAyer)).toEqual([2, 3]);
  });

  it.each([
    ['limpia', 'lista'],
    ['inspeccionada', 'lista'],
    ['sucia', 'por-limpiar'],
    ['fuera-de-servicio', 'fuera-de-servicio'],
    [null, 'retirada'],
  ] as const)('%s: %s', (estado, preparacion) => {
    expect(turno(habitacion('101', estado, llega)).llegan[0]?.preparacion).toBe(preparacion);
  });

  it('limpia, pero hoy sale otro de ahí: no se da por lista', () => {
    const sale = estadia(2, '2026-12-29', HOY);
    const { llegan, salen } = turno(habitacion('101', 'limpia', sale, llega));
    expect(llegan[0]?.preparacion).toBe('por-confirmar');
    expect(salen[0]?.llegaOtro).toBe(true);
    const sucia = turno(habitacion('101', 'sucia', sale, llega));
    expect(sucia.llegan[0]?.preparacion).toBe('por-limpiar');
    expect(turno(habitacion('101', 'sucia', sale)).salen[0]?.llegaOtro).toBe(false);
  });

  it('si quien estaba ya hizo el check-out, la marca de limpia vale (#102)', () => {
    const salio = { ...estadia(2, '2026-12-29', HOY), alojado: true, yaSalio: true };
    const { llegan } = turno(habitacion('101', 'limpia', salio, llega));
    expect(llegan[0]).toMatchObject({ preparacion: 'lista', saleOtro: false });
  });

  it('de la dirección solo se lee lo que existe', () => {
    expect(leerVistaLlegadas({ ver: 'salen' })).toEqual({ ver: 'salen' });
    expect(leerVistaLlegadas({ ver: 'ayer', otra: 1 })).toEqual({ ver: 'ayer' });
    for (const ver of ['llegan', 'x', 3, undefined]) expect(leerVistaLlegadas({ ver })).toEqual({});
  });
});
