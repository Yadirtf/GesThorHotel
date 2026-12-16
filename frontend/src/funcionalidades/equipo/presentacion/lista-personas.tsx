import type { ReactNode } from 'react';

import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import { puedeGestionarA, type Gestor } from '../dominio/alcance';
import type { Miembro } from '../dominio/equipo';
import { textoRoles } from './textos-equipo';

export interface PropiedadesListaPersonas {
  readonly miembros: readonly Miembro[];
  readonly gestor: Gestor;
  readonly nombres: ReadonlyMap<string, string>;
  /** Enlace a la ficha de una persona (lo pone la ruta). */
  readonly enlaceMiembro: (miembro: Miembro) => ReactNode;
}

/** Primero quien está activo; dentro, los dueños y luego por nombre. Así lo urgente queda arriba. */
function ordenar(miembros: readonly Miembro[]): readonly Miembro[] {
  return miembros.toSorted(
    (a, b) =>
      Number(a.estado === 'inactivo') - Number(b.estado === 'inactivo') ||
      Number(b.esDueno) - Number(a.esDueno) ||
      a.nombre.localeCompare(b.nombre, 'es'),
  );
}

function rolesDe(miembro: Miembro, nombres: ReadonlyMap<string, string>): string {
  if (miembro.esDueno) return 'Todas las sedes';
  if (miembro.roles.length === 0) return 'Sin sedes asignadas';
  return textoRoles(miembro.roles, nombres).join(', ');
}

export function ListaPersonas({
  miembros,
  gestor,
  nombres,
  enlaceMiembro,
}: PropiedadesListaPersonas) {
  return (
    <section aria-labelledby="titulo-personas" className="space-y-3">
      <h2 id="titulo-personas" className="font-titulo text-subtitulo font-semibold">
        Personas ({miembros.length})
      </h2>
      <ListaFichas etiqueta="Personas del equipo">
        {ordenar(miembros).map((m) => (
          <Ficha
            key={m.miembroId}
            titulo={m.nombre}
            atenuada={m.estado === 'inactivo'}
            insignias={
              <>
                {m.esDueno ? <InsigniaEstado tono="exito">Dueño</InsigniaEstado> : null}
                {m.miembroId === gestor.miembroId ? (
                  <InsigniaEstado tono="neutro" icono="usuario">
                    Tú
                  </InsigniaEstado>
                ) : null}
                {m.estado === 'inactivo' ? (
                  <InsigniaEstado tono="advertencia">Dado de baja</InsigniaEstado>
                ) : null}
              </>
            }
            detalles={[...(m.correo ? [m.correo] : []), rolesDe(m, nombres)]}
            accion={puedeGestionarA(gestor, m) ? enlaceMiembro(m) : null}
          />
        ))}
      </ListaFichas>
    </section>
  );
}
