import { useId, useState, type ChangeEvent, type DragEvent } from 'react';

import { clasesBaseBoton, estilosVarianteBoton, type VarianteBoton } from './boton';
import { cn } from './cn';
import { Icono } from './iconos';
import { AyudaCampo } from './partes-campo';

export interface PropiedadesCampoArchivo {
  /** Lo que hace: «Elegir archivo». */
  readonly etiqueta: string;
  readonly ayuda?: string;
  /** Extensiones y tipos que ofrece el dispositivo; quien lo lee igual debe comprobarlo. */
  readonly acepta: string;
  readonly variante?: Extract<VarianteBoton, 'primario' | 'secundario'>;
  /** Mientras se lee: no admite otro, sin perder el foco. */
  readonly ocupado?: boolean;
  readonly textoOcupado?: string;
  readonly alElegir: (archivo: File) => void;
}

/**
 * Elegir un archivo tocando el botón o soltándolo encima. Es el control nativo del navegador, tapado por su etiqueta:
 * funciona con teclado, con lector de pantalla y abre la galería o los archivos del celular.
 */
export function CampoArchivo({
  etiqueta,
  ayuda,
  acepta,
  variante = 'primario',
  ocupado = false,
  textoOcupado = etiqueta,
  alElegir,
}: PropiedadesCampoArchivo) {
  const id = useId();
  const recibir = (archivos: FileList | null) => {
    const archivo = archivos?.[0];
    if (archivo && !ocupado) alElegir(archivo);
  };
  const { encima, ...zona } = useZonaParaSoltar(recibir);
  return (
    <div
      className={cn(
        'flex flex-col items-start gap-2 rounded-tarjeta border border-dashed border-borde-control p-4 transition-colors',
        encima && 'border-primario bg-superficie-alterna',
      )}
      {...zona}
    >
      <input
        id={id}
        type="file"
        accept={acepta}
        className="peer sr-only"
        aria-describedby={ayuda ? `${id}-ayuda` : undefined}
        aria-disabled={ocupado || undefined}
        onClick={(e) => {
          if (ocupado) e.preventDefault();
        }}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          recibir(e.target.files);
          // Volver a elegir el mismo archivo, ya corregido, también debe contar.
          e.target.value = '';
        }}
      />
      <label
        htmlFor={id}
        className={cn(
          clasesBaseBoton,
          estilosVarianteBoton[variante],
          'w-full cursor-pointer py-2 text-center whitespace-normal peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primario sm:w-auto',
          ocupado && 'cursor-wait opacity-80',
        )}
      >
        <Icono
          nombre={ocupado ? 'cargando' : 'subir'}
          className={cn(ocupado && 'motion-safe:animate-spin')}
        />
        {ocupado ? textoOcupado : etiqueta}
      </label>
      {ayuda ? <AyudaCampo id={`${id}-ayuda`}>{ayuda}</AyudaCampo> : null}
    </div>
  );
}

/** Soltar un archivo encima. Sin `preventDefault` el navegador lo abre y se sale de la app. */
function useZonaParaSoltar(alSoltar: (archivos: FileList) => void) {
  const [encima, setEncima] = useState(false);
  const mover = (dentro: boolean) => (evento: DragEvent) => {
    evento.preventDefault();
    setEncima(dentro);
  };
  return {
    encima,
    onDragOver: mover(true),
    onDragLeave: mover(false),
    onDrop: (evento: DragEvent) => {
      mover(false)(evento);
      alSoltar(evento.dataTransfer.files);
    },
  };
}
