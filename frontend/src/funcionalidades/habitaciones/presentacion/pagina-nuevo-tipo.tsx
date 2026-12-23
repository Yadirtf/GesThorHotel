import { useState, type ReactNode } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';

import type { TipoHabitacion } from '../dominio/inventario';
import { useCasosInventario } from './contexto-inventario';
import { FormularioTipo } from './formulario-tipo';

export interface PropiedadesPaginaNuevoTipo {
  readonly sedeId: string;
  /** Es el paso 1 de agregar habitaciones: al guardar sigue el paso 2. */
  readonly comoPaso?: boolean;
  /** El que venía escrito en un Excel. */
  readonly nombreInicial?: string;
  readonly enlaceVolver: ReactNode;
  readonly alCrear: (tipo: TipoHabitacion) => void;
  readonly alPendiente?: (pendiente: boolean) => void;
}

/** Crear un tipo. El id se genera una vez: tocar el botón dos veces no crea dos. */
export function PaginaNuevoTipo({
  sedeId,
  comoPaso = false,
  nombreInicial = '',
  enlaceVolver,
  alCrear,
  alPendiente,
}: PropiedadesPaginaNuevoTipo) {
  const casos = useCasosInventario();
  const [tipoId] = useState(() => crypto.randomUUID());
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo={comoPaso ? 'Paso 1 de 2' : 'Habitaciones'}
        titulo={comoPaso ? '¿Cómo es la habitación?' : 'Crear un tipo de habitación'}
        descripcion="Las habitaciones iguales comparten un tipo: lo describes una vez y sirve para todas."
      />
      <FormularioTipo
        sedeId={sedeId}
        previo={null}
        nombreInicial={nombreInicial}
        textoBoton={comoPaso ? 'Guardar y seguir' : 'Crear tipo'}
        guardar={(datos) => casos.crearTipo({ tipoId, ...datos })}
        alGuardar={alCrear}
        alPendiente={alPendiente}
      />
    </>
  );
}
