import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Revision } from '../../dominio/revisar-filas';
import { RevisionErrores } from './revision-errores';
import { RevisionLista } from './revision-lista';
import type { ImportarVivo } from './use-importar';

/** Lo que se entendió del archivo: lo que hay por corregir, lo que se va a crear o que ya está todo. */
export function RevisionArchivo({
  revision,
  importar,
  alCrearTipo,
  alSeguir,
  enlaceVer,
}: {
  readonly revision: Revision;
  readonly importar: ImportarVivo;
  readonly alCrearTipo: (nombre: string) => void;
  readonly alSeguir: (importacionId: string) => void;
  readonly enlaceVer: ReactNode;
}) {
  if (revision.filasMalas > 0 || revision.tope !== null) {
    return <RevisionErrores revision={revision} importar={importar} alCrearTipo={alCrearTipo} />;
  }
  if (revision.porCrear.length === 0) {
    return (
      <ZonaEnfocada className="space-y-6">
        <Aviso tono="info" titulo="Ya tienes todas estas habitaciones">
          <p>No hay nada por crear.</p>
        </Aviso>
        {enlaceVer}
      </ZonaEnfocada>
    );
  }
  return <RevisionLista revision={revision} importar={importar} alSeguir={alSeguir} />;
}
