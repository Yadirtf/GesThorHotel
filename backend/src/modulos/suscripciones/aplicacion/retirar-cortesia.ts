import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { ErrorDerecho } from '../dominio/errores-derecho';
import type { MovimientoNuevo } from '../dominio/movimiento';
import type { PeticionRetiro } from '../dominio/retirar-cortesia';
import type { CambiarDerechos } from './cambiar-derechos';

/**
 * Retira pruebas y regalos de la sede activa del contexto (#112). Quien la llama ya comprobó que es un operador, y la
 * base lo vuelve a comprobar. Lo pagado no se apaga por aquí.
 */
export class RetirarCortesia {
  constructor(private readonly derechos: CambiarDerechos) {}

  ejecutar(
    contexto: ContextoEmpresa,
    peticion: PeticionRetiro,
  ): Promise<Resultado<readonly MovimientoNuevo[], ErrorDerecho>> {
    return this.derechos.retirarCortesia(contexto, peticion);
  }
}
