import { useRef, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import type { Canal } from '../dominio/huespedes';
import { AvisoDeFallo } from './aviso-error-huespedes';
import { useCasosHuespedes } from './contexto-huespedes';
import { OPCIONES_CANAL } from './pregunta-autorizacion';
import { useAccionHuesped } from './use-huespedes';

function useRetiro({
  huespedId,
  alLograr,
}: {
  readonly huespedId: string;
  readonly alLograr: () => void;
}) {
  const casos = useCasosHuespedes();
  const [abierto, setAbierto] = useState(false);
  const [canal, setCanal] = useState<Canal | null>(null);
  const [falta, setFalta] = useState(false);
  const refFormulario = useRef<HTMLFormElement>(null);
  const enviar = () => {
    if (canal) {
      accion.mutate(canal);
      return;
    }
    setFalta(true);
    enfocarPrimerError(refFormulario.current);
  };
  const accion = useAccionHuesped((c: Canal) => casos.retirar(huespedId, c), {
    huespedId,
    alLograr,
  });
  const cerrar = () => {
    setAbierto(false);
    setCanal(null);
    setFalta(false);
    accion.reset();
  };
  return {
    refFormulario,
    abierto,
    canal,
    falta,
    accion,
    enviar,
    cerrar,
    abrir: () => {
      setAbierto(true);
    },
    elegir: (elegido: Canal) => {
      setCanal(elegido);
      setFalta(false);
    },
  };
}

/** El huésped puede retirar su permiso cuando quiera. Bloquea la ficha, así que se confirma. */
export function RetirarAutorizacion(propiedades: Parameters<typeof useRetiro>[0]) {
  const { refFormulario, abierto, canal, falta, accion, enviar, cerrar, abrir, elegir } =
    useRetiro(propiedades);
  return (
    <>
      <Boton variante="secundario" className="max-w-full py-2 whitespace-normal" onClick={abrir}>
        Registrar que la retira
      </Boton>
      <Dialogo
        abierto={abierto}
        alCerrar={cerrar}
        titulo="¿Retira su autorización?"
        descripcion="Su ficha queda bloqueada: nadie podrá usar sus datos hasta que autorice otra vez."
        acciones={
          <>
            <Boton variante="secundario" onClick={cerrar}>
              Cancelar
            </Boton>
            <Boton variante="peligro" cargando={accion.isPending} onClick={enviar}>
              Retirar autorización
            </Boton>
          </>
        }
      >
        <AvisoDeFallo resultado={accion.data} clave={accion.submittedAt} />
        <form
          ref={refFormulario}
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault();
            enviar();
          }}
        >
          <GrupoOpciones
            titulo="¿Cómo te lo pidió?"
            opciones={OPCIONES_CANAL}
            elegida={canal}
            error={falta ? 'Elige cómo te lo pidió.' : undefined}
            alElegir={elegir}
          />
        </form>
      </Dialogo>
    </>
  );
}
