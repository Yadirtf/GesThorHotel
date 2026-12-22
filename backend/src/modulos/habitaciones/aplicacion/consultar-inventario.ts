import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Inventario } from '../dominio/inventario';
import { ordenNatural } from '../dominio/numero-habitacion';
import type { RepositorioInventario } from './puertos/inventario';

/** Pisos, tipos y habitaciones de la sede activa, en el orden en que los leería una persona. */
export class ConsultarInventario {
  constructor(private readonly inventario: RepositorioInventario) {}

  async ejecutar(solicitante: Solicitante): Promise<Inventario> {
    const { pisos, tipos, habitaciones } = await this.inventario.leer(contextoDe(solicitante));
    return {
      pisos: [...pisos].sort((a, b) => ordenNatural(a.nombre, b.nombre)),
      tipos: [...tipos].sort((a, b) => ordenNatural(a.nombre, b.nombre)),
      habitaciones: [...habitaciones].sort((a, b) => ordenNatural(a.numero, b.numero)),
    };
  }
}
