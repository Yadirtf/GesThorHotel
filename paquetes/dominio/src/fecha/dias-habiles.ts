import { diasEntre, type Fecha, leerFecha, sumarDias } from './fecha.js';

/** Se celebran el día que caen (mes-día). */
const FIJOS = ['01-01', '05-01', '07-20', '08-07', '12-08', '12-25'] as const;
/** Pasan al lunes siguiente si no caen en lunes (Ley 51 de 1983). El 9 de julio, desde 2026 por ley de junio de ese año. */
const AL_LUNES = ['01-06', '03-19', '06-29', '08-15', '10-12', '11-01', '11-11'] as const;
const CHIQUINQUIRA = { fecha: '07-09', desde: 2026 } as const;
/** Días desde el domingo de Pascua: jueves y viernes santo, y Ascensión, Corpus y Sagrado Corazón ya en lunes. */
const DESDE_PASCUA = [-3, -2, 43, 64, 71] as const;

/** 0 es domingo. */
const diaDeLaSemana = (fecha: Fecha): number => new Date(`${fecha}T00:00:00Z`).getUTCDay();
const alLunes = (fecha: Fecha): Fecha => sumarDias(fecha, (8 - diaDeLaSemana(fecha)) % 7);

/** Domingo de Pascua en el calendario gregoriano (algoritmo de Meeus, Jones y Butcher). */
function pascua(anio: number): Fecha {
  const a = anio % 19;
  const siglo = Math.floor(anio / 100);
  const resto = anio % 100;
  const correccion = Math.floor((siglo - Math.floor((siglo + 8) / 25) + 1) / 3);
  const h = (19 * a + siglo - Math.floor(siglo / 4) - correccion + 15) % 30;
  const l = (32 + 2 * (siglo % 4) + 2 * Math.floor(resto / 4) - h - (resto % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  return sumarDias(enAnio(anio, '03-01'), h + l - 7 * m + 21);
}

function enAnio(anio: number, mesDia: string): Fecha {
  const fecha = leerFecha(`${String(anio).padStart(4, '0')}-${mesDia}`);
  if (!fecha) throw new RangeError('El año no está en el calendario');
  return fecha;
}

/** Si ese día es festivo en Colombia. */
export function esFestivo(fecha: Fecha): boolean {
  const anio = Number(fecha.slice(0, 4));
  if ((FIJOS as readonly string[]).includes(fecha.slice(5))) return true;
  const trasladados: readonly string[] =
    anio >= CHIQUINQUIRA.desde ? [...AL_LUNES, CHIQUINQUIRA.fecha] : AL_LUNES;
  if (trasladados.some((mesDia) => alLunes(enAnio(anio, mesDia)) === fecha)) return true;
  return (DESDE_PASCUA as readonly number[]).includes(diasEntre(pascua(anio), fecha));
}

/** De lunes a viernes y sin festivos. */
const esHabil = (fecha: Fecha): boolean => {
  const dia = diaDeLaSemana(fecha);
  return dia !== 0 && dia !== 6 && !esFestivo(fecha);
};

/** El día en que se cumplen `cuantos` días hábiles, contados desde el siguiente a `desde`. */
export function sumarDiasHabiles(desde: Fecha, cuantos: number): Fecha {
  let fecha = desde;
  for (let faltan = cuantos; faltan > 0;) {
    fecha = sumarDias(fecha, 1);
    if (esHabil(fecha)) faltan -= 1;
  }
  return fecha;
}
