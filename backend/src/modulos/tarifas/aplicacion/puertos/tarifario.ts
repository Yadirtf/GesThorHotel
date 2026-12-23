import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorTarifas } from '../../dominio/errores-tarifas';
import type { CambioPrecio, Plan, Tarifario, Temporada } from '../../dominio/tarifario';

/**
 * Escrituras dentro de la transacción que tiene bloqueadas las tarifas de la sede. Una transacción toca los precios
 * base o los de una sola temporada, nunca ambos: así no se interbloquea con quien elimina un tipo de habitación.
 */
export interface CambiosTarifas {
  cambiarBase(cambios: readonly CambioPrecio[]): Promise<void>;
  crearTemporada(temporada: Temporada): Promise<void>;
  /** Nombre y fechas; los precios van aparte. */
  actualizarTemporada(temporada: Temporada): Promise<void>;
  cambiarPrecios(temporadaId: string, cambios: readonly CambioPrecio[]): Promise<void>;
  eliminarTemporada(temporadaId: string): Promise<void>;
  crearPlan(plan: Plan): Promise<void>;
  /** Solo suplemento y descuento: lo demás es lo que se le prometió a quien ya reservó. */
  ajustarPlan(plan: Plan): Promise<void>;
  archivarPlan(planId: string): Promise<void>;
  /** Si fue un plan de la sede y ya no se ofrece. */
  estaArchivado(planId: string): Promise<boolean>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioTarifas {
  /** Solo la sede activa, aunque la persona entre a varias. */
  leer(contexto: ContextoEmpresa): Promise<Tarifario>;
  /** Los cambios de una sede van de uno en uno; si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosTarifas, actual: Tarifario) => Promise<Resultado<T, ErrorTarifas>>,
  ): Promise<Resultado<T, ErrorTarifas>>;
}

export const REPOSITORIO_TARIFAS = Symbol('RepositorioTarifas');
