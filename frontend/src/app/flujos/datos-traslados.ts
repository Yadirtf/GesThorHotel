import { exito } from '@gesthor/dominio';

import { error, type Manejadores } from './app-falsa';
import { VIAJES } from './datos-companias';
import { abrirCuenta, FOLIO, folioDe, type renglon, TRASLADOS } from './datos-folios';
import { conReservas } from './datos-reservas';

export { TRASLADOS };
export const PASAR = 'POST /api/v1/reservas/{reservaId}/folio/traslados';
export const DESHACER = 'POST /api/v1/reservas/{reservaId}/folio/traslados/{trasladoId}/anulacion';

const { companiaId, razonSocial, nit } = VIAJES;
/** Por la que viene la reserva: paga después. */
export const LA_QUE_PAGA = {
  companiaId: companiaId as string | null,
  razonSocial: razonSocial as string | null,
  nit: nit as string | null,
  archivada: false,
  conCredito: true,
};
export const OCULTA = { ...LA_QUE_PAGA, companiaId: null, razonSocial: null, nit: null };
export const DUENO = conReservas('folios.gestionar', 'folios.anular_pagos');

const traslado = (cambio: object = {}) => ({
  id: crypto.randomUUID(),
  cuenta: 1,
  ...{ companiaId, razonSocial, monto: '180000.00' },
  registradoEn: new Date().toISOString(),
  anulacion: null as { anulaId: string; motivo: string } | null,
  ...cambio,
});

/** Una API que recuerda lo que se le pasó a la empresa, y no lo repite. */
export function abrirConEmpresa(
  {
    empresa = LA_QUE_PAGA,
    desde = null,
    pasada = false,
    movimientos = [],
    seCayo = () => false,
  }: {
    readonly empresa?: typeof LA_QUE_PAGA | null;
    readonly desde?: string | null;
    /** Ya está a cargo de la empresa. */
    readonly pasada?: boolean;
    /** Al volver a leer tampoco responde. */
    readonly seCayo?: () => boolean;
    readonly movimientos?: readonly ReturnType<typeof renglon>[];
  } = {},
  cambio: Manejadores = {},
) {
  const traslados = pasada ? [traslado()] : [];
  const vigentes = () =>
    traslados.filter((t) => !t.anulacion && !traslados.some((o) => o.anulacion?.anulaId === t.id));
  const folio = () => folioDe(movimientos, { aCargo: vigentes()[0]?.monto ?? '0.00' });
  const app = abrirCuenta({
    [FOLIO]: () => exito(folio()),
    [TRASLADOS]: () =>
      seCayo() ? error(503) : exito({ empresa, desde, traslados: [...traslados] }),
    [PASAR]: (cuerpo) => {
      const { trasladoId: id, saldoVisto: monto } = cuerpo as Record<string, string>;
      if (!traslados.some((t) => t.id === id)) traslados.push(traslado({ id, monto }));
      return exito(folio());
    },
    [DESHACER]: (cuerpo, parametros) => {
      const { motivo = '' } = cuerpo as Record<string, string>;
      const anulaId = parametros?.trasladoId ?? '';
      traslados.push(traslado({ monto: '-180000.00', anulacion: { anulaId, motivo } }));
      return exito(folio());
    },
    ...cambio,
  });
  return { ...app, traslados, traslado };
}
