import { type SyntheticEvent, useState } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { ResumenErrores } from '@/compartido/ui/resumen-errores';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useCamposFormulario } from '@/compartido/ui/use-campos-formulario';

import {
  aElegidas,
  dePoliticasElegidas,
  type PoliticasVigentes,
  validarPoliticas,
} from '../dominio/politicas';
import { AvisoAlGuardar } from './aviso-al-guardar';
import { SeccionCancelacion, SeccionHorarios, SeccionNinosYMascotas } from './campos-politicas';
import { FrasesHuesped } from './frases-huesped';
import { useGuardarPoliticas } from './use-politicas';

interface PropiedadesFormulario {
  readonly vigentes: PoliticasVigentes;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alGuardar: (nuevas: PoliticasVigentes) => void;
  /** Deja lo elegido y sigue con las que guardó otra persona. */
  readonly alUsarOtras: (otras: PoliticasVigentes) => void;
}

function useFormulario({ vigentes, alPendiente, alGuardar }: PropiedadesFormulario) {
  // La que se tiene a la vista: tras un choque, la que mostró el aviso.
  const [version, setVersion] = useState(vigentes.version);
  const { olvidarRevision, marcar, ...formulario } = useCamposFormulario({
    inicial: () => aElegidas(vigentes),
    validar: validarPoliticas,
    alPendiente,
  });
  const accion = useGuardarPoliticas();
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    olvidarRevision();
    accion.mutate(
      { version, elegidas: formulario.escrito },
      {
        onSuccess: (r) => {
          marcar(!r.ok && r.error.tipo === 'datos' ? r.error.campos : {});
          if (r.ok) alGuardar(r.valor);
          else if (r.error.tipo === 'cambio-otro') setVersion(r.error.ahora.version);
        },
      },
    );
  };
  return { ...formulario, accion, enviar };
}

export function FormularioPoliticas(propiedades: PropiedadesFormulario) {
  const { refFormulario, escrito, errores, cambiar, alSalir, accion, enviar } =
    useFormulario(propiedades);
  const mensajes = Object.values(errores);
  const campos = { elegidas: escrito, errores, cambiar, alSalir };
  return (
    <>
      <AvisoAlGuardar
        resultado={accion.data}
        clave={accion.submittedAt}
        alUsarOtras={propiedades.alUsarOtras}
      />
      <Tarjeta aria-label="Políticas" className="pb-0">
        <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-8">
          {mensajes.length > 1 ? (
            <ResumenErrores mensajes={mensajes} formulario={refFormulario} />
          ) : null}
          <SeccionHorarios {...campos} />
          <SeccionCancelacion {...campos} />
          <SeccionNinosYMascotas {...campos} />
          <section
            aria-labelledby="titulo-vista"
            className="space-y-3 rounded-tarjeta bg-superficie-alterna p-4"
          >
            <h2 id="titulo-vista" className="font-titulo text-subtitulo font-semibold">
              Así se lo dices al huésped
            </h2>
            {Object.keys(validarPoliticas(escrito)).length > 0 ? (
              <p className="text-texto-suave">Revisa los horarios y aquí verás las frases.</p>
            ) : (
              <FrasesHuesped politicas={dePoliticasElegidas(escrito)} />
            )}
          </section>
          <BarraAcciones fija className="pb-(--relleno-tarjeta)">
            <Boton type="submit" className="flex-1 sm:flex-none" cargando={accion.isPending}>
              {accion.isPending ? 'Guardando…' : 'Guardar políticas'}
            </Boton>
          </BarraAcciones>
        </form>
      </Tarjeta>
    </>
  );
}
