import { Dinero, type Fecha } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import { CerrarDia } from '../../../src/modulos/cierre-dia/aplicacion/cerrar-dia';
import { ConsultarCierre } from '../../../src/modulos/cierre-dia/aplicacion/consultar-cierre';
import type {
  CambiosDelCierre,
  Pendientes,
  RepositorioCierres,
} from '../../../src/modulos/cierre-dia/aplicacion/puertos/cierres';
import type { DiasPorCerrar } from '../../../src/modulos/cierre-dia/dominio/dias-por-cerrar';

const ID = '3f0c8a52-6f1e-4b7a-9c55-0f1d2e3a4b5c';
const quien = {
  empresaId: ID,
  cuentaId: ID,
  acceso: { sedeActivaId: ID, sedes: [{ sedeId: ID }] },
} as unknown as Solicitante;
const reloj = { ahora: () => new Date('2027-02-05T08:00:00-05:00') };
const PENDIENTES: Pendientes = {
  llegadas: {
    cuantas: 120,
    primeras: [
      {
        ...{ reservaId: 'r1', habitacion: '101', conSenales: true },
        noLlego: { penalidad: Dinero.cero(), hastaCuando: '2027-02-10' as Fecha },
      },
    ],
  },
  salidas: { cuantas: 1, primeras: [{ reservaId: 'r2', habitacion: '102' }] },
  cajas: {
    cuantas: 1,
    primeras: [{ abiertaPor: 'ana', abiertaEn: new Date('2027-02-04T20:00:00Z') }],
  },
};

/** Un cierre en memoria, con lo que respondería cada marca. */
function enMemoria(
  ultimo: string | null,
  marcas: { aplica?: boolean; yaEstan?: boolean; senales?: boolean } = {},
) {
  const hecho: { dias: DiasPorCerrar[]; eventos: EventoDominio[]; hasta: Fecha[] } = {
    ...{ dias: [], eventos: [], hasta: [] },
  };
  const cambios: CambiosDelCierre = {
    ultimo: ultimo as Fecha | null,
    conSenales: (ids) => Promise.resolve(new Set(marcas.senales ? ids : [])),
    marcarNoLlegaron: (m) => Promise.resolve(m.length > 0 && marcas.aplica !== false),
    yaMarcadas: () => Promise.resolve(marcas.yaEstan !== false),
    cerrar: (dias) => Promise.resolve(void hecho.dias.push(dias)),
    registrar: (evento) => Promise.resolve(void hecho.eventos.push(evento)),
  };
  const repositorio: RepositorioCierres = {
    leer: (_c, _a, hastaDe) => {
      hecho.hasta.push(hastaDe(cambios.ultimo));
      return Promise.resolve({ ultimo: cambios.ultimo, pendientes: PENDIENTES });
    },
    cambiar: (_c, trabajo) => trabajo(cambios),
  };
  return { hecho, repositorio };
}
const marca = [{ reservaId: 'r1', penalidadVista: '0.00', senalesVistas: false }];
async function pedir(
  ultimo: string | null,
  desde: string,
  hasta: string,
  marcas: Parameters<typeof enMemoria>[1] = {},
) {
  const { hecho, repositorio } = enMemoria(ultimo, marcas);
  const r = await new CerrarDia(repositorio, reloj).ejecutar(quien, {
    ...{ desde, hasta, noLlegaron: marca },
  });
  return { codigo: r.ok ? 'ok' : r.error.codigo, ...hecho };
}

describe('cerrar el día', () => {
  it('cierra, y el hecho lleva solo los días', async () => {
    const { codigo, dias, eventos } = await pedir('2027-02-02', '2027-02-03', '2027-02-04');
    expect(codigo).toBe('ok');
    expect(dias).toEqual([{ desde: '2027-02-03', hasta: '2027-02-04' }]);
    expect(eventos.map((e) => e.carga)).toEqual([{ desde: '2027-02-03', hasta: '2027-02-04' }]);
  });

  it.each([
    ['todavía no termina', '2027-02-04', '2027-02-05', '2027-02-05', {}, 'cierre.nada_por_cerrar'],
    ['pasa de ayer', '2027-02-03', '2027-02-04', '2027-02-05', {}, 'cierre.nada_por_cerrar'],
    ['se salta uno', '2027-02-02', '2027-02-04', '2027-02-04', {}, 'cierre.cambio'],
    ['va antes del primero', null, '2027-02-04', '2027-02-03', {}, 'cierre.cambio'],
    ['fecha que no existe', '2027-02-02', '2027-02-03', '2027-02-02x', {}, 'cierre.cambio'],
    [
      'una marca cambió',
      '2027-02-03',
      '2027-02-04',
      '2027-02-04',
      { aplica: false },
      'cierre.cambio',
    ],
    [
      'apareció un consumo',
      '2027-02-03',
      '2027-02-04',
      '2027-02-04',
      { senales: true },
      'cierre.cambio',
    ],
    [
      'otro cerró sin la marca',
      '2027-02-04',
      '2027-02-04',
      '2027-02-04',
      { yaEstan: false },
      'cierre.ya_cerrado',
    ],
    ['repetido', '2027-02-04', '2027-02-04', '2027-02-04', {}, 'ok'],
  ] as const)('%s: no escribe nada', async (_, ultimo, desde, hasta, marcas, esperado) => {
    const { codigo, dias, eventos } = await pedir(ultimo, desde, hasta, marcas);
    expect(codigo).toBe(esperado);
    expect([dias, eventos]).toEqual([[], []]);
  });
});

describe('ver lo que falta', () => {
  const nombres = {
    reservas: (_: unknown, ids: readonly string[]) =>
      Promise.resolve(
        ids.map((reservaId, i) => ({
          ...{ reservaId, numero: i + 1, huesped: null },
          ...{ entrada: '2027-02-03' as Fecha, salida: '2027-02-06' as Fecha },
        })),
      ),
    personas: () => Promise.resolve(new Map([['ana', 'Ana Ruiz']])),
  };
  const ver = async (ultimo: string | null) => {
    const { hecho, repositorio } = enMemoria(ultimo);
    const vista = await new ConsultarCierre(repositorio, nombres, reloj).ejecutar(quien);
    return { vista, hasta: hecho.hasta[0] };
  };

  it('pone los nombres y conserva cuántas hay en total', async () => {
    const { vista, hasta } = await ver('2027-02-02');
    expect(hasta).toBe('2027-02-04');
    expect(vista.porCerrar).toEqual({ desde: '2027-02-03', hasta: '2027-02-04' });
    expect(vista.llegadas).toMatchObject({
      cuantas: 120,
      primeras: [{ numero: 1, habitacion: '101' }],
    });
    expect(vista.salidas.primeras[0]).toMatchObject({ numero: 2, habitacion: '102' });
    expect(vista.cajas.primeras[0]).toMatchObject({ persona: 'Ana Ruiz' });
  });

  it('al día, lo que quedó sin resolver se sigue viendo', async () => {
    const { vista, hasta } = await ver('2027-02-04');
    expect([vista.porCerrar, hasta]).toEqual([null, '2027-02-04']);
    expect(vista.llegadas.primeras).toHaveLength(1);
  });
});
