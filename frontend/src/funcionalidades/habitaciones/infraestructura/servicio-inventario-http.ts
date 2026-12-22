import type { ClienteHttp } from '@/compartido/infraestructura/http/cliente-http';
import type { ErrorHttp } from '@/compartido/infraestructura/http/error-http';
import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type { ServicioInventario } from '../aplicacion/puertos/servicio-inventario';
import type { ErrorInventario } from '../dominio/inventario';
import {
  esquemaAgregadas,
  esquemaHabitacion,
  esquemaInventario,
  esquemaPiso,
  esquemaSinCuerpo,
  esquemaTipo,
} from './esquemas-inventario';
import { traducirErrorInventario } from './traducir-error-inventario';

const convertir = async <T>(
  respuesta: Promise<Resultado<T, ErrorHttp>>,
): Promise<Resultado<T, ErrorInventario>> => {
  const r = await respuesta;
  return r.ok ? r : fallo(traducirErrorInventario(r.error));
};

const TIPO = '/api/v1/tipos-habitacion/{tipoId}';
const PISO = '/api/v1/pisos/{pisoId}';
const HABITACION = '/api/v1/habitaciones/{habitacionId}';

/** Adaptador HTTP del inventario. La sede la pone el cliente en cada petición. */
export function crearServicioInventarioHttp(cliente: ClienteHttp): ServicioInventario {
  const habitacion = (habitacionId: string) => ({ parametros: { habitacionId } });
  const piso = (pisoId: string) => ({ parametros: { pisoId } });
  const tipo = (tipoId: string) => ({ parametros: { tipoId } });
  return {
    consultar: () => convertir(cliente.obtener('/api/v1/habitaciones', esquemaInventario)),
    async agregar(lote) {
      const cuerpo = { ...lote, habitaciones: [...lote.habitaciones] };
      const r = await convertir(cliente.enviar('/api/v1/habitaciones', cuerpo, esquemaAgregadas));
      return r.ok ? exito(r.valor.habitaciones) : r;
    },
    editarHabitacion: (id, cambios) =>
      convertir(cliente.actualizar(HABITACION, cambios, esquemaHabitacion, habitacion(id))),
    cambiarEstado: (id, estado) =>
      convertir(
        cliente.enviar(
          `${HABITACION}/${estado === 'activa' ? 'reactivar' : 'desactivar'}`,
          undefined,
          esquemaSinCuerpo,
          habitacion(id),
        ),
      ),
    eliminarHabitacion: (id) => convertir(cliente.eliminar(HABITACION, habitacion(id))),
    renombrarPiso: (id, nombre) =>
      convertir(cliente.actualizar(PISO, { nombre }, esquemaPiso, piso(id))),
    eliminarPiso: (id) => convertir(cliente.eliminar(PISO, piso(id))),
    crearTipo: (nuevo) =>
      convertir(
        cliente.enviar(
          '/api/v1/tipos-habitacion',
          { ...nuevo, amenidades: [...nuevo.amenidades] },
          esquemaTipo,
        ),
      ),
    editarTipo(id, { amenidades, ...cambios }) {
      const cuerpo = { ...cambios, ...(amenidades ? { amenidades: [...amenidades] } : {}) };
      return convertir(cliente.actualizar(TIPO, cuerpo, esquemaTipo, tipo(id)));
    },
    eliminarTipo: (id) => convertir(cliente.eliminar(TIPO, tipo(id))),
  };
}
