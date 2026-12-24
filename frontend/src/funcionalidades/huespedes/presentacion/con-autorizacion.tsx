import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { AutorizacionDatos } from '../dominio/huespedes';
import { CargaFallida } from './carga-fallida';
import { useAutorizacion } from './use-huespedes';

/** El texto listo para leer, con el contacto del hotel ya puesto. */
export type AutorizacionLista = AutorizacionDatos & { readonly texto: string };

/** Qué no se puede hacer mientras falte algo. */
export interface TextosBloqueo {
  readonly cerrado: string;
  readonly porQueCerrado: string;
  /** Termina la frase «El dueño debe poner el contacto del hotel antes de…». */
  readonly antesDe: string;
}
const REGISTRAR: TextosBloqueo = {
  cerrado: 'El registro de huéspedes abre pronto',
  porQueCerrado:
    'Estamos terminando de revisar el texto con el que tus huéspedes autorizan el uso de sus datos.',
  antesDe: 'registrar huéspedes',
};

/** Nada se registra sin el texto que hay que leerle al huésped: si falta, dice qué hacer. */
export function ConAutorizacion({
  enlaceContacto,
  textos = REGISTRAR,
  enfocar = false,
  children,
}: {
  /** Solo para el dueño: el camino a poner el contacto. */
  readonly enlaceContacto: ReactNode;
  readonly textos?: TextosBloqueo;
  /** Si se abrió con un botón que ya no está, el motivo toma el foco. */
  readonly enfocar?: boolean;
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
  if (autorizacion.abierta && texto !== null) return children({ ...autorizacion, texto });
  const motivo = autorizacion.abierta ? (
    <EstadoVacio
      icono="escudo"
      titulo="Falta el contacto para datos personales"
      descripcion={
        enlaceContacto
          ? 'Pon el correo y el teléfono que verán tus huéspedes. Se hace una sola vez.'
          : `El dueño debe poner el contacto del hotel antes de ${textos.antesDe}. Avísale.`
      }
      accion={enlaceContacto}
    />
  ) : (
    <EstadoVacio icono="escudo" titulo={textos.cerrado} descripcion={textos.porQueCerrado} />
  );
  return enfocar ? <ZonaEnfocada>{motivo}</ZonaEnfocada> : motivo;
}
