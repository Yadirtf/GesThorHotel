import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type { RepositorioPoliticas } from '../../../src/modulos/reservas/aplicacion/puertos/politicas';
import {
  POLITICA_POR_DEFECTO,
  type PoliticaVigente,
} from '../../../src/modulos/reservas/dominio/politica-sede';

/** Las versiones de las políticas de una sede en memoria. */
export function politicasEnMemoria() {
  const versiones: PoliticaVigente[] = [];
  const eventos: EventoDominio[] = [];
  const vigente = () => versiones.at(-1) ?? { ...POLITICA_POR_DEFECTO, numero: 0 };
  const repositorio: RepositorioPoliticas = {
    leer: () => Promise.resolve(vigente()),
    cambiar: (_, trabajo) =>
      trabajo(
        {
          guardar: (politica) => Promise.resolve(void versiones.push(politica)),
          registrar: (evento) => Promise.resolve(void eventos.push(evento)),
        },
        vigente(),
      ),
  };
  return { repositorio, versiones, eventos };
}
