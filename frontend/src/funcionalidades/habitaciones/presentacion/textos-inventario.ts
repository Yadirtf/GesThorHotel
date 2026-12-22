import {
  type Amenidad,
  type Camas,
  CLASES_CAMA,
  type ClaseCama,
  type ErrorInventario,
  type TipoHabitacion,
} from '../dominio/inventario';

const CAMAS: Readonly<Record<ClaseCama, readonly [una: string, varias: string]>> = {
  sencilla: ['sencilla', 'sencillas'],
  semidoble: ['semidoble', 'semidobles'],
  doble: ['doble', 'dobles'],
  queen: ['queen', 'queen'],
  king: ['king', 'king'],
  camarote: ['camarote', 'camarotes'],
  'sofa-cama': ['sofá cama', 'sofás cama'],
};

/** «Sencilla», «Sofá cama»: para el contador de cada clase. */
export const etiquetaCama = (clase: ClaseCama): string => {
  const [una] = CAMAS[clase];
  return una.charAt(0).toLocaleUpperCase('es-CO') + una.slice(1);
};

export const ETIQUETA_AMENIDAD: Readonly<Record<Amenidad, string>> = {
  'aire-acondicionado': 'Aire acondicionado',
  ventilador: 'Ventilador',
  'agua-caliente': 'Agua caliente',
  'bano-privado': 'Baño privado',
  televisor: 'Televisor',
  nevera: 'Nevera',
  cocineta: 'Cocineta',
  'caja-fuerte': 'Caja fuerte',
  balcon: 'Balcón',
  vista: 'Buena vista',
  jacuzzi: 'Jacuzzi',
  accesible: 'Accesible en silla de ruedas',
};

const LISTA = new Intl.ListFormat('es-CO', { type: 'conjunction' });
export const enLista = (cosas: readonly string[]): string => LISTA.format(cosas);

/** «1 doble y 2 sencillas». */
export const textoCamas = (camas: Camas): string =>
  enLista(
    CLASES_CAMA.flatMap((clase) => {
      const cuantas = camas[clase] ?? 0;
      const [una, varias] = CAMAS[clase];
      return cuantas > 0 ? [`${cuantas} ${cuantas === 1 ? una : varias}`] : [];
    }),
  );

export const textoPersonas = (n: number): string => (n === 1 ? '1 persona' : `${n} personas`);
export const textoHabitaciones = (n: number): string =>
  n === 1 ? '1 habitación' : `${n} habitaciones`;

export const textoTipo = (tipo: TipoHabitacion): string =>
  `${textoPersonas(tipo.capacidad)} · ${textoCamas(tipo.camas)}`;

export function mensajeErrorInventario(error: ErrorInventario): {
  titulo: string;
  detalle: string;
} {
  switch (error.tipo) {
    case 'sin-permiso':
      return {
        titulo: 'Las habitaciones las organiza el administrador',
        detalle: 'Si falta una o hay un dato por corregir, pídeselo.',
      };
    case 'no-encontrado':
      return {
        titulo: 'Eso ya no existe en esta sede',
        detalle: 'Alguien lo eliminó hace un momento. La lista ya está al día.',
      };
    case 'rechazado':
      return { titulo: 'No se pudo hacer ese cambio', detalle: error.mensaje };
    case 'datos':
      return { titulo: 'Revisa lo que escribiste', detalle: 'Hay datos marcados más abajo.' };
    case 'sin-conexion':
      return { titulo: 'No hay conexión', detalle: 'Revisa tu internet y vuelve a intentarlo.' };
    case 'inesperado':
      return {
        titulo: 'Algo salió mal de nuestro lado',
        detalle: 'Vuelve a intentarlo en un momento. Si sigue pasando, escríbenos a soporte.',
      };
  }
}
