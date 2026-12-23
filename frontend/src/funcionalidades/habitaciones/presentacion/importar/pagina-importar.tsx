import { Fragment, useState, type ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Inventario } from '../../dominio/inventario';
import { ConInventario } from '../con-inventario';
import { CrearTipo } from './crear-tipo';
import { ImportacionEnCurso } from './importacion-en-curso';
import { ErrorDeLectura, PasoArchivo } from './paso-archivo';
import { RevisionArchivo } from './revision-archivo';
import { type ImportarVivo, useAvisarPendiente, useImportar } from './use-importar';

export interface PropiedadesPaginaImportar {
  readonly sede: { readonly sedeId: string; readonly nombre: string };
  /** La lista ya enviada, para ver cómo va. */
  readonly importacionId: string | undefined;
  readonly alPendiente: (pendiente: boolean) => void;
  /** A ver cómo va una lista o, con null, a empezar otra. */
  readonly alSeguir: (importacionId: string | null) => void;
  readonly enlaceVolver: ReactNode;
  readonly enlaceVer: ReactNode;
}

/** Crear muchas habitaciones de una vez desde un Excel (#78). */
export function PaginaImportar(propiedades: PropiedadesPaginaImportar) {
  return (
    <ConInventario
      sedeId={propiedades.sede.sedeId}
      titulo="Subir desde Excel"
      enlaceVolver={propiedades.enlaceVolver}
    >
      {(inventario) => <Pasos {...propiedades} inventario={inventario} />}
    </ConInventario>
  );
}

type PropiedadesPasos = PropiedadesPaginaImportar & { readonly inventario: Inventario };

/** El archivo leído y si se está creando un tipo. Todo vive aquí: ir y volver de un paso no lo pierde. */
function usePasos({ sede, inventario, importacionId, alPendiente, alSeguir }: PropiedadesPasos) {
  // Se decide al entrar: con el primer tipo creado se pasa al archivo, no antes.
  const [sinTipos] = useState(inventario.tipos.length === 0);
  const [creando, setCreando] = useState<string | null>(sinTipos && !importacionId ? '' : null);
  const [volvio, setVolvio] = useState(false);
  const importar = useImportar(sede.sedeId, inventario, alSeguir);
  const [editandoTipo, setEditandoTipo] = useState(false);
  const revision = importacionId === undefined ? importar.revision : null;
  useAvisarPendiente(revision, editandoTipo, alPendiente);
  return {
    importar,
    creando,
    setCreando,
    editandoTipo,
    setEditandoTipo,
    volvio,
    primero: sinTipos && !volvio,
    volver: () => {
      setCreando(null);
      setVolvio(true);
    },
    reintentar: () => {
      importar.renovar();
      alSeguir(null);
    },
  };
}

function Pasos(propiedades: PropiedadesPasos) {
  const { sede, inventario, importacionId, alSeguir, enlaceVolver, enlaceVer } = propiedades;
  const pasos = usePasos(propiedades);
  const { importar, creando, setCreando, volvio, primero, volver, reintentar } = pasos;
  const { revision } = importar;
  if (importacionId) {
    return (
      <>
        {enlaceVolver}
        <ImportacionEnCurso
          key={importacionId}
          sedeId={sede.sedeId}
          importacionId={importacionId}
          enlaceVer={enlaceVer}
          conArchivo={revision !== null}
          alReintentar={reintentar}
        />
      </>
    );
  }
  if (creando !== null) {
    return (
      <CrearTipo
        sedeId={sede.sedeId}
        nombre={creando}
        primero={primero}
        enlaceVolver={enlaceVolver}
        editando={pasos.editandoTipo}
        alPendiente={pasos.setEditandoTipo}
        alVolver={volver}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <Encabezado enfocado={volvio} sede={sede.nombre} leido={revision !== null} />
      <Archivo
        inventario={inventario}
        importar={importar}
        alCrearTipo={setCreando}
        alSeguir={alSeguir}
        enlaceVer={enlaceVer}
      />
    </>
  );
}

/** Sin archivo, cómo subirlo; ya leído, cómo quedó. */
function Archivo({
  inventario,
  importar,
  alCrearTipo,
  ...propiedades
}: {
  readonly inventario: Inventario;
  readonly importar: ImportarVivo;
  readonly alCrearTipo: (nombre: string) => void;
  readonly alSeguir: (importacionId: string) => void;
  readonly enlaceVer: ReactNode;
}) {
  const { revision, vuelta, lectura } = importar;
  const tipos = inventario.tipos.map((t) => t.nombre);
  return revision && lectura.estado !== 'leyendo' ? (
    <Fragment key={vuelta}>
      <ErrorDeLectura importar={importar} />
      <RevisionArchivo
        {...propiedades}
        revision={revision}
        tipos={tipos}
        importar={importar}
        alCrearTipo={alCrearTipo}
      />
    </Fragment>
  ) : (
    <PasoArchivo
      tipos={tipos}
      importar={importar}
      alCrearTipo={() => {
        alCrearTipo('');
      }}
    />
  );
}

/** Al volver de crear un tipo, el foco va al título y no se queda en el aire. */
function Encabezado({
  enfocado,
  sede,
  leido,
}: {
  readonly enfocado: boolean;
  readonly sede: string;
  readonly leido: boolean;
}) {
  const Zona = enfocado && !leido ? ZonaEnfocada : Fragment;
  return (
    <Zona>
      <EncabezadoPagina
        antetitulo={sede}
        titulo="Subir desde Excel"
        descripcion={
          leido
            ? undefined
            : 'Llena la plantilla con tus habitaciones y súbela. Antes de crearlas te mostramos cómo quedan.'
        }
      />
    </Zona>
  );
}
