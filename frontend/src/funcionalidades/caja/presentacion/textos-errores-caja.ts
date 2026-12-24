import type { ErrorCaja } from '../dominio/caja';

export interface TextoAviso {
  readonly titulo: string;
  readonly detalle: string;
}

export const AL_CARGAR: Readonly<Record<ErrorCaja, TextoAviso>> = (() => {
  const inesperado = {
    titulo: 'No pudimos cargar esta información',
    detalle: 'Vuelve a intentarlo en un momento.',
  };
  return {
    inesperado,
    'sin-conexion': { titulo: 'No pudimos conectar', detalle: 'Revisa tu internet.' },
    'sin-permiso': {
      titulo: 'La caja la maneja quien cobra',
      detalle: 'Si necesitas verla, pídele al dueño que revise tu rol.',
    },
    'no-encontrada': {
      titulo: 'No encontramos esta caja',
      detalle: 'Puede ser de otra sede o de otra persona.',
    },
    'muy-seguido': {
      titulo: 'Consultaste muchas veces seguidas',
      detalle: 'Espera un minuto y vuelve a intentarlo.',
    },
    ...{ 'ya-abierta': inesperado, 'id-en-uso': inesperado, 'ya-cerrada': inesperado },
    datos: inesperado,
  };
})();

const MUY_SEGUIDO: TextoAviso = {
  titulo: 'Lo intentaste muchas veces seguidas',
  detalle: 'Espera un minuto y vuelve a intentarlo.',
};

export function textoFalloAbrir(error: ErrorCaja): TextoAviso {
  if (error === 'sin-conexion' || error === 'inesperado') {
    return {
      titulo: 'No sabemos si quedó abierta',
      detalle: `${error === 'sin-conexion' ? 'Revisa tu internet. ' : ''}Reintentar no la abre dos veces.`,
    };
  }
  if (error === 'muy-seguido') return MUY_SEGUIDO;
  if (error === 'sin-permiso') {
    return {
      titulo: 'No tienes permiso para abrir una caja',
      detalle: 'Pídele al dueño que revise tu rol.',
    };
  }
  if (error === 'ya-cerrada') {
    return {
      titulo: 'Esa caja ya se cerró',
      detalle: 'Revisa con cuánto empiezas y vuelve a intentarlo para abrir otra.',
    };
  }
  return { titulo: 'No se abrió la caja', detalle: 'Revisa el valor y vuelve a intentarlo.' };
}

export function textoFalloCerrar(error: ErrorCaja): TextoAviso {
  if (error === 'sin-conexion' || error === 'inesperado') {
    return {
      titulo: 'No sabemos si quedó cerrada',
      detalle: `${error === 'sin-conexion' ? 'Revisa tu internet. ' : ''}Reintentar no la cierra dos veces.`,
    };
  }
  if (error === 'muy-seguido') return MUY_SEGUIDO;
  if (error === 'sin-permiso' || error === 'no-encontrada') {
    return {
      titulo: 'No puedes cerrar esta caja',
      detalle: 'La cierra quien la abrió, el administrador o el dueño.',
    };
  }
  if (error === 'ya-cerrada') {
    return { titulo: 'Esta caja ya está cerrada', detalle: 'No se volvió a cerrar.' };
  }
  return { titulo: 'No se cerró la caja', detalle: 'Revisa los valores y vuelve a intentarlo.' };
}
