import type { Marca, Quien } from './marcas';
import type { MisTareas } from './reparto';

/** La lista de hoy de quien limpia, para abrirla sin señal (#104). No dice quién durmió ni quién sale. */
export interface ListaGuardada extends Quien {
  /** Con qué correo o usuario se entró: dice de quién es antes de saber a qué sedes entra. */
  readonly cuenta: string;
  readonly sede: string;
  /** Cuándo se leyó, en milisegundos. */
  readonly leidaEn: number;
  readonly datos: MisTareas;
}

export const paraGuardar = ({ datos, ...resto }: ListaGuardada): ListaGuardada => ({
  ...resto,
  datos: {
    ...datos,
    tareas: datos.tareas.map((t) => ({ ...t, situacion: null, yaSalio: false })),
  },
});

/** Como quedó en la API al llegar la marca: la siguiente se apoya en ese cambio. */
export const conMarca = (
  { datos, ...resto }: ListaGuardada,
  { id, habitacionId, nuevo }: Marca,
): ListaGuardada => ({
  ...resto,
  datos: {
    ...datos,
    tareas: datos.tareas.map((t) =>
      t.habitacionId === habitacionId ? { ...t, estado: nuevo, cambioId: id } : t,
    ),
  },
});

export const esDe = (lista: ListaGuardada, quien: Quien | null): boolean =>
  lista.miembroId === quien?.miembroId && lista.sedeId === quien.sedeId;
