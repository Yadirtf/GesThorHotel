import { exito } from '@gesthor/dominio';

import { CON_SESION, type Manejadores } from './app-falsa';

/** Empresas y agencias de mentira (#92), como las responde la API. */
export const BUSCAR = 'POST /api/v1/companias/busquedas';
export const REGISTRAR = 'POST /api/v1/companias';
export const UNA = '/api/v1/companias/{companiaId}';
export const idDe = (n: number) => `92000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const VIAJES = {
  companiaId: idDe(1),
  nit: '900373913-4',
  razonSocial: 'Viajes del Putumayo S.A.S.',
  correo: 'pagos@viajes.com' as string | null,
  telefono: '+573001234567' as string | null,
  credito: { plazoDias: 30, cupo: '5000000.00' } as object | null,
  archivada: false,
  version: 1,
};
type Compania = typeof VIAJES;

const acceso = (permisos: readonly string[]) =>
  exito({
    miembroId: 'm1',
    esDueno: false,
    sedes: [{ sedeId: 's1', nombre: 'Centro', rol: 'administrador', permisos, modulos: [] }],
  });

/** Una API que recuerda: archivar, volver a usar y buscar cambian lo que se ve después. */
export function conCompanias(
  iniciales: readonly Compania[],
  permisos: readonly string[] = ['companias.gestionar', 'companias.fiar'],
): Manejadores {
  const guardadas = new Map(iniciales.map((c) => [c.companiaId, c]));
  const cambiar = (id: string | undefined, cambio: Partial<Compania>) => {
    const antes = guardadas.get(id ?? '');
    if (antes) guardadas.set(antes.companiaId, { ...antes, ...cambio, version: antes.version + 1 });
    return exito(guardadas.get(id ?? ''));
  };
  const marcar = (id: string | undefined, archivada: boolean) => {
    cambiar(id, { archivada });
    return exito(undefined);
  };
  return {
    ...CON_SESION,
    'GET /api/v1/mi-acceso': () => acceso(permisos),
    [BUSCAR]: (cuerpo) => {
      const { texto, archivadas } = cuerpo as { texto: string; archivadas: boolean };
      const todas = [...guardadas.values()];
      return exito({
        companias: todas.filter(
          (c) =>
            c.archivada === archivadas &&
            (c.nit.startsWith(texto) || c.razonSocial.toLowerCase().includes(texto.toLowerCase())),
        ),
        hayMas: false,
        hayArchivadas: todas.some((c) => c.archivada),
      });
    },
    [REGISTRAR]: (cuerpo) => {
      const nueva = { ...(cuerpo as Compania), archivada: false, version: 1 };
      guardadas.set(nueva.companiaId, nueva);
      return exito(nueva);
    },
    [`GET ${UNA}`]: (_, p) => exito(guardadas.get(p?.companiaId ?? '')),
    [`PATCH ${UNA}`]: (cuerpo, p) => cambiar(p?.companiaId, cuerpo as Partial<Compania>),
    [`POST ${UNA}/archivar`]: (_, p) => marcar(p?.companiaId, true),
    [`POST ${UNA}/reactivar`]: (_, p) => marcar(p?.companiaId, false),
  };
}
