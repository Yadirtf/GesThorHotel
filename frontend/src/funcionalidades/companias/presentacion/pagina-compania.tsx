import { textoNit } from '@/compartido/ui/texto-nit';
import { type ReactNode, useCallback, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Compania } from '../dominio/companias';
import { Archivar } from './archivar-compania';
import { Archivada } from './compania-archivada';
import { CargaFallida } from './aviso-error-companias';
import { FormularioEditar } from './formulario-editar';
import { useCompania } from './use-companias';

export interface PropiedadesPaginaCompania {
  /** Si también decide el plazo y el tope de su crédito. */
  readonly puedeFiar: boolean;
  readonly companiaId: string;
  readonly enlaceVolver: ReactNode;
  /** Cuánto debe y su estado de cuenta; null si no le corresponde verlo. */
  readonly cuenta: ReactNode;
  /** Su tarifa de convenio en la sede; null si no le corresponde verla. */
  readonly convenio: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: (guardada: Compania) => void;
  readonly alArchivar: (archivada: Compania) => void;
}

export function PaginaCompania(propiedades: PropiedadesPaginaCompania) {
  const { companiaId, enlaceVolver } = propiedades;
  const { data, isPending, dataUpdatedAt, refetch } = useCompania(companiaId);
  const [hecho, setHecho] = useState<string | null>(null);
  if (isPending || !data) {
    return <CargandoFichas etiqueta="Cargando la empresa" cantidad={2} alto="h-48" />;
  }
  if (data.ok) {
    return (
      <Contenido
        {...propiedades}
        key={dataUpdatedAt}
        compania={data.valor}
        hecho={hecho}
        alRecargar={(texto) => {
          setHecho(texto);
          void refetch();
        }}
      />
    );
  }
  if (data.error.tipo === 'no-encontrada') {
    return (
      <EstadoVacio
        nivel={1}
        icono="maletin"
        titulo="No encontramos esa empresa"
        descripcion="Vuelve a la lista para ver las que tienes."
        accion={enlaceVolver}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <CargaFallida error={data.error} reintentar={() => void refetch()} />
    </>
  );
}

function Contenido({
  compania,
  puedeFiar,
  hecho,
  enlaceVolver,
  cuenta,
  convenio,
  alPendiente,
  alGuardar,
  alArchivar,
  alRecargar,
}: PropiedadesPaginaCompania & {
  readonly compania: Compania;
  /** Lo que se acaba de hacer aquí mismo. */
  readonly hecho: string | null;
  readonly alRecargar: (hecho: string) => void;
}) {
  const [pendiente, setPendiente] = useState(false);
  const avisarPendiente = useCallback(
    (si: boolean) => {
      setPendiente(si);
      alPendiente(si);
    },
    [alPendiente],
  );
  return (
    <>
      {enlaceVolver}
      <Encabezado compania={compania} />
      {hecho ? (
        <ZonaEnfocada>
          <Aviso tono="exito" titulo={hecho} />
        </ZonaEnfocada>
      ) : null}
      {cuenta}
      {compania.archivada ? (
        <Archivada
          compania={compania}
          alReactivar={() => {
            alRecargar('Ya puedes volver a usarla');
          }}
        />
      ) : (
        <>
          <FormularioEditar
            {...{ compania, puedeFiar, alGuardar }}
            alPendiente={avisarPendiente}
            alRecargar={() => {
              alRecargar('Así quedó. Haz tus cambios otra vez si hacen falta');
            }}
          />
          {convenio}
          <Archivar compania={compania} conCambios={pendiente} alTerminar={alArchivar} />
        </>
      )}
    </>
  );
}

function Encabezado({ compania }: { readonly compania: Compania }) {
  return (
    <EncabezadoPagina
      antetitulo="Empresa"
      titulo={compania.razonSocial}
      descripcion={
        <span className="flex flex-wrap items-center gap-2 tabular-nums">
          {textoNit(compania.nit)}
          {compania.archivada ? <InsigniaEstado tono="neutro">Archivada</InsigniaEstado> : null}
        </span>
      }
    />
  );
}
