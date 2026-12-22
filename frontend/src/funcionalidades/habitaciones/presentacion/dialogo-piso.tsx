import { useRef, useState, type SyntheticEvent } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { Dialogo } from '@/compartido/ui/dialogo';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type { Piso } from '../dominio/inventario';
import { AvisoDeFallo, errorDe } from './aviso-error-inventario';
import { useCasosInventario } from './contexto-inventario';
import { useAccionInventario } from './use-inventario';

export interface PropiedadesDialogoPiso {
  readonly sedeId: string;
  readonly piso: Piso;
  /** Algunas de sus habitaciones, para decir por qué no se puede eliminar. Vacío si no tiene. */
  readonly ocupadoPor: string;
  readonly alCerrar: () => void;
  readonly alGuardar: (hecho: string) => void;
  readonly alEliminar: (hecho: string) => void;
}

/** Cambiar el nombre de un piso o quitarlo si ya no tiene habitaciones (no se pierde nada: sin confirmación). */
export function DialogoPiso({
  sedeId,
  piso,
  ocupadoPor,
  alCerrar,
  alGuardar,
  alEliminar,
}: PropiedadesDialogoPiso) {
  const casos = useCasosInventario();
  const refFormulario = useRef<HTMLFormElement>(null);
  const [nombre, setNombre] = useState(piso.nombre);
  const guardar = useAccionInventario(sedeId, (n: string) => casos.renombrarPiso(piso, n));
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    guardar.mutate(nombre, {
      onSuccess: (r) => {
        if (r.ok) alGuardar(`Guardaste ${r.valor.nombre}`);
        else enfocarPrimerError(refFormulario.current);
      },
    });
  };
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={`Editar ${piso.nombre}`}>
      <AvisoDeFallo resultado={guardar.data} clave={guardar.submittedAt} conFormulario />
      <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-5">
        <Campo
          etiqueta="Nombre del piso"
          autoComplete="off"
          maxLength={40}
          value={nombre}
          error={errorDe(guardar.data, 'nombre')}
          onChange={(e) => {
            setNombre(e.target.value);
            guardar.reset();
          }}
        />
        <Boton type="submit" className="w-full" cargando={guardar.isPending}>
          {guardar.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Boton>
      </form>
      {ocupadoPor ? (
        <p className="border-t border-borde pt-4 text-detalle text-texto-suave">
          Para eliminar este piso, primero pasa a otro sus habitaciones ({ocupadoPor}).
        </p>
      ) : (
        <EliminarPiso sedeId={sedeId} piso={piso} alEliminar={alEliminar} />
      )}
    </Dialogo>
  );
}

function EliminarPiso({
  sedeId,
  piso,
  alEliminar,
}: Pick<PropiedadesDialogoPiso, 'sedeId' | 'piso' | 'alEliminar'>) {
  const casos = useCasosInventario();
  const eliminar = useAccionInventario(sedeId, () => casos.eliminarPiso(piso.pisoId));
  return (
    <div className="space-y-3 border-t border-borde pt-4">
      <AvisoDeFallo resultado={eliminar.data} clave={eliminar.submittedAt} />
      <Boton
        variante="fantasma"
        className="text-peligro-texto"
        cargando={eliminar.isPending}
        onClick={() => {
          eliminar.mutate(undefined, {
            onSuccess: (r) => {
              if (r.ok) alEliminar(`Eliminaste ${piso.nombre}`);
            },
          });
        }}
      >
        Eliminar piso
      </Boton>
    </div>
  );
}
