import type { Resultado } from '@gesthor/dominio';
import { type Dispatch, type SetStateAction, type SyntheticEvent, useRef, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { Dialogo } from '@/compartido/ui/dialogo';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';

import type {
  DatosHabitacion,
  ErrorInventario,
  Habitacion,
  Inventario,
} from '../dominio/inventario';
import { AvisoDeFallo, errorDe } from './aviso-error-inventario';
import { ConfirmarEliminar, EstadoHabitacion } from './estado-habitacion';
import { useCasosInventario } from './contexto-inventario';
import { useAccionInventario } from './use-inventario';

export interface PropiedadesDialogoHabitacion {
  readonly sedeId: string;
  readonly habitacion: Habitacion;
  readonly inventario: Inventario;
  readonly alCerrar: () => void;
  /** Guardada o con otro estado: sigue en la lista. */
  readonly alGuardar: (hecho: string) => void;
  /** Ya no está donde estaba: se eliminó o pasó a otro piso. El foco no puede volver a su ficha. */
  readonly alQuitar: (hecho: string) => void;
}

/** Cambiar una habitación sin salir de la lista. Eliminar pide confirmación; desactivar se deshace igual. */
export function DialogoHabitacion(propiedades: PropiedadesDialogoHabitacion) {
  const [eliminando, setEliminando] = useState(false);
  // Aquí y no en el formulario: cancelar la eliminación no pierde lo editado.
  const [datos, setDatos] = useState<DatosHabitacion>(propiedades.habitacion);
  return eliminando ? (
    <ConfirmarEliminar
      {...propiedades}
      alCancelar={() => {
        setEliminando(false);
      }}
    />
  ) : (
    <EditarHabitacion
      {...propiedades}
      datos={datos}
      setDatos={setDatos}
      pedirEliminar={() => {
        setEliminando(true);
      }}
    />
  );
}

function textoMovida({ numero, pisoId }: Habitacion, pisos: Inventario['pisos']): string {
  const piso = pisos.find((p) => p.pisoId === pisoId);
  return `La habitación ${numero} quedó ${piso ? `en ${piso.nombre}` : 'sin piso'}`;
}

function EditarHabitacion({
  sedeId,
  habitacion,
  inventario,
  alCerrar,
  alGuardar,
  alQuitar,
  pedirEliminar,
  datos,
  setDatos,
}: PropiedadesDialogoHabitacion & {
  readonly pedirEliminar: () => void;
  readonly datos: DatosHabitacion;
  readonly setDatos: Dispatch<SetStateAction<DatosHabitacion>>;
}) {
  const casos = useCasosInventario();
  const refFormulario = useRef<HTMLFormElement>(null);
  const guardar = useAccionInventario(sedeId, (d: DatosHabitacion) =>
    casos.editarHabitacion(habitacion, d),
  );
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    guardar.mutate(datos, {
      onSuccess: (r) => {
        if (!r.ok) enfocarPrimerError(refFormulario.current);
        else if (r.valor.pisoId === habitacion.pisoId) {
          alGuardar(`Guardaste la habitación ${r.valor.numero}`);
        } else {
          alQuitar(textoMovida(r.valor, inventario.pisos));
        }
      },
    });
  };
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo={`Habitación ${habitacion.numero}`}>
      <AvisoDeFallo resultado={guardar.data} clave={guardar.submittedAt} conFormulario />
      <form ref={refFormulario} noValidate onSubmit={enviar} className="space-y-5">
        <CamposHabitacion
          datos={datos}
          inventario={inventario}
          resultado={guardar.data}
          alCambiar={(cambios) => {
            setDatos((previos) => ({ ...previos, ...cambios }));
            guardar.reset();
          }}
        />
        <Boton type="submit" className="w-full" cargando={guardar.isPending}>
          {guardar.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Boton>
      </form>
      <EstadoHabitacion
        sedeId={sedeId}
        habitacion={habitacion}
        alGuardar={alGuardar}
        pedirEliminar={pedirEliminar}
      />
    </Dialogo>
  );
}

function CamposHabitacion({
  datos,
  inventario,
  resultado,
  alCambiar,
}: {
  readonly datos: DatosHabitacion;
  readonly inventario: Inventario;
  readonly resultado: Resultado<unknown, ErrorInventario> | undefined;
  readonly alCambiar: (cambios: Partial<DatosHabitacion>) => void;
}) {
  return (
    <>
      <Campo
        etiqueta="Número"
        autoComplete="off"
        autoCapitalize="characters"
        maxLength={20}
        value={datos.numero}
        error={errorDe(resultado, 'numero')}
        onChange={(e) => {
          alCambiar({ numero: e.target.value });
        }}
      />
      <CampoSeleccion
        etiqueta="Tipo"
        indicacion="Elige el tipo"
        opciones={inventario.tipos.map((t) => ({ valor: t.tipoId, texto: t.nombre }))}
        value={datos.tipoId}
        error={errorDe(resultado, 'tipoId')}
        onChange={(e) => {
          if (e.target.value) alCambiar({ tipoId: e.target.value });
        }}
      />
      {inventario.pisos.length > 0 ? (
        <CampoSeleccion
          etiqueta="Piso"
          indicacion="Sin piso"
          opciones={inventario.pisos.map((p) => ({ valor: p.pisoId, texto: p.nombre }))}
          value={datos.pisoId ?? ''}
          error={errorDe(resultado, 'pisoId')}
          onChange={(e) => {
            alCambiar({ pisoId: e.target.value || null });
          }}
        />
      ) : null}
    </>
  );
}
