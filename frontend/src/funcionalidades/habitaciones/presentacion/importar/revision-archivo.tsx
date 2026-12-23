import { Fragment, type ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Revision } from '../../dominio/revisar-filas';
import { RevisionErrores } from './revision-errores';
import { RevisionLista } from './revision-lista';
import type { ImportarVivo } from './use-importar';

/** Lo que se entendió del archivo: lo que hay por corregir, lo que se va a crear o que ya está todo. */
export function RevisionArchivo({
  revision,
  tipos,
  importar,
  alCrearTipo,
  alSeguir,
  enlaceVer,
}: {
  readonly revision: Revision;
  readonly tipos: readonly string[];
  readonly importar: ImportarVivo;
  readonly alCrearTipo: (nombre: string) => void;
  readonly alSeguir: (importacionId: string) => void;
  readonly enlaceVer: ReactNode;
}) {
  // El foco es del error que se muestra encima.
  const conError = importar.lectura.estado === 'error';
  const Zona = conError ? Fragment : ZonaEnfocada;
  if (revision.filasMalas > 0 || revision.tope !== null) {
    return (
      <RevisionErrores
        revision={revision}
        tipos={tipos}
        importar={importar}
        alCrearTipo={alCrearTipo}
      />
    );
  }
  if (revision.porCrear.length === 0) {
    return (
      <Zona {...(conError ? {} : { className: 'space-y-6' })}>
        <Aviso tono="info" titulo="Ya tienes todas estas habitaciones">
          <p>No hay nada por crear.</p>
        </Aviso>
        {enlaceVer}
      </Zona>
    );
  }
  return <RevisionLista revision={revision} importar={importar} alSeguir={alSeguir} />;
}
