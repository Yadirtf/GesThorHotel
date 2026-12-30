import { fechaEn } from '@gesthor/dominio';
import { esRolSede } from '../../../compartido/dominio/permisos';
import type { TipoEvento } from '../../../compartido/dominio/tipos-evento';
import { DE_LA_CAJA } from './describir-caja';
import {
  DE_LA_CUENTA,
  DE_LO_APARTADO,
  DE_LO_QUE_PAGAN,
  grupo,
  reserva,
  reservaCancelada,
} from './describir-cuenta';
import { DE_SOPORTE } from './describir-soporte';
import { DE_LAS_TARIFAS } from './describir-tarifas';
import { diferencias } from './diferencias';
import { type Carga, lista, objeto, texto, textos, valorSimple } from './leer-carga';
import { type Cambio, type Detalle, type Nombres, SIN_DETALLE } from './movimiento';

const DATOS_ESTADIA = ['habitacion', 'entrada', 'salida', 'total'] as const;
const DATOS_POLITICA = [
  'horaEntrada',
  'horaSalida',
  'diasCancelacionGratis',
  'recibeNinos',
  'recibeMascotas',
] as const;

/** «201» o «201 a 208»: el lote se crea con los números seguidos. */
function rangoDeNumeros(habitaciones: readonly Carga[]): string | null {
  const numeros = habitaciones.flatMap(({ numero }) => texto(numero) ?? []);
  const [primero, ultimo] = [numeros[0], numeros.at(-1)];
  if (!primero) return null;
  return primero === ultimo ? primero : `${primero} a ${ultimo}`;
}

const CREDITO = ['plazoDias', 'cupo'] as const;
/** Fiar sin tope es lo que más se arriesga: se dice, aunque antes tampoco hubiera uno porque pagaba al salir. */
function cambiosDeCredito(antes: Carga, despues: Carga): readonly Cambio[] {
  const cambios = diferencias(CREDITO, antes, despues);
  const nuevoSinTope = !valorSimple(antes.plazoDias) && valorSimple(despues.plazoDias);
  return nuevoSinTope && !valorSimple(despues.cupo)
    ? [...cambios, { campo: 'cupo', de: null, antes: null, despues: null }]
    : cambios;
}

/** Los que nombran una empresa o agencia: su id lo elige quien la registra, no se busca entre los demás. */
const DE_COMPANIAS =
  /^(companias\.|tarifas\.convenio-|folios\.(saldo-trasladado|traslado-deshecho|pago-de-empresa-\w+|retencion-\w+)$|reservas\.(grupo-creado|habitaciones-apartadas)$)/;

type Describir = (carga: Carga, nombreDe: (id: unknown) => string | null) => Partial<Detalle>;

const nombrado =
  (llave: string): Describir =>
  (c, nombreDe) => ({
    referencia: texto(c.nombre) ?? nombreDe(c[llave]),
    campos: textos(c.campos),
  });
const habitacion: Describir = (c) => ({ referencia: texto(c.numero), campos: textos(c.campos) });
const huesped: Describir = (c) => ({ huespedId: texto(c.huespedId), campos: textos(c.campos) });

/** Los que no están aquí se cuentan con su tipo y su autor, sin más. */
const DESCRIPTORES: Partial<Readonly<Record<TipoEvento, Describir>>> = {
  'empresas.sede-creada': nombrado('sedeId'),
  'empresas.sede-actualizada': nombrado('sedeId'),
  'empresas.sede-desactivada': nombrado('sedeId'),
  'empresas.sede-reactivada': nombrado('sedeId'),
  'empresas.roles-cambiados': (c, nombreDe) => ({
    referencia: nombreDe(c.miembroId),
    roles: lista(c.roles).flatMap(({ sedeId, rol }) =>
      esRolSede(rol) ? [{ sede: nombreDe(sedeId), rol }] : [],
    ),
  }),
  'empresas.miembro-desactivado': nombrado('miembroId'),
  'empresas.miembro-reactivado': nombrado('miembroId'),
  'empresas.dueno-cambiado': (c, nombreDe) => ({
    referencia: nombreDe(c.miembroId),
    variante: c.esDueno === true ? 'dado' : 'quitado',
  }),
  'empresas.invitacion-creada': nombrado('invitacionId'),
  'empresas.invitacion-reenviada': nombrado('invitacionId'),
  'empresas.invitacion-anulada': (c, nombreDe) => ({
    referencia: nombreDe(c.invitacionId),
    variante: c.motivo === 'vencida' ? 'vencida' : null,
  }),
  'habitaciones.piso-creado': nombrado('pisoId'),
  'habitaciones.piso-actualizado': nombrado('pisoId'),
  'habitaciones.piso-eliminado': nombrado('pisoId'),
  'habitaciones.tipo-creado': nombrado('tipoId'),
  'habitaciones.tipo-actualizado': nombrado('tipoId'),
  'habitaciones.tipo-eliminado': nombrado('tipoId'),
  'habitaciones.creadas': (c) => ({ referencia: rangoDeNumeros(lista(c.habitaciones)) }),
  'habitaciones.importacion-solicitada': (c) => ({ referencia: valorSimple(c.cuantas) }),
  'habitaciones.importadas': (c) => ({ referencia: valorSimple(c.creadas) }),
  'habitaciones.actualizada': habitacion,
  'habitaciones.reactivada': habitacion,
  'habitaciones.desactivada': habitacion,
  'habitaciones.eliminada': habitacion,
  'habitaciones.limpieza-confirmada': habitacion,
  'habitaciones.estado-cambiado': (c) => ({
    referencia: texto(c.numero),
    cambios: diferencias(['estadoDelDia'], { estadoDelDia: c.anterior }, { estadoDelDia: c.nuevo }),
  }),
  'limpieza.habitaciones-asignadas': (c, nombreDe) => {
    const numeros = (llave: string) => textos(c[llave]).join(', ') || null;
    const ahora = { habitaciones: numeros('numeros'), quedaronSucias: numeros('ensuciadas') };
    return {
      referencia: nombreDe(c.miembroId),
      variante: c.miembroId === null ? 'quitado' : null,
      cambios: diferencias(['habitaciones', 'quedaronSucias'], {}, ahora),
    };
  },
  ...DE_LAS_TARIFAS,
  'reservas.reserva-creada': reserva,
  'reservas.grupo-creado': grupo,
  ...DE_LO_APARTADO,
  'reservas.estadia-cambiada': (c) => ({
    ...reserva(c),
    cambios: diferencias(DATOS_ESTADIA, objeto(c.anterior), objeto(c.nueva)),
  }),
  'reservas.reserva-cancelada': (c) => ({
    ...reservaCancelada(c),
    variante: c.motivo === 'hotel' ? 'por-el-hotel' : null,
  }),
  'reservas.no-show-marcado': (c) => ({
    ...reservaCancelada(c),
    variante: c.conSenales === true ? 'con-senales' : null,
  }),
  ...DE_LA_CUENTA,
  ...DE_LO_QUE_PAGAN,
  ...DE_LA_CAJA,
  'reservas.llegada-registrada': (c) => ({
    ...reserva(c),
    variante: c.yaEstaba === true ? 'ya-estaba' : null,
    cambios: diferencias(['habitacion'], {}, c),
  }),
  'reservas.huesped-de-llegada-registrado': reserva,
  'reservas.llegada-deshecha': (c) => ({
    ...reserva(c),
    cambios: diferencias(['motivoDeshacer'], {}, { motivoDeshacer: c.motivo }),
  }),
  'reservas.habitacion-cambiada': (c) => ({
    ...reserva(c),
    cambios: [
      ...diferencias(['habitacion'], objeto(c.anterior), objeto(c.nueva)),
      ...diferencias(['motivoCambio'], {}, { motivoCambio: c.motivo }),
      // Por el mismo precio: quien revisa quiere verlo.
      ...(c.otroTipo === true ? diferencias(['otroTipo'], {}, { otroTipo: true }) : []),
    ],
  }),
  'reservas.hoja-firmada': reserva,
  'reservas.firma-vista': reserva,
  'reservas.politicas-definidas': (c) => ({
    cambios: diferencias(DATOS_POLITICA, objeto(c.anterior), objeto(c.nueva)),
  }),
  // Los días que se cerraron; quienes no llegaron quedan cada uno en su reserva.
  'cierre.dia-cerrado': (c) => ({ cambios: diferencias(['desde', 'hasta'], {}, c) }),
  'cobros.orden-pagada': (c) => ({ referencia: texto(c.plan) }),
  'cobros.orden-anulada': (c) => ({ referencia: texto(c.plan) }),
  'huespedes.huesped-registrado': huesped,
  'huespedes.huesped-actualizado': huesped,
  'huespedes.documento-revelado': huesped,
  'huespedes.autorizacion-otorgada': huesped,
  'huespedes.autorizacion-revocada': huesped,
  'companias.compania-creada': (c, nombreDe) => ({
    referencia: nombreDe(c.companiaId),
    cambios: cambiosDeCredito({}, objeto(c.credito)),
  }),
  'companias.compania-actualizada': (c, nombreDe) => ({
    referencia: nombreDe(c.companiaId),
    campos: textos(c.campos).filter((campo) => campo !== 'credito'),
    cambios: cambiosDeCredito(objeto(c.anterior), objeto(c.nueva)),
  }),
  'companias.compania-archivada': nombrado('companiaId'),
  'companias.compania-reactivada': nombrado('companiaId'),
  'identidad.segundo-factor-restablecido': nombrado('miembroId'),
  'identidad.dispositivo-inscrito': nombrado('dispositivoId'),
  'identidad.dispositivo-revocado': nombrado('dispositivoId'),
  'identidad.pin-bloqueado': nombrado('dispositivoId'),
  'identidad.pin-agotado': nombrado('dispositivoId'),
  ...DE_SOPORTE,
};

/** Una prueba o un regalo de GesThorHotel (#74): vence a medianoche, así que el último día que sirve es el anterior. Retirado no lleva día. */
function cortesia({ origen, venceEn }: Carga): Partial<Detalle> {
  if (origen !== 'prueba' && origen !== 'regalo') return {};
  const fin = Date.parse(texto(venceEn) ?? '');
  if (Number.isNaN(fin)) return { variante: origen };
  const despues = fechaEn(new Date(fin - 1), 'America/Bogota');
  return { variante: origen, cambios: [{ campo: 'ultimoDia', de: null, antes: null, despues }] };
}

/** Lo que se puede contar de un hecho con los nombres de hoy. */
export function describirEvento(tipo: TipoEvento, carga: unknown, nombres: Nombres): Detalle {
  const leida = objeto(carga);
  if (tipo === 'suscripciones.modulo-encendido' || tipo === 'suscripciones.modulo-apagado') {
    const referencia = nombres.modulo(texto(leida.modulo) ?? '');
    return { ...SIN_DETALLE, referencia, ...cortesia(leida) };
  }
  const deQuien = DE_COMPANIAS.test(tipo) ? nombres.companias : nombres.porId;
  const nombreDe = (id: unknown) => deQuien.get(texto(id) ?? '') ?? null;
  return { ...SIN_DETALLE, ...DESCRIPTORES[tipo]?.(leida, nombreDe) };
}

/** De los hechos de una página, los ids de invitación o de compañía: sus nombres se buscan solo si hacen falta. */
export const idsDe = (
  llave: 'invitacionId' | 'companiaId',
  cargas: readonly unknown[],
): readonly string[] => [...new Set(cargas.flatMap((carga) => texto(objeto(carga)[llave]) ?? []))];
