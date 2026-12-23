/** Número público de atención a hoteles, dado por el dueño del producto para esta página. */
export const WHATSAPP_VISIBLE = '318 475 0620';

const NUMERO_INTERNACIONAL = `57${WHATSAPP_VISIBLE.replaceAll(' ', '')}`;
const SALUDO = 'Hola, quiero conocer GesThorHotel para mi hotel.';

/** Abre la conversación con el mensaje ya escrito: la persona solo toca enviar. */
export const enlaceWhatsappCon = (mensaje: string): string =>
  `https://wa.me/${NUMERO_INTERNACIONAL}?text=${encodeURIComponent(mensaje)}`;

export const ENLACE_WHATSAPP = enlaceWhatsappCon(SALUDO);
