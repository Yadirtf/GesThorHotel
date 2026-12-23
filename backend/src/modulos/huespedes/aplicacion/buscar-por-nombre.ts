import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import { type ErrorHuespedes, errorHuespedes } from '../dominio/errores-huespedes';
import { palabrasDeNombre } from '../dominio/palabras-de-nombre';
import type { RepositorioHuespedes } from './puertos/huespedes';
import type { ProtectorDocumentos } from './puertos/protector-documentos';
import { aVista, type VistaHuesped } from './vista-huesped';

const MAXIMO = 10;

/** Por el comienzo de los nombres o apellidos, en cualquier orden (#84). Quien retiró su autorización no aparece. */
export class BuscarPorNombre {
  constructor(
    private readonly huespedes: RepositorioHuespedes,
    private readonly protector: ProtectorDocumentos | null,
  ) {}

  async ejecutar(
    solicitante: Solicitante,
    nombre: string,
  ): Promise<Resultado<{ huespedes: readonly VistaHuesped[]; hayMas: boolean }, ErrorHuespedes>> {
    const palabras = palabrasDeNombre(nombre);
    if (!palabras) return fallo(errorHuespedes('huesped.nombre_invalido'));
    const encontrados = await this.huespedes.buscarPorNombre(
      contextoDe(solicitante),
      palabras,
      MAXIMO + 1,
    );
    return exito({
      huespedes: encontrados
        .slice(0, MAXIMO)
        .map((h) => aVista(h, solicitante.empresaId, this.protector)),
      hayMas: encontrados.length > MAXIMO,
    });
  }
}
