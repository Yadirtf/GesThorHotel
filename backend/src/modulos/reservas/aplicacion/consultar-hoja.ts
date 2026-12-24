import { exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type CodigoPropio, type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { armarHoja, type HojaDeLlegada } from '../dominio/hoja-de-llegada';
import type { Llegada } from '../dominio/llegada';
import { momento } from './momento';
import type {
  LecturaDeFirma,
  ProtectorFirmas,
  QuienFirma,
  RepositorioFirmas,
} from './puertos/firmas';
import type { ReservaQueLlega } from './puertos/llegadas';

/** Por qué hoy no se firma en pantalla. Nunca impide alojarse. */
export type ImpideFirmar = Extract<
  CodigoPropio,
  | 'firma.falta_huesped'
  | 'firma.sin_autorizacion'
  | 'firma.texto_no_la_cubre'
  | 'reserva.ya_termino'
  | 'firma.no_disponible'
>;
export interface HojaPorFirmar {
  readonly hoja: HojaDeLlegada;
  readonly huespedId: string;
  readonly quien: QuienFirma;
}

/** La hoja de quien se aloja, o por qué no se puede firmar. */
export async function hojaPorFirmar(
  lectura: LecturaDeFirma,
  { reserva, habitacionId }: ReservaQueLlega,
  { huespedId, primeraNoche }: Llegada,
  hoy: Fecha,
): Promise<HojaPorFirmar | ImpideFirmar> {
  if (reserva.salida < hoy) return 'reserva.ya_termino';
  if (huespedId === null) return 'firma.falta_huesped';
  const quien = await lectura.quien(huespedId);
  if (!quien?.autoriza) return 'firma.sin_autorizacion';
  if (!quien.cubreFirma) return 'firma.texto_no_la_cubre';
  const lugar = await lectura.lugar(habitacionId);
  const { salida } = reserva;
  const hoja = armarHoja({ ...lugar, huesped: quien.nombre, llegada: primeraNoche, salida });
  return { hoja, huespedId, quien };
}

export interface EstadoDeHoja {
  readonly llegadaId: string;
  /** null: ya se firmó o algo lo impide. */
  readonly porFirmar: { readonly hoja: HojaDeLlegada; readonly huella: string } | null;
  readonly impide: ImpideFirmar | null;
  /** `seVe`: false si retiró su autorización o la que dio después no la nombra. */
  readonly firmada: { readonly en: Date; readonly seVe: boolean } | null;
}

/** La hoja de llegada de quien ya se registró (#98). No guarda nada. */
export class ConsultarHoja {
  constructor(
    private readonly firmas: RepositorioFirmas,
    private readonly protector: ProtectorFirmas | null,
    private readonly reloj: Reloj,
  ) {}

  /** `soloVigentes`: una cancelada o que ya terminó responde igual que si no existiera. */
  ejecutar(
    solicitante: Solicitante,
    reservaId: string,
    soloVigentes: boolean,
  ): Promise<Resultado<EstadoDeHoja, ErrorReserva>> {
    const hoy = momento(this.reloj.ahora()).fecha;
    return this.firmas.leer(contextoDe(solicitante), async (l) => {
      const que = await l.deReserva(reservaId);
      if (!que || (soloVigentes && (que.reserva.salida < hoy || que.reserva.cancelacion))) {
        return fallo(errorReserva('reserva.no_encontrada'));
      }
      const { llegada } = que.reserva;
      if (!llegada) return fallo(errorReserva('llegada.no_registrada'));
      const { llegadaId } = llegada;
      const guardada = await l.firmada(llegadaId);
      if (guardada) {
        const seVe = (await l.quien(guardada.huespedId))?.cubreFirma === true;
        const firmada = { en: guardada.registradaEn, seVe };
        return exito({ llegadaId, porFirmar: null, impide: null, firmada });
      }
      const lista = await hojaPorFirmar(l, que, llegada, hoy);
      const impide = typeof lista === 'string' ? lista : this.protector ? null : SIN_LLAVE;
      const porFirmar =
        typeof lista === 'string' || !this.protector
          ? null
          : { hoja: lista.hoja, huella: this.protector.huella(lista.hoja) };
      return exito({ llegadaId, porFirmar, impide, firmada: null });
    });
  }
}
const SIN_LLAVE = 'firma.no_disponible';
