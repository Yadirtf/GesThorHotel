import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { entraEnElReparto } from '../dominio/reparto';
import { EditorReparto, type PropiedadesEditorReparto } from './editor-reparto';
import { FalloAlCargar } from './fallo-al-cargar';
import { useRepartoFijo } from './use-reparto';

export interface PropiedadesPaginaRepartir extends Pick<PropiedadesEditorReparto, 'alPendiente'> {
  readonly sede: AccesoListo['sede'];
  readonly alTerminar: (hecho: string) => void;
  readonly enlaceVolver: ReactNode;
  readonly enlaceInvitar: ReactNode;
}

/** Decir quién limpia cada habitación hoy (#89): llega ya propuesto, y se ajusta tocando. */
export function PaginaRepartir(propiedades: PropiedadesPaginaRepartir) {
  const { sede, enlaceVolver } = propiedades;
  if (!sede.permisos.includes('limpieza.asignar')) {
    return (
      <EstadoVacio
        nivel={1}
        icono="escoba"
        titulo="Repartir las habitaciones es del ama de llaves"
        descripcion="También pueden hacerlo el dueño y el administrador."
        accion={enlaceVolver}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Repartir las habitaciones"
        descripcion="Llegan ya propuestas. Toca una habitación para pasársela a otra persona y guarda."
      />
      <Contenido {...propiedades} />
    </>
  );
}

function SinCamareras({
  sede,
  enlaceInvitar,
}: Pick<PropiedadesPaginaRepartir, 'sede' | 'enlaceInvitar'>) {
  const invita = sede.permisos.includes('equipo.gestionar');
  return (
    <EstadoVacio
      icono="equipo"
      titulo={`Aún no hay camareras en ${sede.nombre}`}
      descripcion={
        invita
          ? 'Invítalas a tu equipo con el rol Camarera para repartirles las habitaciones.'
          : 'Las invita el dueño o el administrador, desde Equipo.'
      }
      accion={invita ? enlaceInvitar : undefined}
    />
  );
}

function Contenido({
  sede,
  alPendiente,
  alTerminar,
  enlaceVolver,
  enlaceInvitar,
}: PropiedadesPaginaRepartir) {
  const { respuesta, version, cargando, releer, alGuardar } = useRepartoFijo(sede.sedeId);
  if (!respuesta) return <CargandoFichas etiqueta="Cargando el reparto" />;
  if (!respuesta.ok) {
    return (
      <FalloAlCargar
        que="el reparto"
        sinConexion={respuesta.error.tipo === 'sin-conexion'}
        cargando={cargando}
        alReintentar={() => void releer()}
      />
    );
  }
  const reparto = respuesta.valor;
  if (reparto.personas.length === 0)
    return <SinCamareras sede={sede} enlaceInvitar={enlaceInvitar} />;
  if (!reparto.habitaciones.some(entraEnElReparto)) {
    return (
      <EstadoVacio
        icono="check"
        titulo="No hay nada que repartir"
        descripcion="Ninguna está sucia y anoche no durmió nadie."
        accion={enlaceVolver}
      />
    );
  }
  return (
    <EditorReparto
      key={version}
      reparto={reparto}
      alPendiente={alPendiente}
      alReabrir={() => void releer()}
      alGuardar={(hecho) => {
        void alGuardar();
        alTerminar(hecho);
      }}
    />
  );
}
