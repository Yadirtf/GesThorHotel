import { z } from 'zod';

import { MEDIOS } from '@/compartido/dominio/medios-pago';
import { RETENCIONES } from '@/compartido/dominio/retenciones';

import { estaCerrada, type TurnoCerrado } from '../dominio/caja';
import {
  type DetalleDeCaja,
  type InformeCaja,
  MOTIVOS_ANULACION,
  type PaginaCajas,
  type Recaudo,
} from '../dominio/informe';
import { aTurno, DatoIlegible, dinero, esquemaTurno, instante } from './leer-caja';

const medio = z.enum(MEDIOS);
const persona = z.object({ miembroId: z.string(), nombre: z.string() }).nullable();
const cuantas = z.int().min(0);
const medios = z.array(
  z.object({
    medio,
    cobradoHuespedes: z.string(),
    cobradoEmpresas: z.string(),
    devuelto: z.string(),
    anulado: z.string(),
    neto: z.string(),
    faltante: z.string(),
    sobrante: z.string(),
  }),
);

export const esquemaInformeCaja = z.object({
  abiertas: z.object({ cuantas, desde: z.string().nullable() }),
  medios,
  personas: z.array(z.object({ persona, turnos: cuantas, medios })),
  retenciones: z.array(
    z.object({
      empresa: z.object({
        companiaId: z.string(),
        nit: z.string().nullable(),
        razonSocial: z.string(),
      }),
      retencion: z.enum(RETENCIONES),
      persona,
      cuantas,
      vigente: z.string(),
      anulado: z.string(),
    }),
  ),
  hayMasRetenciones: z.boolean(),
  anuladoDeAntes: z.array(z.object({ persona, cuantas })),
});
export const esquemaCajas = z.object({
  turnos: z.array(
    z.object({ turno: esquemaTurno, devolucionesDeQuienCobro: cuantas, anulaciones: cuantas }),
  ),
  siguiente: z.string().nullable(),
});
const suceso = { id: z.string(), medio, monto: z.string(), registradaEn: z.string() };
export const esquemaDetalle = z.object({
  turno: esquemaTurno,
  medios,
  devoluciones: z.array(
    z.object({ ...suceso, reserva: z.int(), deQuienCobro: z.boolean(), anulada: z.boolean() }),
  ),
  anulaciones: z.array(
    z.object({
      ...suceso,
      clase: z.enum(['pago', 'devolucion', 'pago-empresa']),
      reserva: z.int().nullable(),
      empresa: z.string().nullable(),
      motivo: z.enum(MOTIVOS_ANULACION),
      persona,
    }),
  ),
  hayMasDevoluciones: z.boolean(),
  hayMasAnulaciones: z.boolean(),
});

const aRecaudo = (crudo: z.infer<typeof medios>[number]): Recaudo => ({
  medio: crudo.medio,
  cobradoHuespedes: dinero(crudo.cobradoHuespedes),
  cobradoEmpresas: dinero(crudo.cobradoEmpresas),
  devuelto: dinero(crudo.devuelto),
  anulado: dinero(crudo.anulado),
  neto: dinero(crudo.neto),
  faltante: dinero(crudo.faltante),
  sobrante: dinero(crudo.sobrante),
});
/** El informe solo trae cerradas; una abierta diría cuánto tiene antes de contarla. */
function aCerrada(crudo: z.infer<typeof esquemaTurno>): TurnoCerrado {
  const turno = aTurno(crudo);
  if (!estaCerrada(turno)) throw new DatoIlegible();
  return turno;
}

export const aInformeCaja = (crudo: z.infer<typeof esquemaInformeCaja>): InformeCaja => ({
  ...crudo,
  abiertas: {
    cuantas: crudo.abiertas.cuantas,
    desde: crudo.abiertas.desde === null ? null : instante(crudo.abiertas.desde),
  },
  medios: crudo.medios.map(aRecaudo),
  personas: crudo.personas.map((p) => ({ ...p, medios: p.medios.map(aRecaudo) })),
  retenciones: crudo.retenciones.map((r) => ({
    ...r,
    vigente: dinero(r.vigente),
    anulado: dinero(r.anulado),
  })),
});

export const aCajas = ({ turnos, siguiente }: z.infer<typeof esquemaCajas>): PaginaCajas => ({
  cajas: turnos.map((c) => ({ ...c, turno: aCerrada(c.turno) })),
  siguiente,
});

const aSuceso = <T extends { monto: string; registradaEn: string }>(crudo: T) => ({
  ...crudo,
  monto: dinero(crudo.monto),
  registradaEn: instante(crudo.registradaEn),
});
export const aDetalle = (crudo: z.infer<typeof esquemaDetalle>): DetalleDeCaja => ({
  ...crudo,
  turno: aCerrada(crudo.turno),
  medios: crudo.medios.map(aRecaudo),
  devoluciones: crudo.devoluciones.map(aSuceso),
  anulaciones: crudo.anulaciones.map(aSuceso),
});
