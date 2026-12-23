/** Un evento de Wompi, con lo necesario para comprobar su firma (docs.wompi.co, «Eventos»). */
export interface EventoWompi {
  readonly tipo: string;
  readonly datos: unknown;
  /** Rutas dentro de `data` cuyos valores se firman, en ese orden. Cambian de un evento a otro. */
  readonly propiedades: readonly string[];
  /** SHA-256 en hexadecimal y minúsculas. */
  readonly checksum: string;
  readonly marcaDeTiempo: number;
}

const MAXIMO_PROPIEDADES = 20;
const MAXIMO_VALOR = 255;
const CHECKSUM = /^[0-9a-f]{64}$/;
const TRANSACCION = /^[\w-]{1,64}$/;
/** Sin ellas la firma no diría de qué transacción habla. */
const OBLIGATORIAS = ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'];

/** null si no tiene la forma de un evento de Wompi. */
export function leerEvento(texto: string): EventoWompi | null {
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return null;
  }
  const tipo = campo(cuerpo, 'event');
  const marcaDeTiempo = campo(cuerpo, 'timestamp');
  const checksum = campo(campo(cuerpo, 'signature'), 'checksum');
  const propiedades = campo(campo(cuerpo, 'signature'), 'properties');
  if (typeof tipo !== 'string' || tipo.length > 60) return null;
  if (typeof marcaDeTiempo !== 'number' || !Number.isSafeInteger(marcaDeTiempo)) return null;
  if (typeof checksum !== 'string' || !CHECKSUM.test(checksum.toLowerCase())) return null;
  if (!Array.isArray(propiedades) || propiedades.length > MAXIMO_PROPIEDADES) return null;
  if (!propiedades.every((p): p is string => typeof p === 'string' && p.length <= 100)) return null;
  return {
    tipo,
    datos: campo(cuerpo, 'data'),
    propiedades,
    checksum: checksum.toLowerCase(),
    marcaDeTiempo,
  };
}

/** Lo que Wompi firma, sin el secreto del final: los valores señalados y la marca de tiempo. null si falta alguno. */
export function textoFirmado({ datos, propiedades, marcaDeTiempo }: EventoWompi): string | null {
  let texto = '';
  for (const propiedad of propiedades) {
    const valor = propiedad.split('.').reduce(campo, datos);
    if (typeof valor === 'string' && valor.length <= MAXIMO_VALOR) texto += valor;
    else if (typeof valor === 'number' && Number.isSafeInteger(valor)) texto += valor.toString();
    else return null;
  }
  return propiedades.length > 0 ? `${texto}${marcaDeTiempo}` : null;
}

export const esDeTransaccion = ({ tipo }: EventoWompi): boolean => tipo === 'transaction.updated';

/** La transacción que cambió. null si la firma no la cubre. */
export function transaccionDe({ datos, propiedades }: EventoWompi): string | null {
  if (!OBLIGATORIAS.every((p) => propiedades.includes(p))) return null;
  const id = campo(campo(datos, 'transaction'), 'id');
  return typeof id === 'string' && TRANSACCION.test(id) ? id : null;
}

/** Solo campos propios: `__proto__` y parecidos no existen. */
function campo(valor: unknown, nombre: string): unknown {
  return typeof valor === 'object' && valor !== null && Object.hasOwn(valor, nombre)
    ? (valor as Record<string, unknown>)[nombre]
    : undefined;
}
