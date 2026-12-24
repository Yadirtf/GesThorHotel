import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { type CodigoPropio, type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { ContenidoFirmado, ProtectorFirmas, RepositorioFirmas } from './puertos/firmas';

export interface FirmaVista extends ContenidoFirmado {
  readonly en: Date;
}
const no = (codigo: CodigoPropio) => fallo(errorReserva(codigo));

/** Muestra lo firmado. Queda registrado quién lo vio antes de responder: si no se puede, no se muestra. */
export class VerFirma {
  constructor(
    private readonly firmas: RepositorioFirmas,
    private readonly protector: ProtectorFirmas | null,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    { reservaId, llegadaId }: { readonly reservaId: string; readonly llegadaId: string },
  ): Promise<Resultado<FirmaVista, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const supervisa = solicitante.acceso.permisos.includes('reservas.deshacer_llegada');
    return this.firmas.constatar<FirmaVista>(contexto, async (c) => {
      const [que, guardada] = [await c.deReserva(reservaId), await c.firma(llegadaId)];
      // La de una llegada deshecha es prueba para quien supervisa; para los demás no existe.
      const vigente = que?.reserva.llegada?.llegadaId === llegadaId;
      if (!que || guardada?.reservaId !== reservaId || !(vigente || supervisa)) {
        return no('firma.no_encontrada');
      }
      const { huespedId } = guardada;
      const quien = await c.quien(huespedId);
      if (!quien?.autoriza) return no('firma.sin_autorizacion');
      if (!quien.cubreFirma) return no('firma.texto_no_la_cubre');
      const { empresaId, sedeActivaId: sedeId } = contexto;
      const atadura = { empresaId, sedeId, llegadaId, huespedId };
      const contenido = this.protector?.descubrir(guardada, atadura);
      if (!contenido) return no('firma.no_disponible');
      await c.registrar({
        tipo: 'reservas.firma-vista',
        ocurridoEn: this.reloj.ahora(),
        carga: { reservaId, numero: que.reserva.numero, llegadaId },
      });
      return exito({ ...contenido, en: guardada.registradaEn });
    });
  }
}
