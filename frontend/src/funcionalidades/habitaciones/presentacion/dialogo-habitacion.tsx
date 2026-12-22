import type { Resultado } from '@gesthor/dominio';
import { useRef, useState, type SyntheticEvent } from 'react';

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
  /** Ya no está en la lista. */
  readonly alEliminar: (hecho: string) => void;
}

/** Cambiar una habitación sin salir de la lista. Eliminar pide confirmación; desactivar se deshace igual. */
export function DialogoHabitacion(propiedades: PropiedadesDialogoHabitacion) {
  const [eliminando, setEliminando] = useState(false);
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
      pedirEliminar={() => {
        setEliminando(true);
      }}
    />
  );
}

function EditarHabitacion({
  sedeId,
  habitacion,
  inventario,
  alCerrar,
  alGuardar,
  pedirEliminar,
}: PropiedadesDialogoHabitacion & { readonly pedirEliminar: () => void }) {
  const casos = useCasosInventario();
  const refFormulario = useRef<HTMLFormElement>(null);
  const [datos, setDatos] = useState<DatosHabitacion>(habitacion);
  const guardar = useAccionInventario(sedeId, (d: DatosHabitacion) =>
    casos.editarHabitacion(habitacion, d),
  );
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    guardar.mutate(datos, {
      onSuccess: (r) => {
        if (r.ok) alGuardar(`Guardaste la habitación ${r.valor.numero}`);
        else enfocarPrimerError(refFormulario.current);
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
