import { useState, type ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { DialogoConfirmar, type Confirmacion } from '@/compartido/ui/dialogo-confirmar';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Inventario, TipoHabitacion } from '../dominio/inventario';
import { AvisoDeFallo } from './aviso-error-inventario';
import { ConInventario } from './con-inventario';
import { useCasosInventario } from './contexto-inventario';
import { FormularioTipo } from './formulario-tipo';
import { textoHabitaciones } from './textos-inventario';
import { useAccionInventario } from './use-inventario';

export interface PropiedadesPaginaTipo {
  readonly sedeId: string;
  readonly tipoId: string;
  readonly enlaceVolver: ReactNode;
  /** La ruta vuelve a las habitaciones con lo que se hizo. */
  readonly alTerminar: (hecho: string) => void;
}

/** Cambiar un tipo: vale para todas sus habitaciones. */
export function PaginaTipo(propiedades: PropiedadesPaginaTipo) {
  return (
    <ConInventario
      sedeId={propiedades.sedeId}
      titulo="Tipo de habitación"
      enlaceVolver={propiedades.enlaceVolver}
    >
      {(inventario) => <Contenido {...propiedades} inventario={inventario} />}
    </ConInventario>
  );
}

function Contenido({
  sedeId,
  tipoId,
  enlaceVolver,
  alTerminar,
  inventario,
}: PropiedadesPaginaTipo & { readonly inventario: Inventario }) {
  const casos = useCasosInventario();
  // El tipo con el que se abrió: al eliminarlo, la pantalla no dice «no existe» justo antes de volver.
  const [tipo] = useState(() => inventario.tipos.find((t) => t.tipoId === tipoId));
  if (!tipo) {
    return (
      <EstadoVacio
        nivel={1}
        icono="cama"
        titulo="Ese tipo no existe en esta sede"
        descripcion="Vuelve a la lista de habitaciones."
        accion={enlaceVolver}
      />
    );
  }
  const usos = inventario.habitaciones.filter((h) => h.tipoId === tipoId).length;
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo="Tipo de habitación"
        titulo={tipo.nombre}
        descripcion={
          usos > 0
            ? `Lo que cambies vale para ${usos === 1 ? 'su habitación' : `sus ${textoHabitaciones(usos)}`}.`
            : 'Todavía no hay habitaciones de este tipo.'
        }
      />
      <FormularioTipo
        sedeId={sedeId}
        previo={tipo}
        textoBoton="Guardar cambios"
        guardar={(datos) => casos.editarTipo(tipo, datos)}
        alGuardar={(t) => {
          alTerminar(`Guardaste el tipo ${t.nombre}`);
        }}
      />
      <EliminarTipo sedeId={sedeId} tipo={tipo} usos={usos} alTerminar={alTerminar} />
    </>
  );
}

function EliminarTipo({
  sedeId,
  tipo: { tipoId, nombre },
  usos,
  alTerminar,
}: {
  readonly sedeId: string;
  readonly tipo: TipoHabitacion;
  readonly usos: number;
  readonly alTerminar: (hecho: string) => void;
}) {
  const casos = useCasosInventario();
  const [abierta, setAbierta] = useState<Confirmacion | null>(null);
  const eliminar = useAccionInventario(sedeId, () => casos.eliminarTipo(tipoId));
  const cerrar = () => {
    setAbierta(null);
  };
  return (
    <Tarjeta aria-labelledby="titulo-eliminar-tipo" className="space-y-3">
      <h2 id="titulo-eliminar-tipo" className="font-titulo text-subtitulo font-semibold">
        Eliminar este tipo
      </h2>
      <AvisoDeFallo resultado={eliminar.data} clave={eliminar.submittedAt} />
      {usos > 0 ? (
        <p className="text-texto-suave">
          Lo {usos === 1 ? 'usa' : 'usan'} {textoHabitaciones(usos)}. Cámbialas de tipo para poder
          eliminarlo.
        </p>
      ) : (
        <Boton
          variante="secundario"
          className="text-peligro-texto"
          onClick={() => {
            setAbierta({
              titulo: `¿Eliminar el tipo ${nombre}?`,
              descripcion: 'No lo usa ninguna habitación. No se puede deshacer.',
              boton: 'Eliminar tipo',
              variante: 'peligro',
            });
          }}
        >
          Eliminar tipo
        </Boton>
      )}
      <DialogoConfirmar
        confirmacion={abierta}
        cargando={eliminar.isPending}
        alCancelar={cerrar}
        alConfirmar={() => {
          eliminar.mutate(undefined, {
            onSuccess: (r) => {
              cerrar();
              if (r.ok) alTerminar(`Eliminaste el tipo ${nombre}`);
            },
          });
        }}
      />
    </Tarjeta>
  );
}
