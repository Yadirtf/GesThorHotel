import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { cn } from '@/compartido/ui/cn';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { CamaraCodigos, FalloCamara } from '../../aplicacion/puertos/camara-codigos';
import type { DocumentoLeido } from '../../dominio/documento-leido';
import { type EstadoCamara, useCamaraDocumento } from './use-camara-documento';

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
  buscando: 'Buscando el documento…',
  ayuda:
    '¿No lee? Que se vean las dos puntas dentro del marco, nítido y sin reflejos. Si no se puede, escríbelo a mano.',
  'otro-codigo':
    'Este documento no lo podemos leer. Sirven la cédula de ciudadanía y el pasaporte de un adulto. Si es otro, escríbelo a mano.',
};

const esFallo = (estado: EstadoCamara): estado is FalloCamara => estado in FALLOS;

/** Lee sola en cuanto el código queda nítido en el marco; escribirlo a mano está siempre a un toque. */
export function CamaraDocumento({
  camara,
  alEscribir,
  ...avisos
}: {
  readonly camara: CamaraCodigos;
  readonly alLeer: (leido: DocumentoLeido) => void;
  readonly alCerrar: () => void;
  readonly alEscribir: () => void;
}) {
  const { refVideo, estado, deFrente, reintentar } = useCamaraDocumento(camara, avisos);
  return (
    <>
      {esFallo(estado) ? (
        <Fallo fallo={estado}>
          {estado === 'sin-camara' ? null : <Boton onClick={reintentar}>Reintentar</Boton>}
        </Fallo>
      ) : (
        <>
          <p data-foco-inicial tabIndex={-1} className="outline-none">
            Muestra el reverso de la cédula o la página con foto del pasaporte. El código de barras
            o los renglones con <span aria-hidden="true">&lt;&lt;&lt;</span>
            <span className="sr-only">signos de menor que</span> deben verse completos, de lado a
            lado del marco. La foto no se guarda ni se envía.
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
