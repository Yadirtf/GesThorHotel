import type { Responsable } from './responsable';

/**
 * Lo que se le lee o se le envía al huésped antes de guardar sus datos (Ley 1581). Un texto publicado no se edita: una
 * prueba guarda su huella. Para cambiarlo se agrega otra versión, con su fecha, y se cambia la vigente.
 */
export const TEXTOS_AUTORIZACION: Readonly<Record<string, string>> = {
  '2026-12-22': `{razonSocial}, NIT {nit}, es responsable de sus datos. Con su permiso guardamos su nombre, su documento de identidad y, si lo da, su celular, para:

- hacer y atender sus reservas y estadías en nuestras sedes, y comunicarnos con usted sobre ellas;
- cobrar y facturar;
- cumplir los registros y reportes que la ley exige a los hoteles.

No los usamos para publicidad ni los vendemos. Los guarda por nosotros un proveedor de tecnología, que puede tener servidores fuera de Colombia.

Usted puede conocer, actualizar y corregir sus datos, pedir prueba de esta autorización, saber cómo los hemos usado, retirar su permiso y pedir que los borremos, salvo los que la ley nos obligue a conservar. También puede presentar quejas ante la Superintendencia de Industria y Comercio. Escríbanos a {correo} o llámenos al {telefono}.

No le pedimos datos sensibles, como salud, religión o huellas. Si algún día hicieran falta, le preguntaremos aparte y no estará obligado a darlos.

¿Nos autoriza?`,
  // Agrega la empresa o agencia por la que viene (#92).
  '2026-12-24': `{razonSocial}, NIT {nit}, es responsable de sus datos. Con su permiso guardamos su nombre y su documento de identidad; si lo da, su celular; y, si viene por una empresa o agencia, cuál, para:

- hacer y atender sus reservas y estadías en nuestras sedes, y comunicarnos con usted sobre ellas;
- cobrar y facturar;
- cumplir los registros y reportes que la ley exige a los hoteles.

No los usamos para publicidad ni los vendemos. Los guarda por nosotros un proveedor de tecnología, que puede tener servidores fuera de Colombia.

Usted puede conocer, actualizar y corregir sus datos, pedir prueba de esta autorización, saber cómo los hemos usado, retirar su permiso y pedir que los borremos, salvo los que la ley nos obligue a conservar. También puede presentar quejas ante la Superintendencia de Industria y Comercio. Escríbanos a {correo} o llámenos al {telefono}.

No le pedimos datos sensibles, como salud, religión o huellas. Si algún día hicieran falta, le preguntaremos aparte y no estará obligado a darlos.

¿Nos autoriza?`,
  // Agrega la firma de la hoja de llegada (#98).
  '2026-12-25': `{razonSocial}, NIT {nit}, es responsable de sus datos. Con su permiso guardamos su nombre y su documento de identidad; si lo da, su celular; si viene por una empresa o agencia, cuál; y, si quiere firmar su hoja de llegada en pantalla, esa firma, para:

- hacer y atender sus reservas y estadías en nuestras sedes, y comunicarnos con usted sobre ellas;
- dejar constancia de su llegada;
- cobrar y facturar;
- cumplir los registros y reportes que la ley exige a los hoteles.

No los usamos para publicidad ni los vendemos. Los guarda por nosotros un proveedor de tecnología, que puede tener servidores fuera de Colombia.

Usted puede conocer, actualizar y corregir sus datos, pedir prueba de esta autorización, saber cómo los hemos usado, retirar su permiso y pedir que los borremos, salvo los que la ley nos obligue a conservar. También puede presentar quejas ante la Superintendencia de Industria y Comercio. Escríbanos a {correo} o llámenos al {telefono}.

No le pedimos datos sensibles, como salud, religión o huellas. Si algún día hicieran falta, le preguntaremos aparte y no estará obligado a darlos.

Firmar es voluntario: si no quiere, se aloja igual. De su firma guardamos solo el dibujo o el nombre que escriba. No medimos cómo firma ni la usamos para reconocerlo.

¿Nos autoriza?`,
};

export const VERSION_VIGENTE = '2026-12-25';

/** Las que nombran la empresa o agencia. Van una por una: una versión futura podría quitarla. */
const CUBREN_COMPANIA: ReadonlySet<string> = new Set(['2026-12-24', '2026-12-25']);
/** Si quien aceptó ese texto autorizó guardar por cuál empresa viene. */
export const cubreCompania = (version: string): boolean => CUBREN_COMPANIA.has(version);

/** Las que nombran la firma de la hoja de llegada, también una por una. */
const CUBREN_FIRMA: ReadonlySet<string> = new Set(['2026-12-25']);
/** Si quien aceptó ese texto autorizó guardar su firma. */
export const cubreFirma = (version: string): boolean => CUBREN_FIRMA.has(version);

/** El texto con los datos del hotel. null si esa versión no existe. */
export function textoAutorizacion(version: string, responsable: Responsable): string | null {
  const plantilla = Object.hasOwn(TEXTOS_AUTORIZACION, version)
    ? TEXTOS_AUTORIZACION[version]
    : undefined;
  if (plantilla === undefined) return null;
  const { razonSocial, nit, correo, telefono } = responsable;
  const datos: Readonly<Record<string, string>> = { razonSocial, nit, correo, telefono };
  return plantilla.replace(/\{(\w+)\}/g, (hueco, dato: string) => datos[dato] ?? hueco);
}
