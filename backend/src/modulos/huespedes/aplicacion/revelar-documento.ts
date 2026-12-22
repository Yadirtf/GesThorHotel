import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { Documento } from '../dominio/documento';
import { errorHuespedes, type ErrorHuespedes } from '../dominio/errores-huespedes';
import { estaBloqueado } from '../dominio/huesped';
import type { RepositorioHuespedes } from './puertos/huespedes';
import type { ProtectorDocumentos } from './puertos/protector-documentos';

/** Muestra el número completo. Queda registrado quién lo vio antes de responder: si no se puede, no se muestra. */
export class RevelarDocumento {
  constructor(
    private readonly huespedes: RepositorioHuespedes,
    private readonly protector: ProtectorDocumentos | null,
    private readonly reloj: Reloj,
  ) {}

  ejecutar(
    solicitante: Solicitante,
    huespedId: string,
  ): Promise<Resultado<Documento, ErrorHuespedes>> {
    const { empresaId } = solicitante;
    return this.huespedes.cambiar(contextoDe(solicitante), async (c) => {
      const huesped = await c.leer(huespedId);
      if (!huesped) return fallo(errorHuespedes('huesped.no_encontrado'));
      if (estaBloqueado(huesped)) return fallo(errorHuespedes('huesped.sin_autorizacion'));
      if (!huesped.documento) return fallo(errorHuespedes('huesped.sin_documento'));
      const claro = this.protector?.descubrir(huesped.documento, { empresaId, huespedId });
      if (!claro) return fallo(errorHuespedes('huesped.cifrado_no_disponible'));
      await c.registrar({
        tipo: 'huespedes.documento-revelado',
        ocurridoEn: this.reloj.ahora(),
        carga: { huespedId },
      });
      return exito(claro);
    });
  }
}
