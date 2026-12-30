/**
 * Textos de la página de presentación (#69). Regla: lo que aún no se puede usar va como «En camino»;
 * cuando una historia lo entregue, se cambia aquí su `listo`.
 */
export interface Momento {
  readonly hora: string;
  readonly situacion: string;
  readonly solucion: string;
  readonly listo: boolean;
}

export const MOMENTOS: readonly Momento[] = [
  {
    hora: '8:00 a. m.',
    situacion: 'Llaman a pedir habitación para el puente.',
    solucion: 'Ves qué queda libre y cuánto vale. Reservas en la misma llamada.',
    listo: true,
  },
  {
    hora: '11:00 a. m.',
    situacion: 'Dos personas quieren la última habitación.',
    solucion: 'La primera reserva la toma. La segunda ya no la puede tomar.',
    listo: true,
  },
  {
    hora: '3:00 p. m.',
    situacion: 'Llegan tres familias y se forma fila.',
    solucion: 'Haces el check-in con los datos que ya guardaste.',
    listo: true,
  },
  {
    hora: '6:00 p. m.',
    situacion: 'Cambia el turno y la caja no cuadra.',
    solucion: 'Cada quien cuenta su caja, y cada cobro tiene nombre y hora.',
    listo: true,
  },
  {
    hora: '9:00 p. m.',
    situacion: 'Alguien cambió el precio del sábado.',
    solucion: 'Como dueño, abres Actividad y ves quién y cuándo.',
    listo: true,
  },
];

export interface Rol {
  readonly nombre: string;
  readonly pregunta: string;
  readonly respuesta: string;
  readonly listo: boolean;
}

export const ROLES: readonly Rol[] = [
  {
    nombre: 'Dueño',
    pregunta: '¿Qué pasó hoy sin mí?',
    respuesta: 'Ves todas tus sedes, los precios y quién cambió qué.',
    listo: true,
  },
  {
    nombre: 'Recepción',
    pregunta: '¿Qué le ofrezco al que llama?',
    respuesta: 'Lo que está libre, su precio y las políticas del hotel.',
    listo: true,
  },
  {
    nombre: 'Ama de llaves',
    pregunta: '¿Qué limpio primero?',
    respuesta: 'Las habitaciones sucias, piso por piso, en el celular.',
    listo: true,
  },
  {
    nombre: 'Contador',
    pregunta: '¿Dónde están las cuentas?',
    respuesta: 'Cierres y facturas para consultar.',
    listo: false,
  },
];

export const PUNTOS_GUIADO: readonly string[] = [
  'Botones que dicen lo que hacen.',
  'Marcas el equipo de recepción como compartido y cada quien entra con su PIN de 6 números.',
  'Si nadie usa ese equipo compartido en 15 minutos, la sesión se cierra.',
];

export interface GrupoPlan {
  readonly titulo: string;
  readonly incluye: readonly string[];
  readonly listo: boolean;
}

export const GRUPOS_PLAN: readonly GrupoPlan[] = [
  {
    titulo: 'Ya lo tienes',
    incluye: [
      'Habitaciones y sedes',
      'Precios, temporadas, estancia mínima y planes',
      'Crear, ver y cancelar reservas',
      'Calendario de habitaciones y llegadas del día',
      'Check-in, también sin reserva, y check-out',
      'Cuenta de cada reserva: consumos y pagos',
      'Cierre de caja por turno y cierre del día',
      'Limpieza en vivo y reparto entre camareras',
      'Huéspedes',
      'Equipo y registro de actividad',
    ],
    listo: true,
  },
  {
    titulo: 'Vendrá incluido',
    incluye: ['Reporte de huéspedes (TRA)'],
    listo: false,
  },
  {
    titulo: 'Podrás agregarlo',
    incluye: [
      'Factura electrónica',
      'Restaurante y tienda',
      'Lavandería',
      'Booking y otros canales',
      'Reservas desde tu web',
    ],
    listo: false,
  },
];

export const PASOS_FACTURA: readonly { readonly titulo: string; readonly detalle: string }[] = [
  { titulo: 'Eliges a nombre de quién.', detalle: 'Del huésped o de su empresa.' },
  { titulo: 'Revisas la cuenta.', detalle: 'Lo consumido ya está ahí.' },
  {
    titulo: 'La enviamos a la DIAN.',
    detalle: 'Por medio de CONTA, el servicio de facturación.',
  },
];

export const COMPARACION: readonly {
  readonly tema: string;
  readonly antes: string;
  readonly ahora: string;
}[] = [
  {
    tema: 'Qué está libre',
    antes: 'Pasas hojas y preguntas.',
    ahora: 'Eliges las fechas y lo ves.',
  },
  {
    tema: 'Precio de temporada',
    antes: 'Lo recuerda una persona.',
    ahora: 'Sale solo, según la fecha y las personas.',
  },
  {
    tema: 'Datos del huésped',
    antes: 'Los copias otra vez.',
    ahora: 'Si ya vino, lo buscas y listo.',
  },
  {
    tema: 'Quién hizo el cambio',
    antes: 'Nadie sabe.',
    ahora: 'Queda con nombre y hora.',
  },
];
