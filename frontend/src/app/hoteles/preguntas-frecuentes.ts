/** Respuestas cortas y verificables: si algo cambia en el producto, se corrige aquí. */
export const PREGUNTAS: readonly { readonly pregunta: string; readonly respuesta: string }[] = [
  { pregunta: '¿Cuánto cuesta?', respuesta: 'Hoy, nada. No te pedimos tarjeta.' },
  {
    pregunta: '¿Qué necesito para registrarme?',
    respuesta:
      'El NIT y la razón social, el nombre y la ciudad del hotel, y tu nombre, correo y una contraseña. Al entrar por primera vez conectas una app gratuita, como Google Authenticator, que te da un código para entrar.',
  },
  {
    pregunta: '¿Se conecta con Booking?',
    respuesta:
      'Todavía no. Anota esas reservas también aquí para que la disponibilidad sea la real.',
  },
  {
    pregunta: '¿Puedo cancelar una reserva?',
    respuesta:
      'Sí. La app te dice si corresponde cobrar según tus políticas, y la habitación queda libre al instante. El cobro lo haces tú.',
  },
  {
    pregunta: '¿De quién son los datos?',
    respuesta:
      'De tu hotel. Ningún otro hotel los ve. El documento del huésped se guarda cifrado y su autorización queda registrada.',
  },
  {
    pregunta: '¿Y si se va el internet?',
    respuesta: 'Necesitas conexión para consultar y reservar.',
  },
  {
    pregunta: '¿Sirve si tengo varias sedes?',
    respuesta: 'Sí, con la misma cuenta. Tú decides quién entra a cada una.',
  },
];
