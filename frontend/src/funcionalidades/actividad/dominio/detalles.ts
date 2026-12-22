import { Dinero, type Fecha, formatearDinero, leerFecha } from '@gesthor/dominio';

import { textoDia, textoHora } from '@/compartido/dominio/textos-tiempo';

import type { Cambio, Movimiento } from './actividad';

const NOMBRE_CAMPO: Readonly<Record<string, string>> = {
  nombre: 'el nombre',
  numero: 'el número',
  tipoId: 'el tipo',
  pisoId: 'el piso',
  capacidad: 'cuántas personas caben',
  camas: 'las camas',
  amenidades: 'lo que incluye',
  municipioCodigo: 'la ciudad',
  rnt: 'el RNT',
  nombres: 'el nombre',
  apellidos: 'los apellidos',
  telefono: 'el celular',
  documento: 'el documento',
};

const pesos = (texto: string): string => {
  const monto = Dinero.deTexto(texto);
  return monto.ok ? formatearDinero(monto.valor).replace(/\s/g, '\u00a0') : texto;
};
const dia =
  (hoy: Fecha) =>
  (texto: string): string => {
    const fecha = leerFecha(texto);
    return fecha ? textoDia(fecha, hoy) : texto;
  };
const siNo = (texto: string): string => (texto === 'true' ? 'sí' : 'no');
const cancelacion = (dias: string): string =>
  dias === '0' ? 'el mismo día' : dias === '1' ? '1 día antes' : `${dias} días antes`;
const personas = (n: string): string => (n === '1' ? '1 persona' : `${n} personas`);

type Mostrar = (valor: string) => string;
/** Cómo se llama cada dato, cómo se lee su valor y qué significa que no haya. */
const LECTURA: Readonly<
  Record<Cambio['campo'], readonly [nombre: string, (hoy: Fecha) => Mostrar, nada: string]>
> = {
  precio: ['Precio', () => pesos, 'sin precio'],
  precioUnaPersona: ['Una sola persona', () => pesos, 'el mismo precio'],
  precioAdicional: ['Persona adicional', () => pesos, 'sin costo'],
  personasIncluidas: ['El precio cubre a', () => personas, 'todas'],
  nombre: ['Nombre', () => (v) => v, 'sin nombre'],
  desde: ['Primera noche', dia, 'sin fecha'],
  hasta: ['Última noche', dia, 'sin fecha'],
  horaEntrada: ['Check-in', () => textoHora, 'sin hora'],
  horaSalida: ['Check-out', () => textoHora, 'sin hora'],
  diasCancelacionGratis: ['Cancelación gratis', () => cancelacion, 'siempre'],
  recibeNinos: ['Niños', () => siNo, 'sin decir'],
  recibeMascotas: ['Mascotas', () => siNo, 'sin decir'],
};

const mayuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Una línea por dato: «Matrimonial: de $ 180.000 a $ 200.000». */
function lineaDe({ campo, de, antes, despues }: Cambio, hoy: Fecha, alcance: Alcance): string {
  const [nombre, leer, nada] = LECTURA[campo];
  const mostrar = (valor: string | null) => (valor === null ? nada : leer(hoy)(valor));
  const que = [de, campo === 'precio' ? null : nombre].filter(Boolean).join(', ');
  if (alcance === 'todo-nuevo') return `${que}: ${mostrar(despues)}`;
  if (alcance === 'todo-quitado') return `${que}: ${mostrar(antes)}`;
  const paso = `de ${mostrar(antes)} a ${mostrar(despues)}`;
  return que ? `${que}: ${paso}` : mayuscula(paso);
}

/** Lo que se crea o se elimina entero no tiene un antes y un después: se dice cómo era. */
type Alcance = 'cambio' | 'todo-nuevo' | 'todo-quitado';

function alcanceDe(cambios: readonly Cambio[]): Alcance {
  const fechas = cambios.filter((c) => c.campo === 'desde' || c.campo === 'hasta');
  if (fechas.some((c) => c.antes === null)) return 'todo-nuevo';
  return fechas.some((c) => c.despues === null) ? 'todo-quitado' : 'cambio';
}

/** Con un solo tipo, la frase ya dijo cuál es: repetirlo en cada línea estorba. */
function sinRepetirTipo({ tipo, detalle: { cambios } }: Movimiento): readonly Cambio[] {
  const unico = new Set(cambios.map(({ de }) => de)).size === 1;
  return tipo === 'tarifas.base-cambiada' && unico
    ? cambios.map((cambio) => ({ ...cambio, de: null }))
    : cambios;
}

export function detallesDe(movimiento: Movimiento, hoy: Fecha): readonly string[] {
  const { campos, cambios } = movimiento.detalle;
  const alcance = alcanceDe(cambios);
  const nombrados = campos.flatMap((campo) => NOMBRE_CAMPO[campo] ?? []);
  return [
    ...(nombrados.length > 0 ? [`Cambió ${new Intl.ListFormat('es-CO').format(nombrados)}`] : []),
    ...sinRepetirTipo(movimiento).map((cambio) => lineaDe(cambio, hoy, alcance)),
  ];
}
