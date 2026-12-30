import type { SVGProps } from 'react';

import { cn } from './cn';

/**
 * Trazos de 24×24 con línea de 1,75 px y puntas redondas: un solo estilo de icono en toda la app.
 * Se dibujan aquí (sin librería) para no cargar cientos de iconos que nadie usa.
 */
const TRAZOS = {
  check: 'M5 12.5l4.5 4.5L19 7.5',
  alerta:
    'M12 8v5M12 16.5v.01M10.3 3.9L2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  info: 'M12 11v6M12 7.5v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  error: 'M12 7.5v5.5M12 16.5v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  exito: 'M8 12.5l2.5 2.5L16 9.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  neutro: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  sol: 'M12 3v1.5M12 19.5V21M4.6 4.6l1.1 1.1M18.3 18.3l1.1 1.1M3 12h1.5M19.5 12H21M4.6 19.4l1.1-1.1M18.3 5.7l1.1-1.1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  luna: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  letra: 'M4 18l5-12 5 12M5.7 14h6.6M16 18v-6.5M16 11.5a2.5 2.5 0 0 1 5 0V18M16 14.5h5',
  ojo: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  ojoCerrado:
    'M3 3l18 18M10.6 5.6A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.6 6.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2',
  buscar: 'M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15.5 15.5L20 20',
  flecha: 'M5 12h14M13 6l6 6-6 6',
  abajo: 'M6 9l6 6 6-6',
  llave: 'M14.5 9.5a5 5 0 1 0-4.1 4.9L12 16h2v2h2v2.5h4.5V18l-6.4-6.4a5 5 0 0 0 .4-2.1zM8 8.5v.01',
  cama: 'M3 18v-8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  caja: 'M4 9.5h16V20H4zM6.5 9.5V4.5h11v5M4 14.5h16M10.5 17.25h3M9.5 7h5',
  grafica: 'M4 20h16M7.5 16v-4M12 16V6M16.5 16V9',
  recibo: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6M9 16h3',
  tarjeta: 'M3.5 6.5h17v11h-17zM3.5 10.5h17M7 14.5h3',
  escudo: 'M12 3l7.5 3v5.5c0 4.5-3.2 8.3-7.5 9.5-4.3-1.2-7.5-5-7.5-9.5V6L12 3zM9 12l2 2 4-4',
  candado: 'M6.5 11h11v9h-11zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  usuario: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4.5 20.5a7.5 7.5 0 0 1 15 0',
  entrar: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l4 4-4 4M14 12H4',
  salir: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10',
  cargando: 'M12 3a9 9 0 1 0 9 9',
  sede: 'M4 21V8l8-5 8 5v13M4 21h16M9 21v-6h6v6M9 10.5h.01M15 10.5h.01',
  equipo:
    'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM3.5 19.5a5.5 5.5 0 0 1 11 0M17 5.5a3 3 0 0 1 0 5.5M18 14a5.5 5.5 0 0 1 3 5.5',
  copiar:
    'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  compartir: 'M12 15V3M7.5 7.5L12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
  descargar: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14',
  subir: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M5 20h14',
  mas: 'M12 5v14M5 12h14',
  menos: 'M5 12h14',
  menu: 'M4 7h16M4 12h16M4 17h16',
  etiqueta: 'M4 4h8l8.4 8.4a2 2 0 0 1 0 2.8l-5.2 5.2a2 2 0 0 1-2.8 0L4 12V4zM8 8v.01',
  calendario:
    'M5 5.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1zM4 10h16M8 3.5v4M16 3.5v4',
  campana: 'M4 17.5a8 8 0 0 1 16 0zM3 20.5h18M12 9.5V6.5M10 6.5h4',
  camara:
    'M8 7l1.5-2.5h5L16 7h3a1.5 1.5 0 0 1 1.5 1.5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V8.5A1.5 1.5 0 0 1 5 7h3zM15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z',
  izquierda: 'M15 6l-6 6 6 6',
  derecha: 'M9 6l6 6-6 6',
  escoba:
    'M20 4l-7.5 7.5M10 9l5 5M10 9c-2.6.2-5 1.4-6.5 3.5l8 8c2.1-1.5 3.3-3.9 3.5-6.5M7 16l2-2M9.5 18.5l2-2',
  prohibido: 'M5.7 5.7l12.6 12.6M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  reloj: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  maletin:
    'M4.5 8h15a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM9 8V5.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V8M3.5 13h17M12 12v2.5',
  lapiz:
    'M4 20l1-4.5L16.5 4a1.8 1.8 0 0 1 2.6 0l.9.9a1.8 1.8 0 0 1 0 2.6L8.5 19 4 20zM14.5 6l3.5 3.5',
} as const;

export type NombreIcono = keyof typeof TRAZOS;

export interface PropiedadesIcono extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  readonly nombre: NombreIcono;
  /** Texto para el lector de pantalla. Sin él, el icono es decorativo y se oculta. */
  readonly titulo?: string;
}

/** Icono del sistema de diseño. Toma el color del texto (currentColor) y mide 1,25 em por defecto. */
export function Icono({ nombre, titulo, className, ...resto }: PropiedadesIcono) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={titulo ? 'img' : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
      focusable="false"
      className={cn('size-[1.25em] shrink-0', className)}
      {...resto}
    >
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
