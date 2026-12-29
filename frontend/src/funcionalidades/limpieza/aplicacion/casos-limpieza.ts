import { exito } from '@gesthor/dominio';

import type { CambioEstado, Respuesta } from '../dominio/estado-limpieza';
import type { Quien } from '../dominio/marcas';
import type { Reparto, RespuestaReparto } from '../dominio/reparto';
import { cambiosDe, type Plan } from '../dominio/sugerencia';
import { type ColaMarcas, crearColaMarcas } from './cola-marcas';
import { crearListaDelDia, type ListaDelDia } from './lista-del-dia';
import type { AlmacenLista } from './puertos/almacen-lista';
import type { AlmacenMarcas } from './puertos/almacen-marcas';
import type { Celular } from './puertos/celular';
import type { ServicioLimpieza } from './puertos/servicio-limpieza';
import type { ServicioReparto } from './puertos/servicio-reparto';

export interface CasosLimpieza extends Pick<ServicioLimpieza, 'consultar' | 'misTareas'> {
  readonly cambiar: (cambio: CambioEstado) => Respuesta<undefined>;
  /** Lo que marca quien limpia: primero al celular y de ahí a la API. */
  readonly cola: ColaMarcas;
  /** Lo último que se vio de su lista, para abrirla sin señal. */
  readonly lista: ListaDelDia;
  readonly celular: Celular;
  readonly consultarReparto: ServicioReparto['consultar'];
  /** Envía solo lo que cambió; si no cambió nada, no llama a la API. */
  readonly guardarReparto: (reparto: Reparto, plan: Plan) => RespuestaReparto<undefined>;
}

export interface EnElCelular {
  readonly marcas: AlmacenMarcas;
  readonly lista: AlmacenLista;
  readonly celular: Celular;
}

export const crearCasosLimpieza = (
  servicio: ServicioLimpieza,
  reparto: ServicioReparto,
  { marcas: almacen, lista, celular }: EnElCelular,
  esDeAhora: (quien: Quien) => boolean,
): CasosLimpieza => ({
  consultar: servicio.consultar,
  cambiar: ({ habitacionId, nuevo, antes }) => servicio.cambiar(habitacionId, nuevo, antes),
  misTareas: servicio.misTareas,
  cola: crearColaMarcas({
    almacen,
    mandar: servicio.marcarTarea,
    esDeAhora,
    ahora: () => Date.now(),
    nuevoId: () => crypto.randomUUID(),
  }),
  lista: crearListaDelDia(lista, () => new Date()),
  celular,
  consultarReparto: reparto.consultar,
  guardarReparto: async (visto, plan) => {
    const cambios = cambiosDe(visto, plan);
    return cambios.length === 0 ? exito(undefined) : reparto.guardar(visto.fecha, cambios);
  },
});
