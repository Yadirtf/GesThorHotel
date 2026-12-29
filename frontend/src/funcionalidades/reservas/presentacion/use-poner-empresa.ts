import { type CompaniaDeReserva, conEmpresa } from '../dominio/borrador';
import { hoyEnElHotel } from '../dominio/estadia';
import { conResponsable } from '../dominio/responsable-grupo';
import { useEscritoApartar } from './apartadas/use-apartar';
import { useEscritoGrupo } from './grupos/use-borrador-grupo';
import { useRecibido } from './sin-reserva/use-recibir';
import { useBorrador } from './use-nueva-reserva';

/** Qué se estaba llenando cuando faltó una empresa. */
export type ParaQueEmpresa = 'reserva' | 'recibir' | 'grupo' | 'apartar';

/** La que se acaba de registrar queda puesta al volver a lo que se estaba llenando (#92, #246). */
export function usePonerEmpresa(sedeId: string) {
  const [, enReserva] = useBorrador(sedeId);
  const [, enRecibir] = useRecibido(sedeId);
  const [, enGrupo] = useEscritoGrupo(sedeId, null);
  const [, enApartar] = useEscritoApartar(sedeId, null, hoyEnElHotel());
  return (para: ParaQueEmpresa, compania: CompaniaDeReserva) => {
    if (para === 'reserva') enReserva((previo) => conEmpresa(previo, compania));
    else if (para === 'recibir') enRecibir((previo) => conEmpresa(previo, compania));
    else if (para === 'grupo') {
      enGrupo((previo) => conResponsable(previo, { responde: 'empresa', compania }));
    } else enApartar((previo) => ({ ...previo, responde: 'empresa', compania }));
  };
}
