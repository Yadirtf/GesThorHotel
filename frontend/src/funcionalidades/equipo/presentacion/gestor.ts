import type { AccesoListo } from '@/funcionalidades/acceso';

import type { Gestor } from '../dominio/alcance';

/** Quién gestiona, a partir de su acceso: sus sedes como administrador y si es dueño. */
export function gestorDe({ acceso }: AccesoListo): Gestor {
  return {
    miembroId: acceso.miembroId,
    esDueno: acceso.esDueno,
    sedesQueAdministra: acceso.sedes.filter((s) => s.rol === 'administrador').map((s) => s.sedeId),
  };
}

/** Las sedes que quien gestiona puede asignar: todas si es dueño; si no, las que administra. */
export function sedesGestionables({ acceso }: AccesoListo) {
  return acceso.esDueno ? acceso.sedes : acceso.sedes.filter((s) => s.rol === 'administrador');
}

export function nombresDeSedes({ acceso }: AccesoListo): ReadonlyMap<string, string> {
  return new Map(acceso.sedes.map((s) => [s.sedeId, s.nombre]));
}
