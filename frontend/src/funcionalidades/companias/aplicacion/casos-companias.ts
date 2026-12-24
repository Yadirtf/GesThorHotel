import { exito, fallo, Nit, type Resultado } from '@gesthor/dominio';

import type { Compania, ErrorCompanias } from '../dominio/companias';
import {
  cambiosDe,
  type CompaniaEscrita,
  type DatosEscritos,
  leerCompania,
  leerDatos,
} from '../dominio/validar-compania';
import type { ServicioCompanias } from './puertos/servicio-companias';

export interface CasosCompanias extends Pick<
  ServicioCompanias,
  'buscar' | 'opciones' | 'leer' | 'archivar' | 'reactivar'
> {
  readonly registrar: (
    companiaId: string,
    escrita: CompaniaEscrita,
  ) => Promise<Resultado<Compania, ErrorCompanias>>;
  /** Guarda solo lo que cambió; sin cambios no va a la red. */
  readonly editar: (
    previa: Compania,
    escritos: DatosEscritos,
  ) => Promise<Resultado<Compania, ErrorCompanias>>;
}

export function crearCasosCompanias(servicio: ServicioCompanias): CasosCompanias {
  /** La que ya tiene ese NIT, para poder ir a ella. */
  const laQueYaEsta = async (nit: string, archivada: boolean): Promise<Compania | null> => {
    const leido = Nit.deTexto(nit);
    if (!leido.ok) return null;
    const encontradas = await servicio.buscar({ texto: leido.valor.base, archivadas: archivada });
    if (!encontradas.ok) return null;
    return encontradas.valor.companias.find((c) => c.nit === leido.valor.aTexto()) ?? null;
  };
  return {
    buscar: servicio.buscar,
    opciones: servicio.opciones,
    leer: servicio.leer,
    archivar: servicio.archivar,
    reactivar: servicio.reactivar,
    async registrar(companiaId, escrita) {
      const leida = leerCompania(escrita);
      if (!leida.ok) return fallo({ tipo: 'datos', campos: leida.error });
      const r = await servicio.registrar({ companiaId, ...leida.valor });
      if (r.ok || r.error.tipo !== 'repetida') return r;
      const cual = await laQueYaEsta(leida.valor.nit, r.error.archivada);
      return fallo({ ...r.error, cual });
    },
    async editar(previa, escritos) {
      const leidos = leerDatos(escritos);
      if (!leidos.ok) return fallo({ tipo: 'datos', campos: leidos.error });
      const cambios = cambiosDe(previa, leidos.valor);
      if (Object.keys(cambios).length === 0) return exito(previa);
      return servicio.editar(previa.companiaId, { version: previa.version, ...cambios });
    },
  };
}
