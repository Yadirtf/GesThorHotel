import { Dinero, type Fecha, leerFecha } from '@gesthor/dominio';
import { z } from 'zod';

import type { Indicadores, InformeOcupacion } from '../dominio/ocupacion';

const POR_CIENTO = /^\d{1,3}\.\d$/;
const indicadores = {
  habitaciones: z.int().min(0),
  vendidas: z.int().min(0),
  sinLlegada: z.int().min(0),
  ingreso: z.string(),
  ocupacion: z.string().regex(POR_CIENTO).nullable(),
  adr: z.string().nullable(),
  revpar: z.string().nullable(),
};
export const esquemaOcupacion = z.object({
  desde: z.string(),
  hasta: z.string(),
  primerCierre: z.string().nullable(),
  sinCerrar: z.int().min(0),
  cumplido: z.object(indicadores),
  porVenir: z.object(indicadores),
  cobrosPorCancelar: z.string(),
  dias: z.array(
    z.object({
      fecha: z.string(),
      estado: z.enum(['cerrado', 'sin-cerrar', 'por-venir', 'sin-datos']),
      ...indicadores,
    }),
  ),
});

/** Un dato que no cumple el contrato: mejor decir que falló que mostrar otra cifra. */
export class DatoIlegible extends Error {}
function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new DatoIlegible();
  return leido.valor;
}
function fecha(texto: string): Fecha {
  const leida = leerFecha(texto);
  if (!leida) throw new DatoIlegible();
  return leida;
}

type Crudos = z.infer<typeof esquemaOcupacion>['cumplido'];
const leer = ({
  habitaciones,
  vendidas,
  ingreso,
  ocupacion,
  adr,
  revpar,
}: Crudos): Indicadores => ({
  ...{ habitaciones, vendidas, ocupacion, ingreso: dinero(ingreso) },
  adr: adr === null ? null : dinero(adr),
  revpar: revpar === null ? null : dinero(revpar),
});

export const aOcupacion = (crudo: z.infer<typeof esquemaOcupacion>): InformeOcupacion => ({
  sinCerrar: crudo.sinCerrar,
  cumplido: { ...leer(crudo.cumplido), sinLlegada: crudo.cumplido.sinLlegada },
  porVenir: leer(crudo.porVenir),
  cobrosPorCancelar: dinero(crudo.cobrosPorCancelar),
  dias: crudo.dias.map((d) => ({ fecha: fecha(d.fecha), estado: d.estado, ...leer(d) })),
});
