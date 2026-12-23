import type { TipoDocumento } from '@gesthor/dominio';

import type { Canal, DocumentoOculto, Encontrado, ErrorHuespedes } from '../dominio/huespedes';

export const ETIQUETA_DOCUMENTO: Readonly<Record<TipoDocumento, string>> = {
  cc: 'Cédula de ciudadanía',
  ce: 'Cédula de extranjería',
  ppt: 'Permiso por Protección Temporal (PPT)',
  pasaporte: 'Pasaporte',
};

export const textoDocumento = ({ tipo, terminaEn }: DocumentoOculto): string =>
  terminaEn === null
    ? ETIQUETA_DOCUMENTO[tipo]
    : `${ETIQUETA_DOCUMENTO[tipo]} terminada en ${terminaEn}`.replace(
        /^(Pasaporte|Permiso.*) terminada/,
        '$1 terminado',
      );

/** Lo justo para reconocer a la persona: el documento y el celular, solo el final. */
export const detallesDe = ({ documento, telefonoTerminaEn }: Encontrado): readonly string[] => [
  documento ? textoDocumento(documento) : 'Sin documento',
  ...(telefonoTerminaEn ? [`Celular terminado en ${telefonoTerminaEn}`] : []),
];

export const ETIQUETA_CANAL: Readonly<Record<Canal, string>> = {
  presencial: 'En persona',
  telefono: 'Por teléfono',
  whatsapp: 'Por WhatsApp',
};

/** «+573001234567» → «300 123 4567»; el de otro país, con su indicativo. */
export const textoTelefono = (telefono: string): string =>
  telefono.replace(/^\+57(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');

export function mensajeErrorHuespedes(error: ErrorHuespedes): { titulo: string; detalle: string } {
  switch (error.tipo) {
    case 'sin-permiso':
      return {
        titulo: 'No tienes permiso para hacer esto',
        detalle: 'Pídele al dueño que revise tu rol.',
      };
    case 'no-encontrado':
      return { titulo: 'No encontramos esa ficha', detalle: 'Vuelve a buscar al huésped.' };
    case 'ya-registrado':
      return {
        titulo: 'Ese documento ya está registrado',
        detalle: 'Este huésped ya tiene una ficha en tu hotel.',
      };
    case 'ya-guardada':
      return {
        titulo: 'Ya habíamos guardado esta ficha',
        detalle: 'Quedó con lo que escribiste la primera vez. Ábrela y corrige lo que falte.',
      };
    case 'cambio-otro':
      return {
        titulo: 'Alguien más cambió esta ficha',
        detalle: 'Lo que escribiste sigue aquí. Revísalo y guarda otra vez.',
      };
    case 'texto-viejo':
      return {
        titulo: 'El texto de la autorización cambió',
        detalle: 'Léele el nuevo y pregúntale otra vez si autoriza.',
      };
    case 'rechazado':
      return { titulo: 'No se pudo hacer', detalle: `${error.mensaje}.` };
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
