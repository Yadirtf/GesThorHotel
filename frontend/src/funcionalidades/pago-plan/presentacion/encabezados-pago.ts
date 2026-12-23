import { textoDia } from '@/compartido/dominio/textos-tiempo';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { Orden, Situacion } from '../dominio/orden';

interface Encabezado {
  readonly titulo: string;
  readonly descripcion: string;
}
interface Momento {
  /** Lleva más de un minuto confirmando. */
  readonly tarda: boolean;
  /** El día de hoy en Colombia. */
  readonly hoy: string;
}

/** Qué decir arriba, según cómo va la orden. */
export function encabezadoDe(
  situacion: Situacion,
  orden: Orden,
  { tarda, hoy }: Momento,
): Encabezado {
  switch (situacion) {
    case 'por-pagar':
      return orden.pago?.estado === 'creado' ? SIN_TERMINAR : POR_PAGAR;
    case 'rechazado':
      return {
        titulo: 'El pago no se aprobó',
        descripcion:
          'No recibimos dinero y tu plan no se activó. Puedes intentarlo otra vez o usar otro medio de pago.',
      };
    case 'confirmando':
      return confirmando(tarda, orden.pago);
    case 'activa':
      return activa(orden.vigencia?.ultimoDia ?? hoy, hoy);
    case 'pagada':
      return orden.modo === 'prueba' ? DE_PRUEBA : sinUsar(orden);
    case 'devuelta':
      return {
        titulo: 'Este pago se devolvió',
        descripcion: `${orden.modo === 'prueba' ? 'Era un pago de prueba.' : `Devolvimos ${textoDinero(orden.total)} al medio con el que pagaste.`} ${
          orden.vigencia
            ? 'El plan de ese pago ya no está activo.'
            : 'No había activado ningún plan: nada cambia en tu hotel.'
        }`,
      };
  }
}

const POR_PAGAR: Encabezado = {
  titulo: 'Revisa y paga',
  descripcion: 'Pagas en la página de Wompi con tarjeta, Nequi o PSE, y vuelves aquí.',
};
const SIN_TERMINAR: Encabezado = {
  titulo: 'Termina tu pago',
  descripcion:
    'Si ya pagaste, espera unos minutos y vuelve a abrir esta página. Si no terminaste, sigue aquí.',
};
const DE_PRUEBA: Encabezado = {
  titulo: 'Pago de prueba aprobado',
  descripcion: 'No se cobró dinero ni se activó ningún plan.',
};
/** Se intentó pagar con un plan activo: el servidor no abrió el pago. */
export const YA_TIENE_PLAN: Encabezado = {
  titulo: 'Tu hotel ya tiene un plan activo',
  descripcion: 'No se cobró nada. Podrás pagar otro cuando termine.',
};

const sinUsar = ({ total }: Orden): Encabezado => ({
  titulo: 'Tu hotel ya tenía un plan activo',
  descripcion: `Recibimos ${textoDinero(total)}, pero este pago no activó nada. Tu plan de antes sigue igual.`,
});

const activa = (ultimoDia: string, hoy: string): Encabezado =>
  ultimoDia < hoy
    ? {
        titulo: 'Este plan ya terminó',
        descripcion: `Lo pagaste hasta el ${textoDia(ultimoDia, hoy)}.`,
      }
    : {
        titulo: 'Tu plan ya está activo',
        descripcion: `Puedes usarlo hasta el ${textoDia(ultimoDia, hoy)}, incluido ese día.`,
      };

/** Tras un minuto cambia según si Wompi ya conoce el pago o quizá nunca se hizo. */
function confirmando(tarda: boolean, pago: Orden['pago']): Encabezado {
  const titulo = 'Estamos confirmando tu pago';
  if (!tarda) {
    return {
      titulo,
      descripcion: 'Suele tardar menos de un minuto. No vuelvas a pagar mientras tanto.',
    };
  }
  return pago?.estado === 'creado'
    ? {
        titulo: 'Aún no vemos tu pago',
        descripcion: 'Si ya pagaste, espera un poco más. Si no terminaste, puedes volver a pagar.',
      }
    : {
        titulo,
        descripcion:
          'Está tardando más de lo normal. No vuelvas a pagar: tu pago sigue en proceso.',
      };
}
