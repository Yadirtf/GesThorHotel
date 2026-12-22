import { cn } from '@/compartido/ui/cn';
import { Icono } from '@/compartido/ui/iconos';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceSobreMarca,
  clasesEnlaceTextoSobreMarca,
} from '../componentes/enlace-boton';
import { ENLACE_WHATSAPP } from './contacto';

interface PropiedadesEnlace {
  readonly sobreMarca?: boolean;
  readonly className?: string;
}

/** La única acción principal de la página. */
export function EnlaceRegistro({ sobreMarca = false, className }: PropiedadesEnlace) {
  return (
    <a
      href="/registro"
      className={cn(sobreMarca ? clasesEnlaceSobreMarca : clasesEnlaceBoton, className)}
    >
      Registra tu hotel
      <Icono nombre="flecha" />
    </a>
  );
}

export function EnlaceWhatsapp({ sobreMarca = false, className }: PropiedadesEnlace) {
  return (
    <a
      href={ENLACE_WHATSAPP}
      rel="noopener noreferrer"
      className={cn(sobreMarca ? clasesEnlaceTextoSobreMarca : clasesEnlaceSecundario, className)}
    >
      Escríbenos por WhatsApp
    </a>
  );
}
