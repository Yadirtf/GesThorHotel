import { CATALOGO_VIGENTE, type CodigoModulo } from '@gesthor/catalogo';
import type { Fecha } from '@gesthor/dominio';

import { textoDia } from '@/compartido/dominio/textos-tiempo';

import type { CambioDeModulo, Cliente, ErrorClientes, PlanDeCliente } from '../dominio/cliente';
import { conLoQueNecesita, type Hotel, type ModuloDeSede } from '../dominio/cortesia';

export const nombreModulo = (codigo: CodigoModulo): string =>
  CATALOGO_VIGENTE.buscar(codigo)?.nombre ?? codigo;

/** «Servicios configurables», o vacío si no necesita otro. */
export const loQueNecesita = (codigo: CodigoModulo): string => {
  const [, ...necesita] = codigo ? conLoQueNecesita(codigo) : [];
  return new Intl.ListFormat('es-CO').format(necesita.map(nombreModulo));
};

const COMO = { suscripcion: 'pagado', prueba: 'de prueba', regalo: 'de regalo' } as const;

/** «De prueba hasta el 28 de diciembre». */
export function textoModulo({ estado, origen, ultimoDia }: ModuloDeSede, hoy: Fecha): string {
  const como = COMO[origen];
  if (estado === 'solo-lectura') {
    return `Estuvo ${como}${ultimoDia ? ` hasta el ${textoDia(ultimoDia, hoy)}` : ''}. Ahora solo lectura`;
  }
  const hasta = ultimoDia ? ` hasta el ${textoDia(ultimoDia, hoy)}` : ', sin vencimiento';
  return `${como.charAt(0).toUpperCase()}${como.slice(1)}${hasta}`;
}

/** «Plan Esencial hasta el 5 de enero». */
export function textoPlan(plan: PlanDeCliente | null, hoy: Fecha): string {
  if (!plan) return 'Sin plan pagado';
  const dia = textoDia(plan.ultimoDia, hoy);
  return `Plan ${plan.nombre}, ${plan.estado === 'vigente' ? 'hasta el' : 'venció el'} ${dia}`;
}

export const enLista = (textos: readonly string[]) => new Intl.ListFormat('es-CO').format(textos);

/** «3 sedes: Centro, Playa y 1 más». */
export function textoSedes({ cuantas, nombres }: Cliente['sedes']): string {
  if (cuantas === 0) return 'Sin sedes activas';
  const mas = cuantas - nombres.length;
  const cuales = enLista(mas > 0 ? [...nombres, `${mas} más`] : nombres);
  return `${cuantas === 1 ? '1 sede' : `${cuantas} sedes`}: ${cuales}`;
}

/** «Módulos: Lavandería en 2 sedes». Con una sola sede, decir en cuántas sobra. */
export function textoModulos({ modulos, sedes }: Cliente): string {
  const cuales = modulos.map((m) => {
    const cuantas = m.sedes === 1 ? '1 sede' : `${m.sedes} sedes`;
    return sedes.cuantas > 1 ? `${nombreModulo(m.modulo)} en ${cuantas}` : nombreModulo(m.modulo);
  });
  return `Módulos: ${enLista(cuales)}`;
}

const HECHO = {
  otorgar: { suscripcion: 'pago', prueba: 'prueba', regalo: 'regalo' },
  revocar: {
    suscripcion: 'se apagó al devolver el pago',
    prueba: 'prueba retirada',
    regalo: 'regalo retirado',
  },
} as const;

/** «Lavandería: prueba hasta el 28 de diciembre». */
export function textoCambio({ modulo, tipo, origen, ultimoDia }: CambioDeModulo, hoy: Fecha) {
  const hasta = ultimoDia ? ` hasta el ${textoDia(ultimoDia, hoy)}` : '';
  return `${nombreModulo(modulo)}: ${HECHO[tipo][origen]}${hasta}`;
}

/** Si además lo había pagado para después, sigue encendido: se dice, para que no parezca que falló. */
export function textoRetirado(
  { sedes }: Hotel,
  sedeId: string,
  modulos: readonly CodigoModulo[],
): string {
  const deLaSede = sedes.find((s) => s.sedeId === sedeId)?.modulos ?? [];
  const siguen = deLaSede.filter((m) => m.estado === 'activo' && modulos.includes(m.modulo));
  const hecho = `Retiraste ${enLista(modulos.map(nombreModulo))}`;
  if (siguen.length === 0) return hecho;
  const cuales = enLista(siguen.map((m) => nombreModulo(m.modulo)));
  return modulos.length === 1
    ? `${hecho}, pero sigue encendido porque el hotel lo pagó`
    : `${hecho}. Por lo que el hotel pagó, sigue encendido: ${cuales}`;
}

export function mensajeDe(error: ErrorClientes): { titulo: string; detalle: string } {
  switch (error.tipo) {
    case 'rechazada':
      return { titulo: 'No se pudo', detalle: `${error.mensaje.replace(/\.$/, '')}.` };
    case 'no-encontrado':
      return {
        titulo: 'No hay ningún hotel con ese NIT',
        detalle: 'Revisa el número con el hotel. Solo aparecen los que ya se registraron.',
      };
    case 'inexistente':
      return { titulo: 'Este cliente no existe', detalle: 'Vuelve a la lista y elígelo de ahí.' };
    case 'sin-permiso':
      return {
        titulo: 'Esta cuenta ya no administra GesThorHotel',
        detalle: 'Sal y vuelve a entrar con tu contraseña y tu código.',
      };
    case 'sin-sesion':
      return { titulo: 'Tu sesión terminó', detalle: 'Vuelve a entrar para seguir.' };
    case 'sin-respuesta':
      return {
        titulo: 'La respuesta tardó demasiado',
        detalle: 'Vuelve a intentarlo: si ya había quedado, no se hace dos veces.',
      };
    case 'sin-conexion':
      return { titulo: 'No hay conexión', detalle: 'Revisa tu internet y vuelve a intentarlo.' };
    case 'inesperado':
      return {
        titulo: 'Algo salió mal de nuestro lado',
        detalle: 'Vuelve a intentarlo en un momento.',
      };
  }
}
