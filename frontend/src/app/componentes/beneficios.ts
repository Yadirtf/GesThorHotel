import type { PuntoMarca } from '@/compartido/ui/disposicion-acceso';

/** Lema de la marca: portada, panel de acceso y página de presentación dicen lo mismo. */
export const LEMA = 'Tu hotel, sin cuaderno y sin reservas cruzadas.';

/** Lo que gana el hotel, en una sola fuente para la portada y el panel de acceso: solo lo que ya funciona. */
export const BENEFICIOS: readonly PuntoMarca[] = [
  {
    icono: 'cama',
    titulo: 'Reservas en la misma llamada',
    texto: 'Ves qué está libre y cuánto vale, también desde el celular.',
  },
  {
    icono: 'etiqueta',
    titulo: 'El precio sale solo',
    texto: 'Según la fecha, la temporada y cuántas personas llegan.',
  },
  {
    icono: 'escudo',
    titulo: 'Tus datos, solo tuyos',
    texto: 'Cada hotel ve únicamente su propia información.',
  },
];
