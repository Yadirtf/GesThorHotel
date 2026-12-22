import { Boton } from '@/compartido/ui/boton';
import { DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';

import type { Habitacion } from '../dominio/inventario';
import { AvisoDeFallo } from './aviso-error-inventario';
import { useCasosInventario } from './contexto-inventario';
import { useAccionInventario } from './use-inventario';

/** Sacarla del inventario o devolverla, y el camino a eliminarla. */
export function EstadoHabitacion({
  sedeId,
  habitacion,
  alGuardar,
  pedirEliminar,
}: {
  readonly sedeId: string;
  readonly habitacion: Habitacion;
  readonly alGuardar: (hecho: string) => void;
  readonly pedirEliminar: () => void;
}) {
  const casos = useCasosInventario();
  const activa = habitacion.estado === 'activa';
  const cambiar = useAccionInventario(sedeId, () =>
    casos.cambiarEstado(habitacion.habitacionId, activa ? 'inactiva' : 'activa'),
  );
  return (
    <div className="space-y-3 border-t border-borde pt-4">
      <AvisoDeFallo resultado={cambiar.data} clave={cambiar.submittedAt} />
      <p className="text-detalle text-texto-suave">
        {activa
          ? '¿No la vas a vender por un buen tiempo? Desactívala: sale del inventario y conserva sus datos.'
          : 'Está inactiva: no se vende. Reactívala cuando vuelva a estar disponible.'}
      </p>
      <div className="flex flex-wrap gap-3">
        <Boton
          variante="secundario"
          cargando={cambiar.isPending}
          onClick={() => {
            cambiar.mutate(undefined, {
              onSuccess: (r) => {
                if (!r.ok) return;
                alGuardar(
                  `La habitación ${habitacion.numero} ${activa ? 'quedó inactiva' : 'está activa otra vez'}`,
                );
              },
            });
          }}
        >
          {activa ? 'Desactivar' : 'Reactivar'}
        </Boton>
        <Boton variante="fantasma" className="text-peligro-texto" onClick={pedirEliminar}>
          Eliminar
        </Boton>
      </div>
    </div>
  );
}

export function ConfirmarEliminar({
  sedeId,
  habitacion: { habitacionId, numero },
  alEliminar,
  alCancelar,
}: {
  readonly sedeId: string;
  readonly habitacion: Habitacion;
  readonly alEliminar: (hecho: string) => void;
  readonly alCancelar: () => void;
}) {
  const casos = useCasosInventario();
  const eliminar = useAccionInventario(sedeId, () => casos.eliminarHabitacion(habitacionId));
  return (
    <DialogoConfirmar
      confirmacion={{
        titulo: `¿Eliminar la habitación ${numero}?`,
        descripcion:
          'Hazlo solo si la creaste por error: no se puede deshacer. Si ya no la vendes, mejor desactívala.',
        boton: 'Eliminar habitación',
        variante: 'peligro',
      }}
      cargando={eliminar.isPending}
      alCancelar={alCancelar}
      alConfirmar={() => {
        eliminar.mutate(undefined, {
          onSuccess: (r) => {
            if (r.ok) alEliminar(`Eliminaste la habitación ${numero}`);
          },
        });
      }}
    >
      <AvisoDeFallo resultado={eliminar.data} clave={eliminar.submittedAt} />
    </DialogoConfirmar>
  );
}
