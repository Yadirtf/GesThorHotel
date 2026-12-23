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

function Pasos({
  sede,
  inventario,
  importacionId,
  alPendiente,
  alSeguir,
  enlaceVolver,
  enlaceVer,
}: PropiedadesPaginaImportar & { readonly inventario: Inventario }) {
  // Se decide al entrar: con el primer tipo creado se pasa al archivo, no antes.
  const [sinTipos] = useState(inventario.tipos.length === 0);
  const [creando, setCreando] = useState<string | null>(sinTipos && !importacionId ? '' : null);
  const [volvio, setVolvio] = useState(false);
  const importar = useImportar(sede.sedeId, inventario, alSeguir);
  const { revision } = importar;
  const porPerder = revision !== null && (revision.porCrear.length > 0 || revision.filasMalas > 0);
  useAvisarPendiente(importacionId === undefined && porPerder, alPendiente);

  if (importacionId) {
    return (
      <ImportacionEnCurso
        key={importacionId}
        sedeId={sede.sedeId}
        importacionId={importacionId}
        enlaceVer={enlaceVer}
        conArchivo={revision !== null}
        alReintentar={() => {
          importar.renovar();
          alSeguir(null);
        }}
      />
    );
  }
  if (creando !== null) {
    return (
      <CrearTipo
        sedeId={sede.sedeId}
        nombre={creando}
        primero={sinTipos && !volvio}
        enlaceVolver={enlaceVolver}
        alVolver={() => {
          setCreando(null);
          setVolvio(true);
        }}
      />
    );
  }
  return (
    <>
      {enlaceVolver}
      <Encabezado enfocado={volvio && !revision} sede={sede.nombre} />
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
function Encabezado({ enfocado, sede }: { readonly enfocado: boolean; readonly sede: string }) {
  const Zona = enfocado ? ZonaEnfocada : Fragment;
  return (
    <Zona>
      <EncabezadoPagina
        antetitulo={sede}
        titulo="Subir desde Excel"
        descripcion="Llena la plantilla con tus habitaciones y súbela. Antes de crearlas te mostramos cómo quedan."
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
