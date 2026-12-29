import type { Respuesta } from '../dominio/estado-limpieza';
import {
  deQuien,
  type Marca,
  porEnviar,
  type Quien,
  rechazar,
  RECHAZOS,
  type Rechazo,
} from '../dominio/marcas';
import type { EstadoCola, Fila } from './fila-marcas';

export interface Envio {
  readonly quien: Quien;
  /** Se corta si cambia la persona o la sede: lo que falta no sale con otra sesión. */
  readonly senal: AbortSignal;
  /** Antes de quitarla de la fila, para que la lista ya la muestre como quedó. */
  readonly alAplicar: (marca: Marca) => Promise<void>;
  /** Antes de contar lo que no se aplicó, para poder decir cómo quedó de verdad. */
  readonly alRechazar: () => Promise<void>;
}

/** Una con un problema propio no detiene a las demás; dos seguidas ya son el servicio. */
const FALLOS_MAXIMOS = 2;

/** Una por una y en orden, hasta que no quede ninguna o no haya cómo enviar. */
export const crearEnviarTodas =
  (
    { ver, fijar, aplicar, intentar, cargar }: Fila,
    mandar: (marca: Marca) => Respuesta<undefined>,
    esDeAhora: (quien: Quien) => boolean,
  ) =>
  async ({ quien, senal, alAplicar, alRechazar }: Envio): Promise<void> => {
    const sigue = () => !senal.aborted && esDeAhora(quien);
    await cargar();
    const conCorte = ver().corte !== null;
    const saltadas = new Set<string>();
    const rechazadas: { readonly marca: Marca; readonly rechazo: Rechazo }[] = [];
    let fallos = 0;
    let corte: EstadoCola['corte'] = null;
    while (corte !== 'sin-conexion' && fallos < FALLOS_MAXIMOS) {
      const marca = porEnviar(deQuien(ver().marcas, quien)).find(
        (m) => !saltadas.has(m.habitacionId),
      );
      if (!marca || !sigue()) break;
      const intentada = { ...marca, intentada: true };
      if (!(await intentar(intentada))) continue;
      // Mientras se guardaba pudo cambiar de sede: saldría con la otra.
      if (!sigue()) break;
      const r = await mandar(intentada);
      if (r.ok) {
        await alAplicar(intentada);
        await aplicar({ quitar: [intentada], poner: null });
        if (conCorte || marca.intentada) {
          const otras = ver().llegaron.filter((m) => m.habitacionId !== marca.habitacionId);
          fijar({ llegaron: [...otras, intentada] });
        }
        continue;
      }
      saltadas.add(marca.habitacionId);
      const rechazo = RECHAZOS[r.error.tipo];
      if (rechazo) {
        rechazadas.push({ marca: intentada, rechazo });
        continue;
      }
      fallos += 1;
      corte = r.error.tipo === 'sin-conexion' ? 'sin-conexion' : 'servicio';
    }
    if (rechazadas.length > 0 && !senal.aborted) await alRechazar();
    for (const { marca, rechazo } of rechazadas) {
      await aplicar(rechazar(ver().marcas, marca, rechazo));
    }
    if (!senal.aborted) fijar({ corte });
  };
