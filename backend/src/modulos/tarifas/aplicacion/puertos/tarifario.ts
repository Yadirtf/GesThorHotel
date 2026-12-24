import type { Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ErrorTarifas } from '../../dominio/errores-tarifas';
import type {
  CambioPrecio,
  Plan,
  Tarifario,
  TarifarioPara,
  Temporada,
} from '../../dominio/tarifario';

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
  /** También se lo quita a las empresas que lo tenían. */
  /** Lo quita de las empresas que lo tenían, y dice cuáles eran. */
  archivarPlan(planId: string): Promise<readonly string[]>;
  /** Si fue un plan de la sede y ya no se ofrece. */
  estaArchivado(planId: string): Promise<boolean>;
  /** El plan que esa empresa tiene en la sede. */
  convenioDe(companiaId: string): Promise<string | null>;
  /** null: vuelve a las tarifas de todos. */
  cambiarConvenio(companiaId: string, planId: string | null): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioTarifas {
  /** Solo la sede activa, aunque la persona entre a varias; con `companiaId`, también qué convenio tiene. */
  leer(contexto: ContextoEmpresa, companiaId?: string | null): Promise<TarifarioPara>;
  /** Los cambios de una sede van de uno en uno; si `trabajo` falla, no queda nada escrito. */
  cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosTarifas, actual: Tarifario) => Promise<Resultado<T, ErrorTarifas>>,
  ): Promise<Resultado<T, ErrorTarifas>>;
}

export const REPOSITORIO_TARIFAS = Symbol('RepositorioTarifas');
