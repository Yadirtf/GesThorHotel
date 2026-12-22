import { exito, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import {
  type ErrorPoliticas,
  type PoliticaSede,
  type PoliticaVigente,
  siguientePolitica,
} from '../dominio/politica-sede';
import type { RepositorioPoliticas } from './puertos/politicas';

/** Las políticas de la sede activa (#70). Cambiarlas crea una versión: las reservas hechas conservan la suya. */
export class GestionarPoliticas {
  constructor(
    private readonly politicas: RepositorioPoliticas,
    private readonly reloj: Reloj,
  ) {}

  vigente(solicitante: Solicitante): Promise<PoliticaVigente> {
    return this.politicas.leer(contextoDe(solicitante));
  }

  definir(
    solicitante: Solicitante,
    vista: number,
    pedida: PoliticaSede,
  ): Promise<Resultado<PoliticaVigente, ErrorPoliticas>> {
    return this.politicas.cambiar(contextoDe(solicitante), async (cambios, anterior) => {
      const siguiente = siguientePolitica(anterior, vista, pedida);
      if (!siguiente.ok || siguiente.valor === anterior) return siguiente;
      const nueva = siguiente.valor;
      await cambios.guardar(nueva);
      await cambios.registrar({
        tipo: 'reservas.politicas-definidas',
        ocurridoEn: this.reloj.ahora(),
        carga: { anterior, nueva },
      });
      return exito(nueva);
    });
  }
}
