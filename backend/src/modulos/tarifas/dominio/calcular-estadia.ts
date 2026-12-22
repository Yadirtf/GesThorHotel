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
import { precioPara } from './precio-por-personas';
import { MAXIMO_NOCHES, type Tarifario, type Temporada } from './tarifario';

export interface PedidoEstadia {
  readonly tipoId: string;
  /** Todas las que se hospedan en la habitación. */
  readonly personas: number;
  /** Cuántas caben en el tipo: lo sabe el inventario y lo pasa quien llama, nunca el cliente. */
  readonly capacidad: number;
  readonly entrada: Fecha;
  /** El día que se va: esa noche no se cobra. */
  readonly salida: Fecha;
}

export interface NocheConPrecio {
  readonly fecha: Fecha;
  /** Lo de toda la habitación esa noche, para las personas pedidas. */
  readonly precio: Dinero;
  /** La temporada que puso el precio; null si es el precio base. */
  readonly temporadaId: string | null;
}

export interface Estadia {
  readonly noches: readonly NocheConPrecio[];
  readonly total: Dinero;
}

export interface ErrorEstadia extends ErrorDominio<
  | 'estadia.fechas_invalidas'
  | 'estadia.muy_larga'
  | 'estadia.personas_invalidas'
  | 'estadia.no_caben'
  | 'estadia.sin_precio'
> {
  /** Las noches a las que les falta precio. */
  readonly sinPrecio?: readonly Fecha[];
}

/**
 * Cuánto vale una estadía, noche por noche (#71). En cada noche rige el precio de su temporada y, si la temporada no
 * cambia ese tipo o no hay temporada, el base; cada uno con su propia regla por personas (#194). Si a una sola noche le
 * falta precio no hay total: nunca se cobra 0 ni un total a medias.
 */
export function calcularEstadia(
  { tipoId, personas, capacidad, entrada, salida }: PedidoEstadia,
  { base, temporadas }: Tarifario,
): Resultado<Estadia, ErrorEstadia> {
  const personasMal = comprobarPersonas(personas, capacidad);
  if (personasMal) return fallo(personasMal);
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
        precio: precioPara(personas, precio),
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

function comprobarPersonas(personas: number, capacidad: number): ErrorEstadia | null {
  // Con NaN todas las comparaciones dan falso y se saltaría el tope: es un error de programación.
  if (!Number.isInteger(capacidad) || capacidad < 1) throw new RangeError('Capacidad inválida');
  if (!Number.isInteger(personas) || personas < 1) {
    return errorDominio(
      'estadia.personas_invalidas',
      'Escribe cuántas personas se hospedan, al menos una',
    );
  }
  if (personas <= capacidad) return null;
  const tope = capacidad === 1 ? 'una persona' : `${capacidad} personas`;
  return errorDominio('estadia.no_caben', `En este tipo de habitación caben hasta ${tope}`);
}

const temporadaDe = (fecha: Fecha, temporadas: readonly Temporada[]): Temporada | undefined =>
  temporadas.find((t) => t.desde <= fecha && fecha <= t.hasta);
