import { Dinero, type Fecha, formatearDinero, leerFecha } from '@gesthor/dominio';

import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { textoDia, textoHora } from '@/compartido/dominio/textos-tiempo';

import type { Cambio, Movimiento } from './actividad';
import { diferenciaDeCaja, motivoDeCaja } from './frases-caja';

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
  correo: 'el correo',
  razonSocial: 'la razón social',
  documento: 'el documento',
  compania: 'la empresa por la que viene',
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

/** «50-50»: el porcentaje de cada cuenta, en orden. */
const partesDelHospedaje = (texto: string): string =>
  new Intl.ListFormat('es-CO').format(
    texto
      .split('-')
      .flatMap((parte, i) => (parte === '0' ? [] : [`Cuenta ${i + 1}: ${parte}\u00a0%`])),
  );

const MOTIVO_ANULACION: Readonly<Record<string, string>> = {
  'valor-equivocado': 'el valor estaba mal',
  repetido: 'estaba repetido',
  'otra-cuenta': 'era de otra reserva',
  'empresa-equivocada': 'era de otra empresa',
  'no-recibido': 'no se consumió, no se recibió o no se entregó',
  'medio-equivocado': 'se pagó o se devolvió de otra forma',
  'impuesto-equivocado': 'era otro impuesto',
};

const MOTIVO_TRASLADO: Readonly<Record<string, string>> = {
  'empresa-equivocada': 'era otra empresa',
  'cambio-la-cuenta': 'cambió la cuenta',
  'empresa-no-acepta': 'la empresa no la aceptó',
};

const RETENCION: Readonly<Record<string, string>> = {
  retefuente: 'retefuente',
  reteica: 'reteICA',
  reteiva: 'reteIVA',
};

const MOTIVO_DESHACER: Readonly<Record<string, string>> = {
  'reserva-equivocada': 'era otra reserva',
  'huesped-equivocado': 'se puso a otra persona',
  'no-se-quedo': 'al final no se quedó',
  'sigue-alojado': 'el huésped sigue alojado',
  'falta-un-consumo': 'faltaba un consumo',
};
const MOTIVO_CAMBIO: Readonly<Record<string, string>> = {
  dano: 'algo no servía en la habitación',
  'lo-pidio': 'lo pidió el huésped',
  'error-del-hotel': 'fue un error del hotel',
};

type Mostrar = (valor: string) => string;
/** Cómo se llama cada dato, cómo se lee su valor y qué significa que no haya (null: que aún no se había dicho). */
const LECTURA: Readonly<
  Record<Cambio['campo'], readonly [nombre: string, (hoy: Fecha) => Mostrar, nada: string | null]>
> = {
  precio: ['Precio', () => pesos, null],
  precioUnaPersona: ['Una sola persona', () => pesos, 'el mismo precio'],
  precioAdicional: ['Persona adicional', () => pesos, 'sin costo'],
  personasIncluidas: ['El precio cubre a', () => personas, 'todas'],
  nombre: ['Nombre', () => (v) => v, null],
  desde: ['Primera noche', dia, null],
  hasta: ['Última noche', dia, null],
  estanciaMinima: ['Estancia mínima', () => (v) => textoNoches(Number(v)), 'sin mínimo'],
  suplemento: ['Suma por persona y noche', () => pesos, 'no suma'],
  descuento: ['Descuento', () => (v) => `${v}\u00a0%`, 'sin descuento'],
  noReembolsable: ['No reembolsable', () => siNo, null],
  soloConvenio: ['Solo para empresas con convenio', () => siNo, null],
  convenio: ['Plan', () => (v) => v, 'sin convenio'],
  horaEntrada: ['Check-in', () => textoHora, null],
  horaSalida: ['Check-out', () => textoHora, null],
  diasCancelacionGratis: ['Cancelación gratis', () => cancelacion, 'siempre'],
  recibeNinos: ['Niños', () => siNo, null],
  recibeMascotas: ['Mascotas', () => siNo, null],
  estadoDelDia: ['Estado', () => (v) => v.replaceAll('-', ' '), null],
  habitaciones: ['Habitaciones', () => (v) => v, null],
  quedaronSucias: ['Quedaron sucias, durmió alguien', () => (v) => v, null],
  ultimoDia: ['Último día', dia, null],
  habitacion: ['Habitación', () => (v) => v, null],
  entrada: ['Entrada', dia, null],
  salida: ['Salida', dia, null],
  total: ['Total', () => pesos, null],
  penalidad: ['Cobro', () => pesos, null],
  consumo: ['Valor', () => pesos, null],
  pago: ['Valor', () => pesos, null],
  medio: ['Forma de pago', () => (v) => (v === 'nequi' ? 'Nequi' : v), null],
  cuenta: ['Cuenta', () => (v) => v, null],
  cuentas: ['En cuántas cuentas', () => (v) => v, null],
  consumosRepartidos: ['Consumos que cambiaron de quién los paga', () => (v) => v, null],
  baseCaja: ['Empezó con', () => pesos, null],
  diferenciaCaja: ['', () => diferenciaDeCaja, null],
  motivoDeshacer: ['Por qué', () => (v) => MOTIVO_DESHACER[v] ?? v, null],
  motivoCambio: ['Por qué', () => (v) => MOTIVO_CAMBIO[v] ?? v, null],
  otroTipo: ['Es de otro tipo, por el mismo precio', () => siNo, null],
  motivoSoporte: ['Por qué', () => (v) => v, null],
  motivoCaja: ['por qué', () => motivoDeCaja, null],
  pagaHospedaje: ['Hospedaje', () => partesDelHospedaje, null],
  motivoAnulacion: ['Por qué', () => (v) => MOTIVO_ANULACION[v] ?? v, null],
  empresa: ['Empresa', () => (v) => v, null],
  trasladado: ['Valor', () => pesos, null],
  retencion: ['Impuesto', () => (v) => RETENCION[v] ?? v, null],
  motivoTraslado: ['Por qué', () => (v) => MOTIVO_TRASLADO[v] ?? v, null],
  plazoDias: ['Crédito', () => (v) => `a ${v === '1' ? '1 día' : `${v} días`}`, 'paga al salir'],
  cupo: ['Tope del crédito', () => pesos, 'ninguno'],
  compania: ['Responde', () => (v) => v, null],
  apartadasHasta: ['Apartadas hasta', dia, null],
  penalidadPerdonada: ['Dejó de cobrarse', () => pesos, null],
};

const mayuscula = (texto: string): string => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Una línea por dato: «Matrimonial: antes $ 180.000, ahora $ 200.000». */
function lineaDe({ campo, de, antes, despues }: Cambio, hoy: Fecha, alcance: Alcance): string {
  const [nombre, leer, nada] = LECTURA[campo];
  const mostrar = (valor: string | null) => (valor === null ? nada : leer(hoy)(valor));
  const [previo, nuevo] = [mostrar(antes), mostrar(despues)];
  const que = [de, campo === 'precio' ? null : nombre].filter(Boolean).join(', ');
  const con = (valor: string) => mayuscula(que ? `${que}: ${valor}` : valor);
  if (alcance === 'todo-nuevo' || previo === null || previo === nuevo)
    return con(nuevo ?? 'sin definir');
  if (alcance === 'todo-quitado' || nuevo === null) return con(previo);
  return con(`antes ${previo}, ahora ${nuevo}`);
}

/** Lo que se crea o se elimina entero no tiene un antes y un después: se dice cómo era. */
type Alcance = 'cambio' | 'todo-nuevo' | 'todo-quitado';

function alcanceDe({ tipo, detalle: { cambios } }: Movimiento): Alcance {
  if (tipo === 'tarifas.plan-creado' || tipo === 'companias.compania-creada') return 'todo-nuevo';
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

/** El de una empresa puede ser fijo. */
const nombreDe = (campo: string, tipo: Movimiento['tipo']): string | undefined =>
  campo === 'telefono' && tipo.startsWith('companias.') ? 'el teléfono' : NOMBRE_CAMPO[campo];

export function detallesDe(movimiento: Movimiento, hoy: Fecha): readonly string[] {
  const { campos } = movimiento.detalle;
  const alcance = alcanceDe(movimiento);
  const nombrados = campos.flatMap((campo) => nombreDe(campo, movimiento.tipo) ?? []);
  return [
    ...(nombrados.length > 0 ? [`Cambió ${new Intl.ListFormat('es-CO').format(nombrados)}`] : []),
    ...sinRepetirTipo(movimiento).map((cambio) => lineaDe(cambio, hoy, alcance)),
  ];
}
