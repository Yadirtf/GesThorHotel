import { type ErrorDominio, errorDominio } from '@gesthor/dominio';

const MENSAJES = {
  'compania.nit_invalido': 'El NIT debe tener entre 6 y 15 números, sin letras',
  'compania.nit_digito': 'El dígito de verificación no corresponde a ese NIT',
  'compania.razon_social_invalida': 'Escribe la razón social como aparece en el RUT',
  'compania.correo_invalido': 'Escribe un correo válido y sin tildes, como pagos@empresa.com',
  'compania.telefono_invalido': 'Escribe los 10 números del teléfono, con el 60 si es fijo',
  'compania.sin_contacto': 'Escribe el correo o el teléfono: sin uno no podrás cobrarle',
  'compania.plazo_invalido': 'Escribe cuántos días le das, entre 1 y 90',
  'compania.cupo_invalido': 'Escribe un tope en pesos, sin centavos, de hasta $ 1.000.000.000',
  'compania.no_encontrada': 'No encontramos esa empresa',
  'compania.nit_en_uso': 'Ya tienes una empresa con ese NIT',
  'compania.nit_archivada': 'Ya la tienes, pero está archivada',
  'compania.id_en_uso': 'Esta empresa ya se registró con otros datos. Recarga la página para verla',
  'compania.tope_alcanzado': 'Llegaste a 1.000 empresas, contando las archivadas',
  'compania.version_vieja': 'Alguien más cambió esta empresa. Revísala y guarda otra vez',
  'compania.con_saldo': 'Todavía le debe al hotel: no se puede archivar hasta que esté en cero',
  'compania.credito_solo_dueno': 'El crédito de las empresas lo decide el dueño',
  'compania.archivada': 'Está archivada. Vuelve a usarla antes de cambiar sus datos',
} as const;

export type CodigoErrorCompanias = keyof typeof MENSAJES;
export type ErrorCompanias = ErrorDominio<CodigoErrorCompanias>;

export const errorCompanias = (codigo: CodigoErrorCompanias): ErrorCompanias =>
  errorDominio(codigo, MENSAJES[codigo]);
