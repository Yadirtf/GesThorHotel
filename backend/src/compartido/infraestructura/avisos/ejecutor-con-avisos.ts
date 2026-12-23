import type { CanalAvisos } from '../../aplicacion/puertos/avisos';
import type { EjecutorEmpresa } from '../base-datos/ejecutor-empresa';
import type { Transaccion } from '../base-datos/transaccion';
import { temasAnotados } from './temas-anotados';

/**
 * Avisa solo cuando la transacción ya quedó guardada: si se devuelve, `ejecutar` lanza y no se avisa nada. Avisar
 * antes haría que las pantallas releyeran lo viejo (ADR-0023).
 */
export function conAvisos(ejecutor: EjecutorEmpresa, canal: CanalAvisos): EjecutorEmpresa {
  return {
    async ejecutar(contexto, trabajo) {
      let abierta: Transaccion | undefined;
      const resultado = await ejecutor.ejecutar(contexto, (tx) => {
        abierta = tx;
        return trabajo(tx);
      });
      const temas = abierta ? temasAnotados(abierta) : [];
      if (temas.length > 0) {
        canal.publicar({ empresaId: contexto.empresaId, sedeId: contexto.sedeActivaId, temas });
      }
      return resultado;
    },
  };
}
