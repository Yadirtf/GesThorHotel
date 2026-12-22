import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Dialogo } from '@/compartido/ui/dialogo';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';

import type { Canal } from '../dominio/huespedes';
import { AvisoDeFallo } from './aviso-error-huespedes';
import { useCasosHuespedes } from './contexto-huespedes';
import { OPCIONES_CANAL } from './pregunta-autorizacion';
import { useAccionHuesped } from './use-huespedes';

/** El huésped puede retirar su permiso cuando quiera. Bloquea la ficha, así que se confirma. */
export function RetirarAutorizacion({ huespedId }: { readonly huespedId: string }) {
  const casos = useCasosHuespedes();
  const [abierto, setAbierto] = useState(false);
  const [canal, setCanal] = useState<Canal | null>(null);
  const [falta, setFalta] = useState(false);
  const accion = useAccionHuesped((c: Canal) => casos.retirar(huespedId, c), huespedId);
  const cerrar = () => {
    setAbierto(false);
    setCanal(null);
    setFalta(false);
    accion.reset();
  };
  return (
    <>
      <Boton
        variante="secundario"
        onClick={() => {
          setAbierto(true);
        }}
      >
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
            <Boton
              variante="peligro"
              cargando={accion.isPending}
              onClick={() => {
                if (canal) accion.mutate(canal);
                else setFalta(true);
              }}
            >
              Retirar autorización
            </Boton>
          </>
        }
      >
        <AvisoDeFallo resultado={accion.data} clave={accion.submittedAt} />
        <GrupoOpciones
          titulo="¿Cómo te lo pidió?"
          opciones={OPCIONES_CANAL}
          elegida={canal}
          error={falta ? 'Elige cómo te lo pidió.' : undefined}
          alElegir={(elegido) => {
            setCanal(elegido);
            setFalta(false);
          }}
        />
      </Dialogo>
    </>
  );
}
