import { Dialogo } from '@/compartido/ui/dialogo';

import type { EnlaceInvitacion, InvitacionPendiente } from '../dominio/equipo';
import { AvisoErrorEquipo } from './aviso-error-equipo';
import { useCasosEquipo } from './contexto-equipo';
import { DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';
import { EnlaceCreado } from './enlace-creado';
import { useAccionEquipo } from './use-equipo';

export interface EnlaceNuevo {
  readonly nombre: string;
  readonly enlace: EnlaceInvitacion;
}

export function DialogoEnlaceNuevo({
  nuevo,
  alCerrar,
}: {
  readonly nuevo: EnlaceNuevo | null;
  readonly alCerrar: () => void;
}) {
  return (
    <Dialogo
      abierto={nuevo !== null}
      alCerrar={alCerrar}
      titulo={nuevo ? `Enlace nuevo para ${nuevo.nombre}` : ''}
      descripcion="El enlace anterior ya no sirve. Envía este."
    >
      {nuevo ? <EnlaceCreado nombre={nuevo.nombre} enlace={nuevo.enlace} /> : null}
    </Dialogo>
  );
}

/** Confirma antes de anular; si la API lo rechaza (ya la aceptaron), lo dice dentro del diálogo. */
export function DialogoAnular({
  sedeId,
  invitacion,
  alCerrar,
}: {
  readonly sedeId: string;
  readonly invitacion: InvitacionPendiente | null;
  readonly alCerrar: () => void;
}) {
  const casos = useCasosEquipo();
  const anular = useAccionEquipo(sedeId, casos.anular);
  return (
    <DialogoConfirmar
      confirmacion={
        invitacion && {
          titulo: `¿Anular la invitación de ${invitacion.nombre}?`,
          descripcion: 'Su enlace dejará de servir. Si luego la necesitas, invítala de nuevo.',
          boton: 'Anular invitación',
          variante: 'peligro',
        }
      }
      cargando={anular.isPending}
      alCancelar={() => {
        anular.reset();
        alCerrar();
      }}
      alConfirmar={() => {
        if (!invitacion) return;
        anular.mutate(invitacion.invitacionId, {
          onSuccess: (r) => {
            if (r.ok) {
              anular.reset();
              alCerrar();
            }
          },
        });
      }}
    >
      {anular.data?.ok === false ? (
        <AvisoErrorEquipo error={anular.data.error} sobre="invitacion" />
      ) : null}
    </DialogoConfirmar>
  );
}

/** Generar otro enlace invalida el que la persona quizá ya tiene en WhatsApp: se confirma. */
export function DialogoRegenerar({
  invitacion,
  cargando,
  alConfirmar,
  alCancelar,
}: {
  readonly invitacion: InvitacionPendiente | null;
  readonly cargando: boolean;
  readonly alConfirmar: (invitacion: InvitacionPendiente) => void;
  readonly alCancelar: () => void;
}) {
  return (
    <DialogoConfirmar
      confirmacion={
        invitacion && {
          titulo: `¿Generar un enlace nuevo para ${invitacion.nombre}?`,
          descripcion: 'El que le enviaste dejará de servir.',
          boton: 'Generar enlace nuevo',
          variante: 'primario',
        }
      }
      cargando={cargando}
      alCancelar={alCancelar}
      alConfirmar={() => {
        if (invitacion) alConfirmar(invitacion);
      }}
    />
  );
}
