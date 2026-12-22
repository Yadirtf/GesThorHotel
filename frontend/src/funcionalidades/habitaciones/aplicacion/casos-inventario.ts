import { exito, fallo, type Resultado } from '@gesthor/dominio';

import type {
  DatosHabitacion,
  DatosTipo,
  ErrorInventario,
  Habitacion,
  Piso,
  TipoHabitacion,
} from '../dominio/inventario';
import { ERROR_NUMERO, leerNumero } from '../dominio/numeros';
import { cambiosDeTipo, validarTipo } from '../dominio/tipos';
import type { ServicioInventario } from './puertos/servicio-inventario';

type Respuesta<T> = Promise<Resultado<T, ErrorInventario>>;

export interface CasosInventario extends Pick<
  ServicioInventario,
  'consultar' | 'agregar' | 'cambiarEstado' | 'eliminarHabitacion' | 'eliminarPiso' | 'eliminarTipo'
> {
  /** Los de editar guardan solo lo que cambió; sin cambios no llaman a la API. */
  readonly editarHabitacion: (previa: Habitacion, datos: DatosHabitacion) => Respuesta<Habitacion>;
  readonly renombrarPiso: (previo: Piso, nombre: string) => Respuesta<Piso>;
  readonly editarTipo: (previo: TipoHabitacion, datos: DatosTipo) => Respuesta<TipoHabitacion>;
  readonly crearTipo: (tipo: TipoHabitacion) => Respuesta<TipoHabitacion>;
}

const enCampos = (campos: Readonly<Record<string, string>>) =>
  fallo<ErrorInventario>({ tipo: 'datos', campos });

/** La API decide; aquí solo se evita una llamada que de seguro fallará. */
export function crearCasosInventario(servicio: ServicioInventario): CasosInventario {
  return {
    ...servicio,
    async editarHabitacion(previa, datos) {
      const numero = leerNumero(datos.numero);
      if (numero === null) return enCampos({ numero: ERROR_NUMERO });
      const cambios = {
        ...(numero === previa.numero ? {} : { numero }),
        ...(datos.tipoId === previa.tipoId ? {} : { tipoId: datos.tipoId }),
        ...(datos.pisoId === previa.pisoId ? {} : { pisoId: datos.pisoId }),
      };
      if (Object.keys(cambios).length === 0) return exito(previa);
      return servicio.editarHabitacion(previa.habitacionId, cambios);
    },
    async renombrarPiso(previo, texto) {
      const nombre = texto.trim();
      if (nombre === '') return enCampos({ nombre: 'Escribe el nombre del piso.' });
      return nombre === previo.nombre
        ? exito(previo)
        : servicio.renombrarPiso(previo.pisoId, nombre);
    },
    async crearTipo({ tipoId, ...datos }) {
      const valido = validarTipo(datos);
      if (!valido.ok) return enCampos(valido.error);
      return servicio.crearTipo({ tipoId, ...valido.valor });
    },
    async editarTipo(previo, datos) {
      const valido = validarTipo(datos);
      if (!valido.ok) return enCampos(valido.error);
      const cambios = cambiosDeTipo(previo, valido.valor);
      if (Object.keys(cambios).length === 0) return exito(previo);
      return servicio.editarTipo(previo.tipoId, cambios);
    },
  };
}
