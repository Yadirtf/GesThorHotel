import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { CodigoPropio } from '../dominio/errores-reserva';
import type { Responsable } from '../dominio/grupo';
import type { LeerCompania, NombresDeHuespedes } from './puertos/nombres';

export const NADIE: Responsable = { responsableId: null, companiaId: null };

/** Al que ya respondía no se le puede cambiar: el motivo dice qué hacer con el grupo. */
export const deUnGrupoQueYaExiste = (motivo: CodigoPropio): CodigoPropio =>
  motivo === 'reserva.compania_no_disponible' ? 'grupo.compania_archivada' : motivo;

/** Si se puede hacer algo más a nombre de quien responde por un grupo (#93, #246). */
export class QuienResponde {
  constructor(
    private readonly huespedes: NombresDeHuespedes,
    private readonly leerCompania: LeerCompania,
  ) {}

  /** null: se puede. Lo mismo si es de otro hotel o no existe: la respuesta no dice cuál. */
  async porQueNo(
    contexto: ContextoEmpresa,
    { responsableId, companiaId }: Responsable,
  ): Promise<CodigoPropio | null> {
    if (companiaId !== null) {
      const compania = await this.leerCompania(contexto, companiaId);
      return compania?.archivada === false ? null : 'reserva.compania_no_disponible';
    }
    if (responsableId === null) return null;
    const huesped = (await this.huespedes.leer(contexto, [responsableId])).get(responsableId);
    // Usar sus datos exige que siga autorizando.
    return huesped?.autoriza === true ? null : 'reserva.huesped_no_disponible';
  }
}
