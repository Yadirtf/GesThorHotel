import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { Esqueleto } from '@/compartido/ui/esqueleto';

import type { MiAcceso, SedeAcceso } from '../dominio/acceso';
import { useAcceso, type EstadoAcceso } from './use-acceso';

/** Lo que recibe una pantalla de trabajo: quién es, en qué sede trabaja y qué puede hacer ahí. */
export type AccesoListo = Extract<EstadoAcceso, { estado: 'listo' }> & {
  readonly sede: SedeAcceso;
  readonly acceso: MiAcceso;
};

export interface PropiedadesConAcceso {
  /** Qué mostrar sin sesión (la ruta lleva a entrar). */
  readonly sinSesion: ReactNode;
  /** Qué mostrar si entra a varias sedes y no eligió (la ruta lleva a elegir y vuelve). */
  readonly elegirSede: ReactNode;
  readonly children: (acceso: AccesoListo) => ReactNode;
}

/**
 * Puerta de toda pantalla de trabajo: espera a saber en qué sede se trabaja antes de pedir nada a la API,
 * para que cada petición salga ya con su sede. La presentación no conoce el enrutador: las rutas deciden a
 * dónde llevar.
 */
export function ConAcceso({ sinSesion, elegirSede, children }: PropiedadesConAcceso) {
  const estado = useAcceso();
  switch (estado.estado) {
    case 'sin-sesion':
      return sinSesion;
    case 'cargando':
      return <Esqueleto className="h-40" />;
    case 'error':
      return <AvisoErrorAcceso estado={estado} />;
    case 'listo':
      return estado.sede ? children({ ...estado, sede: estado.sede }) : elegirSede;
  }
}

/** No se pudo saber a qué sedes entra: lo dice y ofrece reintentar, sin perder la página. */
export function AvisoErrorAcceso({
  estado,
}: {
  readonly estado: Extract<EstadoAcceso, { estado: 'error' }>;
}) {
  return (
    <Aviso tono="peligro" titulo="No pudimos cargar tus sedes">
      <p className="mb-3">
        {estado.error.tipo === 'sin-conexion'
          ? 'Revisa tu internet y vuelve a intentarlo.'
          : 'Algo falló de nuestro lado. Vuelve a intentarlo en unos segundos.'}
      </p>
      <Boton variante="secundario" onClick={estado.reintentar}>
        Reintentar
      </Boton>
    </Aviso>
  );
}
