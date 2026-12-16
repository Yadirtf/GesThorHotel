import { Aviso } from '@/compartido/ui/aviso';

import type { ErrorInvitacion } from '../dominio/invitacion';
import { avisoInvitacion } from './textos-invitacion';

/** El error de un formulario de la invitación; los de un campo van junto al campo, no aquí. */
export function AvisoErrorInvitacion({ error }: { readonly error: ErrorInvitacion | null }) {
  if (!error || error.tipo === 'datos') return null;
  const { titulo, detalle } = avisoInvitacion(error);
  return (
    <Aviso tono="peligro" titulo={titulo}>
      <p>{detalle}</p>
    </Aviso>
  );
}
