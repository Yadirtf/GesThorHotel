import type { ErrorHoja, EstadoDeHoja } from '../../dominio/hoja';
import type { TextoAviso } from '../textos-precio';

const EN_PAPEL = 'Si quiere firmar, que lo haga en la hoja de tu hotel.';

/** Por qué hoy no se firma en pantalla, para recepción. */
export function porQueNoFirma(
  impide: NonNullable<EstadoDeHoja['impide']>,
  conPin: boolean,
): string | null {
  switch (impide) {
    case 'falta-huesped':
      return `Sin los datos del huésped no guardamos su firma aquí. ${EN_PAPEL}`;
    case 'sin-autorizacion':
      return `Retiró su autorización de datos: no guardamos su firma aquí. ${EN_PAPEL}`;
    case 'no-disponible':
      return `Ahora no podemos guardar firmas. ${EN_PAPEL}`;
    case 'ya-termino':
      return 'No se firmó en pantalla.';
    case 'falta-permiso':
      return conPin
        ? 'Falta su permiso para guardar la firma, y se pide con contraseña. Mientras tanto, puede firmar en papel.'
        : null;
  }
}

const TEXTOS: Readonly<Record<ErrorHoja, TextoAviso>> = {
  'sin-conexion': { titulo: 'No pudimos conectar', detalle: 'Revisa tu internet.' },
  inesperado: {
    titulo: 'Algo salió mal de nuestro lado',
    detalle: 'Vuelve a intentarlo en un momento.',
  },
  'muy-seguido': {
    titulo: 'Hay muchos intentos seguidos',
    detalle: 'Espera un momento y vuelve a intentarlo.',
  },
  'no-disponible': {
    titulo: 'Ahora no podemos guardar ni mostrar firmas',
    detalle: 'Vuelve a intentarlo más tarde.',
  },
  'no-se-lee': { titulo: 'No pudimos leer esa firma', detalle: 'Pídela otra vez.' },
  'ya-firmada': {
    titulo: 'Esta hoja ya estaba firmada',
    detalle: 'Abajo ves cuándo. La firma de ahora no se guardó.',
  },
  'hoja-cambio': {
    titulo: 'La reserva cambió mientras firmaba',
    detalle: 'No guardamos esa firma. Pídela otra vez con la hoja nueva.',
  },
  'sin-autorizacion': {
    titulo: 'Ya no podemos guardar ni mostrar su firma',
    detalle: 'El huésped retiró su autorización de datos.',
  },
  'falta-permiso': {
    titulo: 'Falta su permiso para la firma',
    detalle: 'Lo que autorizó no la incluye.',
  },
  deshecha: { titulo: 'Este check-in se deshizo', detalle: 'No guardamos la firma.' },
  'no-encontrada': {
    titulo: 'No encontramos esta hoja',
    detalle: 'La reserva pudo cambiar. Vuelve a abrirla.',
  },
  'pide-contrasena': {
    titulo: 'Esto se hace con contraseña',
    detalle: 'Entra con tu contraseña para ver la firma.',
  },
  'sin-permiso': {
    titulo: 'No tienes permiso para hacer esto',
    detalle: 'Pídele al dueño que revise tu rol.',
  },
};
/** Al verla: lo que habla de guardarla no aplica. */
export function textoFalloAlVer(error: ErrorHoja): string {
  const habla = error === 'deshecha' || error === 'no-se-lee' || error === 'hoja-cambio';
  const { titulo, detalle } = TEXTOS[habla ? 'no-encontrada' : error];
  return `${titulo}. ${detalle}`;
}
export const textoFalloHoja = (error: ErrorHoja): TextoAviso => TEXTOS[error];
