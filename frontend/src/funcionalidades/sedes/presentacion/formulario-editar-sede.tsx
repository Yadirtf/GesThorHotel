import { useRef, type SyntheticEvent } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Sede } from '../dominio/sede';
import { cambiosDe } from '../dominio/validar-sede';
import { AvisoDeResultado } from './aviso-error-sedes';
import { CamposDeSede } from './campos-sede';
import { useCasosSedes } from './contexto-sedes';
import { useCamposSede } from './use-campos-sede';
import { useAccionSedes } from './use-sedes';

/** Editar nombre, municipio y RNT. Guarda solo lo que cambió; si nada cambió, lo dice sin ir a la red. */
export function FormularioEditarSede({ sede }: { readonly sede: Sede }) {
  const casos = useCasosSedes();
  const refFormulario = useRef<HTMLFormElement>(null);
  const campos = useCamposSede(sede);
  const guardar = useAccionSedes((datos: typeof campos.datos) => casos.editar(sede, datos));
  const sinCambios =
    Object.keys(cambiosDe(sede, { ...campos.datos, nombre: campos.datos.nombre.trim() })).length ===
    0;
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    guardar.mutate(campos.datos, {
      onSuccess: (r) => {
        if (r.ok) {
          campos.reiniciar(r.valor);
          return;
        }
        if (r.error.tipo !== 'datos') return;
        campos.setErrores(r.error.campos);
        enfocarPrimerError(refFormulario.current);
      },
    });
  };
  const resultado = guardar.data;
  return (
    <Tarjeta aria-labelledby="titulo-datos-sede" className="space-y-4">
      <h2 id="titulo-datos-sede" className="font-titulo text-subtitulo font-semibold">
        Datos de la sede
      </h2>
      {sede.municipio ? null : (
        <Aviso tono="advertencia" titulo="Falta el municipio de esta sede">
          <p>
            Elige el departamento y la ciudad aquí abajo y toca «Guardar cambios». Lo pedirán las
            facturas y los reportes de turismo.
          </p>
        </Aviso>
      )}
      <AvisoDeResultado
        resultado={resultado}
        clave={guardar.submittedAt}
        exito="Cambios guardados"
        conFormulario
      />
      <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-6">
        <CamposDeSede campos={campos} />
        <Boton
          type="submit"
          className="w-full sm:w-auto"
          cargando={guardar.isPending}
          disabled={sinCambios && !guardar.isPending}
        >
          {guardar.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Boton>
        {sinCambios && !resultado?.ok ? (
          <p className="text-texto-suave">No hay cambios por guardar.</p>
        ) : null}
      </form>
    </Tarjeta>
  );
}
