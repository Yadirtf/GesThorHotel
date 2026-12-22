import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  type AutorizacionPedida,
  type Canal,
  esLaMisma,
  otorgar,
  revocar,
} from '../dominio/autorizacion';
import { errorHuespedes, type ErrorHuespedes } from '../dominio/errores-huespedes';
import type { Huesped } from '../dominio/huesped';
import type { RepositorioHuespedes } from './puertos/huespedes';
import type { ProtectorDocumentos } from './puertos/protector-documentos';
import { aVista, type VistaHuesped } from './vista-huesped';

export type DecisionPedida =
  | ({
      readonly decision: 'otorgada';
      /** El número de la decisión que se veía al preguntarle: un sí de antes de retirarse no vale. */
      readonly previa: number;
    } & AutorizacionPedida)
  | { readonly decision: 'revocada'; readonly canal: Canal };

/** El huésped autoriza de nuevo o retira su permiso. Cada decisión queda como constancia. */
export class CambiarAutorizacion {
  constructor(
    private readonly huespedes: RepositorioHuespedes,
    private readonly protector: ProtectorDocumentos | null,
    private readonly reloj: Reloj,
    private readonly abierto: boolean,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    huespedId: string,
    pedida: DecisionPedida,
  ): Promise<Resultado<VistaHuesped, ErrorHuespedes>> {
    // Retirarla siempre se puede.
    if (pedida.decision === 'otorgada' && !this.abierto) {
      return fallo(errorHuespedes('huesped.registro_cerrado'));
    }
    const cambiado = await this.huespedes.cambiar<Huesped>(contextoDe(solicitante), async (c) => {
      const huesped = await c.leer(huespedId);
      if (!huesped) return fallo(errorHuespedes('huesped.no_encontrado'));
      const previa = huesped.autorizacion;
      const nueva =
        pedida.decision === 'revocada'
          ? exito(revocar(previa, pedida.canal))
          : otorgar(pedida, await c.responsable(), {
              telefono: huesped.telefono,
              numero: previa.numero + 1,
            });
      if (!nueva.ok) return nueva;
      if (esLaMisma(previa, nueva.valor)) return exito(huesped);
      if (pedida.decision === 'otorgada' && pedida.previa !== previa.numero) {
        return fallo(errorHuespedes('autorizacion.cambio_reciente'));
      }
      await c.autorizar(huespedId, nueva.valor);
      const { numero, decision, versionTexto, canal } = nueva.valor;
      await c.registrar({
        tipo: `huespedes.autorizacion-${decision}`,
        ocurridoEn: this.reloj.ahora(),
        carga: { huespedId, numero, versionTexto, canal },
      });
      const despues = await c.leer(huespedId);
      return despues ? exito(despues) : fallo(errorHuespedes('huesped.no_encontrado'));
    });
    if (!cambiado.ok) return cambiado;
    return exito(aVista(cambiado.valor, solicitante.empresaId, this.protector));
  }
}
