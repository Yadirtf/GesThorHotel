import { Nit } from '@gesthor/dominio';

import { textoTelefono } from '@/compartido/dominio/textos-contacto';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import type { VistaNit } from '@/compartido/ui/vista-nit';

import type { Compania, Credito, ErrorCompanias } from '../dominio/companias';

export const textoNit = (nit: string): string => {
  const leido = Nit.deTexto(nit);
  return `NIT ${leido.ok ? leido.valor.aTextoLegible() : nit}`;
};

export const textoCredito = (credito: Credito | null): string => {
  if (!credito) return 'Paga al salir';
  const dias = credito.plazoDias === 1 ? '1 día' : `${credito.plazoDias} días`;
  return `Crédito a ${dias} · ${credito.cupo ? `Tope ${textoDinero(credito.cupo)}` : 'Sin tope'}`;
};

export const textoContacto = ({ correo, telefono }: Compania): string =>
  [correo, telefono && textoTelefono(telefono)].filter(Boolean).join(' · ');

/** Lo que dice el campo NIT mientras se escribe, para confirmarlo contra el RUT de la empresa. */
export function ayudaNit(vista: VistaNit): string {
  switch (vista.estado) {
    case 'vacio':
    case 'incompleto':
      return 'Está en su RUT. Escríbelo sin el dígito de verificación: lo calculamos.';
    case 'valido':
      return vista.sinUltimoDigito
        ? `¿El último número es el dígito de verificación? Si es así, bórralo: el NIT es ${vista.sinUltimoDigito}.`
        : `NIT ${vista.legible}. Revisa que termine igual en su RUT.`;
    case 'digito-incorrecto':
      return `Para ese número, el dígito de verificación es ${vista.esperado}.`;
  }
}

export function mensajeErrorCompanias(error: ErrorCompanias): { titulo: string; detalle: string } {
  switch (error.tipo) {
    case 'sin-permiso':
      return {
        titulo: 'No tienes permiso para hacer esto',
        detalle: 'Pídele al dueño que revise tu rol.',
      };
    case 'no-encontrada':
      return { titulo: 'No encontramos esa empresa', detalle: 'Vuelve a la lista.' };
    case 'cambio-antes':
      return {
        titulo: 'Alguien más cambió esta empresa mientras la editabas',
        detalle:
          'No guardamos lo tuyo para no borrar lo suyo. Al ver cómo quedó se descarta lo que escribiste.',
      };
    case 'repetida':
      return error.archivada
        ? {
            titulo: 'Ya la tienes, pero está archivada',
            detalle: 'Ábrela para volver a usarla. Conserva los datos que tenía.',
          }
        : {
            titulo: 'Ya tienes una empresa con ese NIT',
            detalle: 'Ábrela para ver o cambiar sus datos.',
          };
    case 'rechazado':
      return { titulo: 'No se pudo hacer', detalle: error.mensaje };
    case 'datos':
      return { titulo: 'Revisa lo que escribiste', detalle: 'Hay datos marcados.' };
    case 'sin-conexion':
      return { titulo: 'No hay conexión', detalle: 'Revisa tu internet y vuelve a intentarlo.' };
    case 'inesperado':
      return {
        titulo: 'Algo salió mal de nuestro lado',
        detalle: 'Vuelve a intentarlo en un momento. Si sigue pasando, escríbenos a soporte.',
      };
  }
}
