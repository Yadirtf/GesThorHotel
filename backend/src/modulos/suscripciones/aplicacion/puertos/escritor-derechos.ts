import type { Catalogo } from '@gesthor/catalogo';
import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorDerecho } from '../../dominio/errores-derecho';
import type { MovimientoNuevo, Situacion } from '../../dominio/movimiento';

/** La sede activa con sus derechos bloqueados: dos cambios de la misma sede nunca corren a la vez. */
export interface CambiosDerechos extends Situacion {
  agregar(movimientos: readonly MovimientoNuevo[]): Promise<void>;
  registrar(eventos: readonly EventoDominio[]): Promise<void>;
}

/**
 * Escribe la bitácora sin validar nada: solo lo usa CambiarDerechos. Va aparte del lector para que la regla
 * `derechos-sin-otros-caminos` impida que una ruta lo inyecte (ADR-0011).
 */
export interface EscritorDerechos {
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosDerechos) => Promise<Resultado<T, ErrorDerecho>>,
  ): Promise<Resultado<T, ErrorDerecho>>;
}

export const ESCRITOR_DERECHOS = Symbol('EscritorDerechos');

/** El catálogo publicado, como lo expone @gesthor/catalogo. */
export interface FuenteCatalogo {
  /** Versión que rige en una fecha `AAAA-MM-DD`, o undefined. */
  vigenteEn(fecha: string): Catalogo | undefined;
  readonly versiones: readonly Catalogo[];
}
