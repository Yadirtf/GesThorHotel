import type { Orden, Situacion } from '../dominio/orden';

interface Encabezado {
  readonly titulo: string;
  readonly descripcion: string;
}

const POR_SITUACION: Readonly<Record<Situacion, Encabezado>> = {
  'por-pagar': {
    titulo: 'Revisa y paga',
    descripcion: 'Pagas en la página de Wompi con tarjeta, Nequi o PSE, y vuelves aquí.',
  },
  rechazado: {
    titulo: 'El pago no se aprobó',
    descripcion: 'Puedes intentarlo otra vez o usar otro medio de pago.',
  },
  confirmando: {
    titulo: 'Estamos confirmando tu pago',
    descripcion: 'Suele tardar menos de un minuto. No vuelvas a pagar mientras tanto.',
  },
  pagada: { titulo: 'Pago aprobado', descripcion: 'Guarda la referencia por si la necesitas.' },
  devuelta: {
    titulo: 'Este pago se devolvió',
    descripcion: 'Si quieres contratar, arma tu plan otra vez.',
  },
};

/** Qué decir arriba. Tras un minuto cambia según si Wompi ya conoce el pago o quizá nunca se hizo. */
export function encabezadoDe(
  situacion: Situacion,
  tarda: boolean,
  pago: Orden['pago'],
): Encabezado {
  if (situacion !== 'confirmando' || !tarda) return POR_SITUACION[situacion];
  return pago?.estado === 'creado'
    ? {
        titulo: 'Aún no vemos tu pago',
        descripcion: 'Si ya pagaste, espera un poco más. Si no terminaste, puedes volver a pagar.',
      }
    : {
        titulo: POR_SITUACION.confirmando.titulo,
        descripcion:
          'Está tardando más de lo normal. No vuelvas a pagar: tu pago sigue en proceso.',
      };
}
