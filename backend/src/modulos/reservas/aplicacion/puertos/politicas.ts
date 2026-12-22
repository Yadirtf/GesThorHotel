import type { Resultado } from '@gesthor/dominio';
import type { EventoDominio } from '../../../../compartido/dominio/evento-dominio';
import type { ContextoEmpresa } from '../../../../compartido/dominio/contexto-empresa';
import type { ErrorPoliticas, PoliticaVigente } from '../../dominio/politica-sede';

export interface CambiosPoliticas {
  guardar(politica: PoliticaVigente): Promise<void>;
  registrar(evento: EventoDominio): Promise<void>;
}

export interface RepositorioPoliticas {
  /** La vigente en la sede activa; con número 0 si nadie ha guardado ninguna. */
  leer(contexto: ContextoEmpresa): Promise<PoliticaVigente>;
  /** Con el turno de reservas de la sede: mientras cambia, no se crea ninguna reserva. */
  cambiar(
    contexto: ContextoEmpresa,
    trabajo: (
      cambios: CambiosPoliticas,
      vigente: PoliticaVigente,
    ) => Promise<Resultado<PoliticaVigente, ErrorPoliticas>>,
  ): Promise<Resultado<PoliticaVigente, ErrorPoliticas>>;
}

export const REPOSITORIO_POLITICAS = Symbol('RepositorioPoliticas');
