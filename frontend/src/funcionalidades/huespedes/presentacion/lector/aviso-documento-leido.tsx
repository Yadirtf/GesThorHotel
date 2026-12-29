import { Aviso } from '@/compartido/ui/aviso';

import type { DocumentoLeido } from '../../dominio/documento-leido';

/** Los campos se llenaron solos: alguien tiene que compararlos con el documento. */
export function AvisoDocumentoLeido({ leido }: { readonly leido: DocumentoLeido }) {
  return (
    <Aviso tono="info" titulo="Leímos el documento">
      <p>
        {leido.deFranja
          ? 'Compara el número y el nombre con el documento. Esta lectura no trae tildes ni eñes y puede cortar nombres largos: corrígelos si hace falta.'
          : 'Compara el número y el nombre con el documento.'}
      </p>
    </Aviso>
  );
}
