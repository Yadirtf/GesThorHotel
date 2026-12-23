import { clasesBaseBoton, estilosVarianteBoton } from '@/compartido/ui/boton';
import { cn } from '@/compartido/ui/cn';

/** Los enlaces nombran a dónde llevan: si no caben en un celular angosto, siguen en otra línea. */
const EN_VARIAS_LINEAS = 'max-w-full py-2 text-center whitespace-normal';

/** Un enlace que se ve como el botón principal (para acciones que llevan a otra página). */
export const clasesEnlaceBoton = cn(
  clasesBaseBoton,
  estilosVarianteBoton.primario,
  EN_VARIAS_LINEAS,
);

/** Un enlace que se ve como botón secundario. */
export const clasesEnlaceSecundario = cn(
  clasesBaseBoton,
  estilosVarianteBoton.secundario,
  EN_VARIAS_LINEAS,
);

/** Enlace de texto con área táctil del alto de un control: crece con el modo guiado. */
export const clasesEnlaceTexto =
  'inline-flex min-h-(--altura-control) items-center px-1 font-semibold text-primario underline decoration-primario/40 decoration-2 underline-offset-4 transition-colors hover:decoration-primario';

/** Botón principal sobre el verde de la marca, donde el botón normal no se distingue del fondo. */
export const clasesEnlaceSobreMarca = cn(
  clasesBaseBoton,
  'bg-acento text-marca shadow-elevada hover:opacity-90 focus-visible:outline-acento active:translate-y-px',
);

/** Enlace de texto sobre el verde de la marca. */
export const clasesEnlaceTextoSobreMarca =
  'inline-flex min-h-(--altura-control) items-center gap-2 px-1 font-semibold text-sobre-marca underline decoration-acento decoration-2 underline-offset-4 focus-visible:outline-acento';
