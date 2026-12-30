import { Dinero, leerFecha } from '@gesthor/dominio';
import { z } from 'zod';

import { MEDIOS } from '@/compartido/dominio/medios-pago';
import { RETENCIONES } from '@/compartido/dominio/retenciones';

import {
  type EstadoDeCuenta,
  type LoQueDeben,
  MOTIVOS,
  MOTIVOS_DE_CUENTA,
  type Renglon,
} from '../dominio/estado-de-cuenta';

const anotado = <M extends string>(motivos: readonly [M, ...M[]]) => ({
  ...{ id: z.string(), sedeId: z.string(), monto: z.string(), registradoEn: z.string() },
  porQuien: z.string().nullable(),
  deshecho: z
    .object({ en: z.string(), porQuien: z.string().nullable(), motivo: z.enum(motivos) })
    .nullable(),
});
export const esquemaEstado = z.object({
  ...{ companiaId: z.string(), razonSocial: z.string(), nit: z.string(), archivada: z.boolean() },
  credito: z.object({ plazoDias: z.number(), cupo: z.string().nullable() }).nullable(),
  ...{ saldo: z.string(), saldoEnSede: z.string(), enOtrasSedes: z.string() },
  renglones: z.array(
    z.discriminatedUnion('clase', [
      z.object({
        clase: z.literal('cuenta'),
        ...anotado(MOTIVOS_DE_CUENTA),
        ...{ reservaId: z.string(), numero: z.number(), cuenta: z.number() },
        ...{ entrada: z.string(), salida: z.string() },
      }),
      z.object({
        clase: z.literal('pago'),
        ...anotado(MOTIVOS.pago),
        ...{ medio: z.enum(MEDIOS), enTuCaja: z.boolean() },
      }),
      z.object({
        clase: z.literal('retencion'),
        ...anotado(MOTIVOS.retencion),
        retencion: z.enum(RETENCIONES),
      }),
    ]),
  ),
  siguiente: z.string().nullable(),
});
export const esquemaEmpresas = z.object({
  empresas: z.array(
    z.object({ companiaId: z.string(), razonSocial: z.string(), saldo: z.string() }),
  ),
  hayMas: z.boolean(),
});
export const esquemaSaldo = z.object({ saldoEnSede: z.string() });

/** Un dato que no cumple el contrato: mejor decir que falló que mostrar otra deuda. */
export class DatoIlegible extends Error {}
export function dinero(texto: string): Dinero {
  const leido = Dinero.deTexto(texto);
  if (!leido.ok) throw new DatoIlegible();
  return leido.valor;
}
function fecha(texto: string) {
  const leida = leerFecha(texto);
  if (!leida) throw new DatoIlegible();
  return leida;
}
function instante(texto: string): Date {
  const leido = new Date(texto);
  if (Number.isNaN(leido.getTime())) throw new DatoIlegible();
  return leido;
}

function aRenglon(r: z.infer<typeof esquemaEstado>['renglones'][number]): Renglon {
  const comun = { monto: dinero(r.monto), registradoEn: instante(r.registradoEn) };
  if (r.clase === 'cuenta') {
    return {
      ...{ ...r, ...comun, entrada: fecha(r.entrada), salida: fecha(r.salida) },
      deshecho: r.deshecho && { ...r.deshecho, en: instante(r.deshecho.en) },
    };
  }
  return {
    ...{ ...r, ...comun },
    deshecho: r.deshecho && { ...r.deshecho, en: instante(r.deshecho.en) },
  };
}

export const aEstado = (e: z.infer<typeof esquemaEstado>): EstadoDeCuenta => ({
  ...e,
  credito: e.credito && {
    plazoDias: e.credito.plazoDias,
    cupo: e.credito.cupo === null ? null : dinero(e.credito.cupo),
  },
  ...{ saldo: dinero(e.saldo), saldoEnSede: dinero(e.saldoEnSede) },
  enOtrasSedes: dinero(e.enOtrasSedes),
  renglones: e.renglones.map(aRenglon),
});

export const aEmpresas = ({ empresas, hayMas }: z.infer<typeof esquemaEmpresas>): LoQueDeben => ({
  empresas: empresas.map((e) => ({ ...e, saldo: dinero(e.saldo) })),
  hayMas,
});
