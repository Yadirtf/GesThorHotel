import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { cn } from '@/compartido/ui/cn';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { CamaraCodigos, FalloCamara } from '../../aplicacion/puertos/camara-codigos';
import type { CedulaLeida } from '../../dominio/cedula-leida';
import { type EstadoCamara, useCamaraCedula } from './use-camara-cedula';

const FALLOS: Readonly<Record<FalloCamara, { readonly titulo: string; readonly detalle: string }>> =
  {
    bloqueada: {
      titulo: 'La cámara está bloqueada',
      detalle: 'Toca el ícono junto a la dirección de la página, permite la cámara y reintenta.',
    },
    'sin-camara': {
      titulo: 'Este equipo no tiene cámara',
      detalle: 'Escribe los datos a mano.',
    },
    'no-abrio': {
      titulo: 'No pudimos abrir la cámara',
      detalle: 'Cierra otras aplicaciones que la usen y revisa tu internet.',
    },
  };

const MIENTRAS: Readonly<Record<Exclude<EstadoCamara, FalloCamara>, string>> = {
  permiso: 'Abriendo la cámara… Si el navegador pregunta, permítela.',
  buscando: 'Buscando el código…',
  ayuda:
    '¿No lee? Acércala hasta que se vea nítida y sin reflejos. La cédula digital no tiene este código: escríbela a mano.',
  'otro-codigo': 'Ese no es el código de una cédula amarilla. Está en el reverso.',
};

const esFallo = (estado: EstadoCamara): estado is FalloCamara => estado in FALLOS;

/** Lee sola en cuanto el código queda nítido en el marco; escribirlo a mano está siempre a un toque. */
export function CamaraCedula({
  camara,
  alEscribir,
  ...avisos
}: {
  readonly camara: CamaraCodigos;
  readonly alLeer: (cedula: CedulaLeida) => void;
  readonly alCerrar: () => void;
  readonly alEscribir: () => void;
}) {
  const { refVideo, estado, deFrente, reintentar } = useCamaraCedula(camara, avisos);
  return (
    <>
      {esFallo(estado) ? (
        <Fallo fallo={estado}>
          {estado === 'sin-camara' ? null : <Boton onClick={reintentar}>Reintentar</Boton>}
        </Fallo>
      ) : (
        <>
          <p data-foco-inicial tabIndex={-1} className="outline-none">
            Muestra el reverso de la cédula amarilla. Pon el código de barras derecho y que llene el
            marco. La foto no se guarda ni se envía.
          </p>
          <div
            aria-hidden="true"
            className="relative aspect-[4/3] overflow-hidden rounded-control bg-superficie-alterna"
          >
            <video
              ref={refVideo}
              muted
              playsInline
              className={cn('size-full object-cover', deFrente && '-scale-x-100')}
            />
            <div className="absolute inset-x-[3%] top-1/2 h-2/5 -translate-y-1/2 rounded-control border-4 border-primario ring-2 ring-superficie" />
          </div>
        </>
      )}
      <p role="status" className={cn('min-h-12 text-texto-suave', esFallo(estado) && 'sr-only')}>
        {esFallo(estado) ? '' : MIENTRAS[estado]}
      </p>
      <Boton variante="secundario" className="w-full" onClick={alEscribir}>
        Escribirlo a mano
      </Boton>
    </>
  );
}

function Fallo({ fallo, children }: { readonly fallo: FalloCamara; readonly children: ReactNode }) {
  const { titulo, detalle } = FALLOS[fallo];
  return (
    <ZonaEnfocada className="space-y-4">
      <Aviso tono="advertencia" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
      {children}
    </ZonaEnfocada>
  );
}
