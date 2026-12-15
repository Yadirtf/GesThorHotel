import type { PuntoMarca } from '@/compartido/ui/disposicion-acceso';

/** Lema de la marca: portada y panel de acceso dicen lo mismo. */
export const LEMA = 'Tu hotel en orden, de la reserva a la factura.';

/**
 * Lo que gana el hotel, en una sola fuente para la portada y el panel de acceso. Habla de lo que el
 * producto busca resolver, sin prometer como hecho lo que aún no existe.
 */
export const BENEFICIOS: readonly PuntoMarca[] = [
  {
    icono: 'cama',
    titulo: 'Recepción en pocos toques',
    texto: 'Pensado para reservas, llegadas y salidas también desde el celular.',
  },
  {
    icono: 'recibo',
    titulo: 'Facturación electrónica',
    texto: 'Diseñado para las reglas de la DIAN desde el primer día.',
  },
  {
    icono: 'escudo',
    titulo: 'Tus datos, solo tuyos',
    texto: 'Cada hotel ve únicamente su propia información.',
  },
];
