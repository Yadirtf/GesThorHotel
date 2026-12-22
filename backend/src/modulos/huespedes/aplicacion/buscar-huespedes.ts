import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import { documentosPosibles } from '../dominio/documento';
import { errorHuespedes, type ErrorHuespedes } from '../dominio/errores-huespedes';
import { leerTelefono } from '../dominio/telefono';
import type { RepositorioHuespedes } from './puertos/huespedes';
import type { ProtectorDocumentos } from './puertos/protector-documentos';
import { aVista, type VistaHuesped } from './vista-huesped';

const MAXIMO = 10;

/** Encuentra por documento o celular exactos. No hay lista ni búsqueda parcial: por nombre es #84. */
export class BuscarHuespedes {
  constructor(
    private readonly huespedes: RepositorioHuespedes,
    private readonly protector: ProtectorDocumentos | null,
  ) {}

  /** No se pregunta el tipo: se prueba con cada uno en el que ese número cabe, y como celular. */
  async ejecutar(
    solicitante: Solicitante,
    texto: string,
  ): Promise<Resultado<{ huespedes: readonly VistaHuesped[]; hayMas: boolean }, ErrorHuespedes>> {
    const documentos = documentosPosibles(texto);
    const telefono = leerTelefono(texto);
    if (documentos.length === 0 && !telefono) {
      return fallo(errorHuespedes('huesped.busqueda_invalida'));
    }
    const { protector } = this;
    // Sin llave, «no está registrado» sería mentira y se crearía dos veces.
    if (!protector && documentos.length > 0) {
      return fallo(errorHuespedes('huesped.cifrado_no_disponible'));
    }
    const { empresaId } = solicitante;
    const indices = documentos.flatMap((d) => protector?.indices(d, empresaId) ?? []);
    const encontrados = await this.huespedes.buscar(
      contextoDe(solicitante),
      { indices, telefono },
      MAXIMO + 1,
    );
    return exito({
      huespedes: encontrados.slice(0, MAXIMO).map((h) => aVista(h, empresaId, protector)),
      hayMas: encontrados.length > MAXIMO,
    });
  }

  async consultar(
    solicitante: Solicitante,
    huespedId: string,
  ): Promise<Resultado<VistaHuesped, ErrorHuespedes>> {
    const huesped = await this.huespedes.leer(contextoDe(solicitante), huespedId);
    return huesped
      ? exito(aVista(huesped, solicitante.empresaId, this.protector))
      : fallo(errorHuespedes('huesped.no_encontrado'));
  }
}
