import type { Dinero } from '@gesthor/dominio';

import type {
  AnulacionDeCaja,
  CajaDelInforme,
  InformeCaja,
  Persona,
  Recaudo,
  RetencionDeEmpresa,
} from '../../dominio/informe';
import { textoCuando } from '../textos-caja';

/** Los renglones que explican lo que quedó. Los que están en cero no dicen nada. */
export const renglonesDe = (r: Recaudo): readonly (readonly [string, Dinero])[] =>
  (
    [
      ['De huéspedes', r.cobradoHuespedes],
      ['De empresas', r.cobradoEmpresas],
      ['Devuelto', r.devuelto.negar()],
      [r.anulado.esNegativo() ? 'Pagos anulados' : 'Devoluciones anuladas', r.anulado],
    ] as const
  ).filter(([, valor]) => !valor.esCero());

export const textoCajas = (n: number): string => (n === 1 ? '1 caja' : `${n} cajas`);

export function textoAbiertas({ cuantas, desde }: InformeCaja['abiertas'], ahora: number) {
  const cuando = desde ? ` ${textoCuando(desde, ahora)}` : '';
  return cuantas === 1
    ? {
        titulo: 'Hay 1 caja abierta',
        desde: `Se abrió${cuando}`,
        detalle: 'Lo que tiene no se muestra hasta que se cierre.',
      }
    : {
        titulo: `Hay ${cuantas} cajas abiertas`,
        desde: `La primera se abrió${cuando}`,
        detalle: 'Lo que tienen no se muestra hasta que se cierren.',
      };
}

/** Lo que conviene mirar de una caja, sin acusar: devolver lo que uno mismo cobró es normal. */
export function senalesDe({
  devolucionesDeQuienCobro: devoluciones,
  anulaciones,
}: CajaDelInforme): readonly string[] {
  return [
    ...(devoluciones === 0
      ? []
      : [
          devoluciones === 1
            ? '1 devolución de una reserva en la que también cobró'
            : `${devoluciones} devoluciones de reservas en las que también cobró`,
        ]),
    ...(anulaciones === 0
      ? []
      : [anulaciones === 1 ? '1 anulación' : `${anulaciones} anulaciones`]),
  ];
}

const quien = (persona: Persona) => persona?.nombre ?? 'alguien que no sabemos';
const LISTA = new Intl.ListFormat('es', { type: 'conjunction' });
export function textoAnuladoDeAntes(anulado: InformeCaja['anuladoDeAntes']): string {
  const total = anulado.reduce((n, a) => n + a.cuantas, 0);
  if (total === 1) {
    return `En estas fechas se anuló 1 pago o devolución de una caja anterior. Lo hizo ${quien(anulado[0]?.persona ?? null)}. Cambia el informe de aquel día, no este.`;
  }
  const porPersona = LISTA.format(anulado.map((a) => `${quien(a.persona)} (${a.cuantas})`));
  return `En estas fechas se anularon ${total} pagos o devoluciones de cajas anteriores. Lo hicieron ${porPersona}. Cambian el informe de aquellos días, no este.`;
}

export const textoAnotadas = ({ cuantas, persona }: RetencionDeEmpresa): string => {
  const veces = cuantas === 1 ? 'Anotada una vez' : `Anotada ${cuantas} veces`;
  return persona ? `${veces} por ${persona.nombre}` : `${veces}. No sabemos por quién`;
};

export const TEXTO_CLASE: Readonly<Record<AnulacionDeCaja['clase'], string>> = {
  pago: 'Pago',
  devolucion: 'Devolución',
  'pago-empresa': 'Pago de una empresa',
};
const MOTIVO: Readonly<Record<AnulacionDeCaja['motivo'], string>> = {
  'valor-equivocado': 'El valor estaba mal',
  repetido: 'Estaba repetido',
  'otra-cuenta': 'Era de otra reserva',
  'empresa-equivocada': 'Era de otra empresa',
  'no-recibido': 'No se recibió',
  'medio-equivocado': 'La forma de pago estaba mal',
};
export const textoMotivo = ({ clase, motivo }: AnulacionDeCaja): string =>
  clase === 'devolucion' && motivo === 'no-recibido' ? 'No se entregó' : MOTIVO[motivo];

export const textoQuienAnulo = ({ clase, persona }: AnulacionDeCaja): string => {
  const lo = clase === 'devolucion' ? 'la' : 'lo';
  return persona
    ? `${lo === 'la' ? 'La' : 'Lo'} anuló ${persona.nombre}`
    : `No sabemos quién ${lo} anuló`;
};
