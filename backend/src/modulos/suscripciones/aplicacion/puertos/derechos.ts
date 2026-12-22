import type { Catalogo, CodigoModulo } from '@gesthor/catalogo';
import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { Situacion } from '../../dominio/encender';
import type { ErrorDerecho } from '../../dominio/errores-derecho';
import type { Movimiento, MovimientoNuevo } from '../../dominio/movimiento';

export interface MovimientoDeSede extends Movimiento {
  readonly sedeId: string;
}

/** La sede activa con sus derechos bloqueados: dos cambios de la misma sede nunca corren a la vez. */
export interface CambiosDerechos extends Situacion {
  agregar(movimientos: readonly MovimientoNuevo[]): Promise<void>;
  registrar(eventos: readonly EventoDominio[]): Promise<void>;
}

export interface RepositorioDerechos {
  /** Movimientos de esos módulos en las sedes del contexto, en orden de registro. Nunca escribe. */
  leer(
    contexto: ContextoEmpresa,
    modulos: readonly CodigoModulo[],
  ): Promise<readonly MovimientoDeSede[]>;
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosDerechos) => Promise<Resultado<T, ErrorDerecho>>,
  ): Promise<Resultado<T, ErrorDerecho>>;
}

export const REPOSITORIO_DERECHOS = Symbol('RepositorioDerechos');

/** El catálogo publicado, como lo expone @gesthor/catalogo. */
export interface FuenteCatalogo {
  /** Versión que rige en una fecha `AAAA-MM-DD`, o undefined. */
  vigenteEn(fecha: string): Catalogo | undefined;
  readonly versiones: readonly Catalogo[];
}
