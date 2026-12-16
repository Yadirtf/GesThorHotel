import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';

import type { InvitacionPendiente } from '../dominio/equipo';
import { AvisoErrorEquipo } from './aviso-error-equipo';
import { useCasosEquipo } from './contexto-equipo';
import {
  DialogoAnular,
  DialogoEnlaceNuevo,
  DialogoRegenerar,
  type EnlaceNuevo,
} from './dialogos-invitacion';
import { fechaCorta, textoRoles } from './textos-equipo';
import { useAccionEquipo } from './use-equipo';

export interface PropiedadesListaInvitaciones {
  readonly sedeId: string;
  readonly invitaciones: readonly InvitacionPendiente[];
  readonly nombres: ReadonlyMap<string, string>;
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
        <span key="vence" className="tabular-nums">
          {inv.vencida ? 'Venció' : 'Vence'} el {fechaCorta(inv.venceEn)}
        </span>,
        ...(inv.vencida
          ? [
              <span key="retira" className="tabular-nums">
                Se retira el {fechaCorta(inv.retiraEn)} si no generas un enlace nuevo
              </span>,
            ]
          : []),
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

/** Pide un enlace nuevo y lo guarda para mostrarlo en su diálogo. */
function useGenerarEnlace(sedeId: string) {
  const casos = useCasosEquipo();
  const reenviar = useAccionEquipo(sedeId, casos.reenviar);
  const [nuevo, setNuevo] = useState<EnlaceNuevo | null>(null);
  const generar = (inv: InvitacionPendiente, alTerminar: () => void) => {
    reenviar.mutate(inv.invitacionId, {
      onSuccess: (r) => {
        if (r.ok) setNuevo({ nombre: inv.nombre, enlace: r.valor });
      },
      onSettled: alTerminar,
    });
  };
  return { reenviar, nuevo, setNuevo, generar };
}

/**
 * Invitaciones que aún nadie aceptó. El enlace no se puede volver a mostrar (solo se guarda su huella): por
 * eso la acción es «Generar enlace nuevo», que invalida el anterior.
 */
export function ListaInvitaciones({ sedeId, invitaciones, nombres }: PropiedadesListaInvitaciones) {
  const { reenviar, nuevo, setNuevo, generar: generarEnlace } = useGenerarEnlace(sedeId);
  const [porAnular, setPorAnular] = useState<InvitacionPendiente | null>(null);
  const [porRegenerar, setPorRegenerar] = useState<InvitacionPendiente | null>(null);
  const fallo = reenviar.data?.ok === false ? reenviar.data.error : null;
  const generar = (inv: InvitacionPendiente) => {
    generarEnlace(inv, () => {
      setPorRegenerar(null);
    });
  };
  return (
    <section aria-labelledby="titulo-pendientes" className="space-y-3">
      <h2 id="titulo-pendientes" className="font-titulo text-subtitulo font-semibold">
        Invitaciones pendientes ({invitaciones.length})
      </h2>
      {fallo ? <AvisoErrorEquipo error={fallo} sobre="invitacion" /> : null}
      <ListaFichas etiqueta="Invitaciones pendientes">
        {invitaciones.map((inv) => (
          <FichaInvitacion
            key={inv.invitacionId}
            invitacion={inv}
            nombres={nombres}
            generando={reenviar.isPending && reenviar.variables === inv.invitacionId}
            // Si el enlace aún sirve, la persona quizá ya lo tiene: un toque por error no debe dañarlo.
            alGenerar={() => {
              if (inv.vencida) generar(inv);
              else setPorRegenerar(inv);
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
      <DialogoRegenerar
        invitacion={porRegenerar}
        cargando={reenviar.isPending}
        alCancelar={() => {
          setPorRegenerar(null);
        }}
        alConfirmar={generar}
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
