import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { PeticionCortesia } from '../dominio/cortesia';
import type { ErrorDerecho } from '../dominio/errores-derecho';
import type { MovimientoNuevo } from '../dominio/movimiento';
import type { CambiarDerechos } from './cambiar-derechos';

/**
 * Lo único de CambiarDerechos que sale del módulo: dar pruebas y regalos (#74). Quien la llama ya comprobó que es un
 * operador, y la base lo vuelve a comprobar. Encender por pago y apagar no pasan por aquí.
 */
export class DarCortesia {
  constructor(private readonly derechos: CambiarDerechos) {}

  ejecutar(
    contexto: ContextoEmpresa,
    peticion: PeticionCortesia,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.derechos.encender(contexto, peticion);
  }
}
