import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { EnlaceInvitacion, InvitacionPendiente } from '../dominio/equipo';
import { AvisoErrorEquipo } from './aviso-error-equipo';
import { useCasosEquipo } from './contexto-equipo';
import { DialogoConfirmar } from './dialogo-confirmar';
import { EnlaceCreado } from './enlace-creado';
import { fechaCorta, textoRoles } from './textos-equipo';
import { useAccionEquipo } from './use-equipo';

export interface PropiedadesListaInvitaciones {
  readonly sedeId: string;
  readonly invitaciones: readonly InvitacionPendiente[];
  readonly nombres: ReadonlyMap<string, string>;
}

interface EnlaceNuevo {
  readonly nombre: string;
  readonly enlace: EnlaceInvitacion;
}

function DialogoEnlaceNuevo({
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
function DialogoAnular({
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
      alCancelar={alCerrar}
      alConfirmar={() => {
        if (!invitacion) return;
        anular.mutate(invitacion.invitacionId, {
          onSuccess: (r) => {
            if (r.ok) alCerrar();
          },
        });
      }}
    >
      {anular.data?.ok === false ? <AvisoErrorEquipo error={anular.data.error} /> : null}
    </DialogoConfirmar>
  );
}

interface PropiedadesFichaInvitacion {
  readonly invitacion: InvitacionPendiente;
  readonly nombres: ReadonlyMap<string, string>;
  readonly generando: boolean;
  readonly alGenerar: () => void;
  readonly alAnular: () => void;
}

function FichaInvitacion({
  invitacion: inv,
  nombres,
  generando,
  alGenerar,
  alAnular,
}: PropiedadesFichaInvitacion) {
  return (
    <Ficha
      titulo={inv.nombre}
      insignias={inv.vencida ? <InsigniaEstado tono="advertencia">Vencida</InsigniaEstado> : null}
      detalles={[
        `Usuario: ${inv.usuario}`,
        textoRoles(inv.roles, nombres).join(', '),
        inv.vencida ? 'El enlace ya no sirve' : `Vence el ${fechaCorta(inv.venceEn)}`,
      ]}
      accion={
        <>
          <Boton variante="secundario" cargando={generando} onClick={alGenerar}>
            Generar enlace nuevo
          </Boton>
          <Boton
            variante="fantasma"
            aria-label={`Anular la invitación de ${inv.nombre}`}
            onClick={alAnular}
          >
            Anular
          </Boton>
        </>
      }
    />
  );
}

/**
 * Invitaciones que aún nadie aceptó. El enlace no se puede volver a mostrar (solo se guarda su huella): por
 * eso la acción es «Generar enlace nuevo», que invalida el anterior.
 */
export function ListaInvitaciones({ sedeId, invitaciones, nombres }: PropiedadesListaInvitaciones) {
  const casos = useCasosEquipo();
  const reenviar = useAccionEquipo(sedeId, casos.reenviar);
  const [nuevo, setNuevo] = useState<EnlaceNuevo | null>(null);
  const [porAnular, setPorAnular] = useState<InvitacionPendiente | null>(null);
  const fallo = reenviar.data?.ok === false ? reenviar.data.error : null;
  const generar = (inv: InvitacionPendiente) => {
    reenviar.mutate(inv.invitacionId, {
      onSuccess: (r) => {
        if (r.ok) setNuevo({ nombre: inv.nombre, enlace: r.valor });
      },
    });
  };

  return (
    <section aria-labelledby="titulo-pendientes" className="space-y-3">
      <h2 id="titulo-pendientes" className="font-titulo text-subtitulo font-semibold">
        Invitaciones pendientes ({invitaciones.length})
      </h2>
      {fallo ? <AvisoErrorEquipo error={fallo} /> : null}
      <ListaFichas etiqueta="Invitaciones pendientes">
        {invitaciones.map((inv) => (
          <FichaInvitacion
            key={inv.invitacionId}
            invitacion={inv}
            nombres={nombres}
            generando={reenviar.isPending && reenviar.variables === inv.invitacionId}
            alGenerar={() => {
              generar(inv);
            }}
            alAnular={() => {
              setPorAnular(inv);
            }}
          />
        ))}
      </ListaFichas>
      <DialogoEnlaceNuevo
        nuevo={nuevo}
        alCerrar={() => {
          setNuevo(null);
        }}
      />
      <DialogoAnular
        sedeId={sedeId}
        invitacion={porAnular}
        alCerrar={() => {
          setPorAnular(null);
        }}
      />
    </section>
  );
}
