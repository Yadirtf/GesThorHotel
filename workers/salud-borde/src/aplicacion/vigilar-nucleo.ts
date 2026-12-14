import { clasificarRespuesta, type ComprobacionConexion } from '../dominio/conexion-nucleo.js';
import { type AvisosConexion } from './puertos/avisos-conexion.js';
import { type Reloj } from './puertos/reloj.js';
import { type SondaNucleo } from './puertos/sonda-nucleo.js';

/** Caso de uso: comprobar que el núcleo acepta peticiones firmadas del borde y avisar el resultado. */
export class VigilarNucleo {
  constructor(
    private readonly sonda: SondaNucleo,
    private readonly avisos: AvisosConexion,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(): Promise<ComprobacionConexion> {
    const inicio = this.reloj.ahoraMs();
    const respuesta = await this.sonda.comprobar();
    const comprobacion: ComprobacionConexion = {
      estado:
        respuesta.tipo === 'sin-respuesta'
          ? 'sin-respuesta'
          : clasificarRespuesta(respuesta.estadoHttp, respuesta.cuerpo),
      duracionMs: Math.max(0, this.reloj.ahoraMs() - inicio),
    };
    this.avisos.informar(comprobacion);
    return comprobacion;
  }
}
