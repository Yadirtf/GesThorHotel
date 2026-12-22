import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import type { AutorizacionDatos } from '../dominio/huespedes';
import { CargaFallida } from './carga-fallida';
import { useAutorizacion } from './use-huespedes';

/** El texto listo para leer, con el contacto del hotel ya puesto. */
export type AutorizacionLista = AutorizacionDatos & { readonly texto: string };

/** Nada se registra sin el texto que hay que leerle al huésped: si falta, dice qué hacer. */
export function ConAutorizacion({
  enlaceContacto,
  children,
}: {
  /** Solo para el dueño: el camino a poner el contacto. */
  readonly enlaceContacto: ReactNode;
  readonly children: (autorizacion: AutorizacionLista) => ReactNode;
}) {
  const consulta = useAutorizacion();
  const { data } = consulta;
  if (!data) return <CargandoFichas etiqueta="Cargando la autorización" cantidad={2} />;
  if (!data.ok) {
    return (
      <CargaFallida
        error={data.error}
        cargando={consulta.isFetching}
        alReintentar={() => void consulta.refetch()}
      />
    );
  }
  const { texto, ...autorizacion } = data.valor;
  if (!autorizacion.abierta) {
    return (
      <EstadoVacio
        icono="escudo"
        titulo="El registro de huéspedes abre pronto"
        descripcion="Estamos terminando de revisar el texto con el que tus huéspedes autorizan el uso de sus datos."
      />
    );
  }
  if (texto === null) {
    return (
      <EstadoVacio
        icono="escudo"
        titulo="Falta el contacto para datos personales"
        descripcion={
          enlaceContacto
            ? 'Pon el correo y el teléfono que verán tus huéspedes. Se hace una sola vez.'
            : 'El dueño debe poner el contacto del hotel antes de registrar huéspedes. Avísale.'
        }
        accion={enlaceContacto}
      />
    );
  }
  return children({ ...autorizacion, texto });
}
