import {
  Dinero,
  diasEntre,
  type ErrorDominio,
  errorDominio,
  exito,
  fallo,
  type Fecha,
  type Resultado,
  sumarDias,
} from '@gesthor/dominio';
import { precioDe } from './politica-precios';
import { MAXIMO_NOCHES, type Tarifario, type Temporada } from './tarifario';

export interface PedidoEstadia {
  readonly tipoId: string;
  readonly entrada: Fecha;
  /** El día que se va: esa noche no se cobra. */
  readonly salida: Fecha;
}

export interface NocheConPrecio {
  readonly fecha: Fecha;
  readonly precio: Dinero;
  /** La temporada que puso el precio; null si es el precio base. */
  readonly temporadaId: string | null;
}

export interface Estadia {
  readonly noches: readonly NocheConPrecio[];
  readonly total: Dinero;
}

export interface ErrorEstadia extends ErrorDominio<
  'estadia.fechas_invalidas' | 'estadia.muy_larga' | 'estadia.sin_precio'
> {
  /** Las noches a las que les falta precio. */
  readonly sinPrecio?: readonly Fecha[];
}

/**
 * Cuánto vale una estadía, noche por noche (#71). En cada noche rige el precio de su temporada y, si la temporada no
 * cambia ese tipo o no hay temporada, el base. Si a una sola noche le falta precio no hay total: nunca se
 * cobra 0 ni un total a medias.
 */
export function calcularEstadia(
  { tipoId, entrada, salida }: PedidoEstadia,
  { base, temporadas }: Tarifario,
): Resultado<Estadia, ErrorEstadia> {
  const cuantas = diasEntre(entrada, salida);
  if (cuantas < 1) {
    return fallo(errorDominio('estadia.fechas_invalidas', 'La salida va después de la entrada'));
  }
  if (cuantas > MAXIMO_NOCHES) {
    return fallo(
      errorDominio('estadia.muy_larga', `Una estadía puede tener hasta ${MAXIMO_NOCHES} noches`),
    );
  }
  const normal = precioDe(tipoId, base);
  const noches: NocheConPrecio[] = [];
  const sinPrecio: Fecha[] = [];
  for (let i = 0; i < cuantas; i += 1) {
    const fecha = sumarDias(entrada, i);
    const temporada = temporadaDe(fecha, temporadas);
    const especial = temporada ? precioDe(tipoId, temporada.precios) : null;
    const precio = especial ?? normal;
    if (precio) {
      noches.push({
        fecha,
        precio,
        temporadaId: especial ? (temporada?.temporadaId ?? null) : null,
      });
    } else sinPrecio.push(fecha);
  }
  if (sinPrecio.length > 0) {
    const error = errorDominio('estadia.sin_precio', 'Falta el precio de alguna de esas noches');
    return fallo({ ...error, sinPrecio });
  }
  return exito({ noches, total: noches.reduce((t, n) => t.sumar(n.precio), Dinero.cero()) });
}

const temporadaDe = (fecha: Fecha, temporadas: readonly Temporada[]): Temporada | undefined =>
  temporadas.find((t) => t.desde <= fecha && fecha <= t.hasta);
