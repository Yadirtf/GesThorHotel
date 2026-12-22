import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { NombreIcono } from '@/compartido/ui/iconos';

import { estadoModulo } from '../dominio/acceso';
import type { AccesoListo } from './con-acceso';

export interface PropiedadesConModulo {
  readonly acceso: AccesoListo;
  /** Código del módulo opcional; sin él la pantalla es del núcleo y siempre se muestra. */
  readonly modulo: string | undefined;
  /** Cómo se llama en el menú: «Lavandería». */
  readonly nombre: string;
  readonly icono: NombreIcono;
  /** La pantalla solo sirve para crear o cambiar algo. */
  readonly escribe: boolean;
  readonly enlaceInicio: ReactNode;
  /** A la pantalla principal del módulo, donde aún se puede consultar. */
  readonly enlaceVer: ReactNode;
  readonly children: ReactNode;
}

/**
 * Puerta de las pantallas de un módulo opcional (#68): si la sede no lo tiene lo explica en vez de dejar que la API
 * responda un error; si se apagó, deja consultar y avisa. La API lo exige igual en cada petición (ADR-0011).
 */
export function ConModulo({ acceso, modulo, nombre, icono, children, ...p }: PropiedadesConModulo) {
  const estado = estadoModulo(acceso.sede, modulo);
  if (estado === 'activo') return children;
  if (estado === 'sin-contratar') {
    return (
      <EstadoVacio
        nivel={1}
        icono={icono}
        titulo={`${acceso.sede.nombre} no tiene ${nombre}`}
        descripcion={
          acceso.acceso.esDueno
            ? 'Este módulo no está encendido en esta sede. Por ahora no se puede encender desde la app.'
            : 'Este módulo no está encendido en esta sede. Si lo necesitas, habla con el dueño del hotel.'
        }
        accion={p.enlaceInicio}
      />
    );
  }
  if (p.escribe) {
    return (
      <EstadoVacio
        nivel={1}
        icono={icono}
        titulo="Aquí ya no se pueden hacer cambios"
        descripcion={`${nombre} está en solo lectura en ${acceso.sede.nombre}. Lo que ya tenías sigue guardado.`}
        accion={p.enlaceVer}
      />
    );
  }
  return (
    <>
      <Aviso tono="info" titulo={`${nombre} está en solo lectura`}>
        <p>Puedes ver lo que ya tenías, pero no agregar ni cambiar nada.</p>
      </Aviso>
      {children}
    </>
  );
}
