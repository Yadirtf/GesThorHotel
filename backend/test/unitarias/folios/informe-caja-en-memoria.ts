import { randomUUID } from 'node:crypto';
import type { Fecha } from '@gesthor/dominio';
import type { Tramo } from '../../../src/compartido/dominio/periodo-de-informe';
import { ConsultarInformeCaja } from '../../../src/modulos/folios/aplicacion/consultar-informe-caja';
import type {
  AnotadoPorCuenta,
  LectorInformeCaja,
} from '../../../src/modulos/folios/aplicacion/puertos/informe-caja';
import { MEDIOS } from '../../../src/modulos/folios/dominio/movimiento';
import { montos } from './caja-en-memoria';
import { pesos } from './folios-en-memoria';

/** El informe de caja con las lecturas en memoria (#110): una caja de Ana con de todo. */
export const [ANA, RESERVA, EMPRESA] = [
  'cuenta-ana',
  randomUUID() as string,
  randomUUID() as string,
];
export const PERSONA = { miembroId: randomUUID() as string, nombre: 'Ana' };
export const ABIERTA_EN = '2026-12-02T13:00:00.000Z';
export const REGISTRADA = '2026-12-02T15:00:00.000Z';
const caja = (id: string) => ({
  turno: {
    ...{ id, abiertoPor: ANA, abiertoEn: new Date(ABIERTA_EN), base: pesos(10_000n) },
    cierre: {
      ...{ cerradoPor: ANA, cerradoEn: new Date('2026-12-02T21:00:00.000Z') },
      renglones: MEDIOS.map((medio) => ({
        medio,
        ...{ esperado: montos({ efectivo: 60_000n })[medio], motivo: null },
        contado: montos({ efectivo: 60_000n })[medio],
      })),
    },
  },
  recibido: montos({ efectivo: 50_000n }),
});
export const [CAJA, OTRA] = [randomUUID() as string, randomUUID() as string];
const anotado: AnotadoPorCuenta = {
  ...{ cuentaId: ANA, medio: 'efectivo' as const, cobradoHuespedes: pesos(80_000n) },
  ...{ devuelto: pesos(20_000n), anulado: pesos(-10_000n) },
};
export const suceso = (n: number) => ({
  ...{ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, medio: 'efectivo' as const },
  ...{ monto: pesos(10_000n), registradoEn: new Date(REGISTRADA) },
});
export const ANDINOS = {
  ...{ companiaId: EMPRESA, nit: '900123456', razonSocial: 'Andinos S.A.S.' },
  archivada: false,
};
export const pedido = { tramos: [] as Tramo[], devoluciones: 1 };
const lector: LectorInformeCaja = {
  resumen: (_, tramo) => {
    pedido.tramos.push(tramo);
    return Promise.resolve({
      ...{
        abiertas: { cuantas: 1, desde: new Date(ABIERTA_EN) },
        anuladoDeAntes: [
          { cuentaId: ANA, cuantas: 2 },
          { cuentaId: null, cuantas: 1 },
        ],
        cajas: [
          { cuentaId: ANA, turnos: 2 },
          { cuentaId: 'x', turnos: 1 },
        ],
      },
      anotado: [anotado],
      retenciones: Array.from({ length: 201 }, () => ({
        ...{ companiaId: EMPRESA, retencion: 'reteica' as const, cuentaId: 'x', cuantas: 1 },
        ...{ vigente: pesos(5_000n), anulado: pesos(0n) },
      })),
    });
  },
  turnos: (_, __, { cuantos }) =>
    Promise.resolve(
      Array.from({ length: cuantos }, (_, n) => ({
        ...caja(n === 29 ? OTRA : CAJA),
        senales: { devolucionesDeQuienCobro: 1, anulaciones: 2 },
      })),
    ),
  detalle: (_, id) =>
    Promise.resolve(
      id === CAJA
        ? {
            ...{ leido: caja(CAJA), anotado: [anotado] },
            devoluciones: Array.from({ length: pedido.devoluciones }, (_, n) => ({
              ...{ ...suceso(n), reservaId: RESERVA, deQuienCobro: true, anulada: false },
            })),
            anulaciones: [
              {
                ...{ ...suceso(500), clase: 'pago' as const, reservaId: RESERVA, cuentaId: null },
                motivo: 'repetido' as const,
              },
              {
                ...{
                  ...suceso(501),
                  clase: 'pago-empresa' as const,
                  companiaId: EMPRESA,
                  cuentaId: ANA,
                },
                motivo: 'empresa-equivocada' as const,
              },
            ],
          }
        : null,
    ),
};
export const consultar = new ConsultarInformeCaja(
  lector,
  { leer: () => Promise.resolve({ personas: [{ ...PERSONA, cuentaId: ANA }] }) },
  { varias: () => Promise.resolve(new Map([[EMPRESA, ANDINOS]])) },
  {
    leer: () => {
      const [entrada, salida] = ['2026-12-01', '2026-12-03'] as Fecha[] as [Fecha, Fecha];
      return Promise.resolve(new Map([[RESERVA, { numero: 1043, entrada, salida }]]));
    },
  },
);
