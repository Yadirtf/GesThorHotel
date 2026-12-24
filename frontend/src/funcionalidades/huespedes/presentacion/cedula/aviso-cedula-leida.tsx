import { Aviso } from '@/compartido/ui/aviso';

/** Los campos se llenaron solos: alguien tiene que compararlos con el documento. */
export function AvisoCedulaLeida() {
  return (
    <Aviso tono="info" titulo="Leímos la cédula">
      <p>Compara el número y el nombre con el documento.</p>
    </Aviso>
  );
}
