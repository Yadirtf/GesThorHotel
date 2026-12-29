import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { CuentaDeEmpresa } from './cuenta-de-empresa';
import type { PropiedadesRenglones } from './renglones-estado';
import { TEXTO_VER } from './textos-estado';
import { useEstadoDeCuenta } from './use-estado-de-cuenta';

export interface PropiedadesPaginaEstado {
  readonly acceso: AccesoListo;
  readonly companiaId: string;
  readonly enlaceVolver: ReactNode;
  /** A sus datos; null si quien mira no maneja las empresas. */
  readonly enlaceEmpresa: ReactNode;
  readonly enlaceReserva: NonNullable<PropiedadesRenglones['enlaceReserva']>;
}

/** Cuánto debe una empresa y de dónde sale (#101). */
export function PaginaEstadoDeCuenta(propiedades: PropiedadesPaginaEstado) {
  const { acceso, enlaceVolver } = propiedades;
  return (
    <>
      {enlaceVolver}
      {acceso.sede.permisos.includes('cartera.ver') ? (
        <Leer {...propiedades} />
      ) : (
        <NoAbre error="sin-permiso" />
      )}
    </>
  );
}

function Leer({ acceso, companiaId, enlaceReserva, enlaceEmpresa }: PropiedadesPaginaEstado) {
  const estado = useEstadoDeCuenta(acceso.sede.sedeId, companiaId);
  if (estado.leido) {
    return (
      <CuentaDeEmpresa {...{ acceso, estado, enlaceReserva, enlaceEmpresa }} leido={estado.leido} />
    );
  }
  if (!estado.error) return <CargandoFichas etiqueta="Cargando el estado de cuenta" />;
  const definitivo = estado.error === 'sin-permiso' || estado.error === 'no-encontrada';
  return (
    <NoAbre
      error={estado.error}
      accion={
        definitivo ? null : (
          <Boton cargando={estado.cargando} onClick={() => void estado.refrescar()}>
            Reintentar
          </Boton>
        )
      }
    />
  );
}

const NoAbre = ({
  error,
  accion = null,
}: {
  readonly error: keyof typeof TEXTO_VER;
  readonly accion?: ReactNode;
}) => (
  <EstadoVacio
    nivel={1}
    icono="maletin"
    titulo={TEXTO_VER[error].titulo}
    descripcion={TEXTO_VER[error].detalle}
    accion={accion}
  />
);
