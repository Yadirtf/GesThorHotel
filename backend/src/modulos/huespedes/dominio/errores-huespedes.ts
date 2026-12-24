import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

const MENSAJES = {
  'huesped.nombres_invalidos': 'Escribe los nombres como aparecen en el documento',
  'huesped.apellidos_invalidos': 'Escribe los apellidos como aparecen en el documento',
  'huesped.telefono_invalido':
    'Escribe los 10 números del celular, o empieza con + si es de otro país',
  'huesped.documento_invalido': 'Revisa el número: no corresponde a ese tipo de documento',
  'huesped.sin_identificar':
    'Escribe el documento o el celular: sin uno no se puede encontrar después',
  'huesped.busqueda_invalida': 'Escribe el número del documento o el celular completo',
  'huesped.nombre_invalido': 'Escribe al menos 3 letras del nombre o del apellido, sin números',
  'huesped.no_encontrado': 'No encontramos esa ficha',
  'huesped.sin_documento': 'Esta ficha no tiene documento',
  'huesped.documento_en_uso': 'Ese documento ya está registrado',
  'huesped.id_en_uso': 'Esta ficha ya se creó con otros datos. Recarga la página para verla',
  'huesped.version_vieja':
    'Alguien cambió esta ficha hace un momento. Ábrela de nuevo para ver los datos actuales',
  'huesped.sin_autorizacion': 'Este huésped retiró su autorización: su ficha está bloqueada',
  'huesped.compania_no_encontrada': 'No encontramos esa empresa',
  'huesped.compania_archivada': 'Esa empresa se archivó. Elige otra',
  'huesped.registro_cerrado': 'El registro de huéspedes todavía no está disponible',
  'huesped.cifrado_no_disponible':
    'No podemos leer ni guardar documentos en este momento. Intenta más tarde',
  'autorizacion.sin_contacto':
    'El dueño debe poner el contacto para datos personales antes de registrar huéspedes',
  'autorizacion.version_vieja':
    'El texto de la autorización cambió. Léele el nuevo antes de guardar',
  'autorizacion.cambio_reciente':
    'Alguien cambió esta autorización hace un momento. Revisa la ficha antes de seguir',
  'autorizacion.no_cubre_compania':
    'Lo que autorizó no incluye por cuál empresa viene. Léele el texto nuevo antes de asociarla',
  'autorizacion.falta_telefono': 'Escribe el celular al que le envías la autorización',
  'contacto.correo_invalido': 'Escribe un correo válido y sin tildes, como datos@hotel.com',
  'contacto.telefono_invalido': 'Escribe los 10 números del teléfono, con el 60 si es fijo',
  'contacto.cambio_reciente':
    'Alguien cambió el contacto hace un momento. Recarga la página para verlo',
} as const;

export type CodigoErrorHuespedes = keyof typeof MENSAJES;
export type ErrorHuespedes = ErrorDominio<CodigoErrorHuespedes>;

/** El mensaje nunca repite lo que se escribió: puede ser un número de documento. */
export const errorHuespedes = (codigo: CodigoErrorHuespedes): ErrorHuespedes =>
  errorDominio(codigo, MENSAJES[codigo]);
