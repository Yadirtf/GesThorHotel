import { Fragment, useState, type ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Icono } from '@/compartido/ui/iconos';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Inventario } from '../../dominio/inventario';
import { ConInventario } from '../con-inventario';
import { PaginaNuevoTipo } from '../pagina-nuevo-tipo';
import { ImportacionEnCurso } from './importacion-en-curso';
import { PasoArchivo } from './paso-archivo';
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
  useAvisarPendiente(importacionId === undefined ? importar.revision : null, alPendiente);
  return {
    importar,
    creando,
    setCreando,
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
  const { importar, creando, setCreando, volvio, primero, volver, reintentar } =
    usePasos(propiedades);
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
  const { revision, vuelta } = importar;
  return revision ? (
    <RevisionArchivo
      {...propiedades}
      key={vuelta}
      revision={revision}
      importar={importar}
      alCrearTipo={alCrearTipo}
    />
  ) : (
    <PasoArchivo
      tipos={inventario.tipos.map((t) => t.nombre)}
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

/** El primero de la sede es un paso del camino; los demás son un desvío del que se vuelve al archivo. */
function CrearTipo({
  sedeId,
  nombre,
  primero,
  enlaceVolver,
  alVolver,
}: {
  readonly sedeId: string;
  readonly nombre: string;
  readonly primero: boolean;
  readonly enlaceVolver: ReactNode;
  readonly alVolver: () => void;
}) {
  const Zona = primero ? Fragment : ZonaEnfocada;
  return (
    <Zona {...(primero ? {} : { className: 'space-y-8' })}>
      <PaginaNuevoTipo
        sedeId={sedeId}
        comoPaso={primero}
        nombreInicial={nombre}
        enlaceVolver={primero ? enlaceVolver : <VolverAlArchivo alVolver={alVolver} />}
        alCrear={alVolver}
      />
    </Zona>
  );
}

function VolverAlArchivo({ alVolver }: { readonly alVolver: () => void }) {
  return (
    <Boton variante="fantasma" className="self-start px-1" onClick={alVolver}>
      <Icono nombre="flecha" className="rotate-180" />
      Volver al archivo
    </Boton>
  );
}
