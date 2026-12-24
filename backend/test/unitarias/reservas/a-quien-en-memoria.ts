import { QuienResponde } from '../../../src/modulos/reservas/aplicacion/quien-responde';
import type {
  HuespedConocido,
  LeerCompania,
  NombresDeCompanias,
  NombresDeHuespedes,
} from '../../../src/modulos/reservas/aplicacion/puertos/nombres';

export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const [ANA, RETIRADO, ANDINOS] = [uuid(301), uuid(302), uuid(401)] as const;

/** A quién se le vende: Ana autorizó, Luis retiró su autorización, y hay una empresa activa y una archivada. */
export function aQuienEnMemoria() {
  const autorizado = { nombre: 'Ana Pérez', autoriza: true, cubreCompania: true };
  const conocidos: readonly (readonly [string, HuespedConocido])[] = [
    [ANA, autorizado],
    [RETIRADO, { nombre: 'Luis', autoriza: false, cubreCompania: false }],
  ];
  const companias = [
    {
      companiaId: ANDINOS,
      razonSocial: 'Transportes Andinos',
      nit: '900123456-8',
      archivada: false,
    },
    { companiaId: uuid(402), razonSocial: 'Archivada', nit: '800197268-4', archivada: true },
  ];
  const huespedes: NombresDeHuespedes = {
    leer: (_, ids) => Promise.resolve(new Map(conocidos.filter(([id]) => ids.includes(id)))),
  };
  const nombresCompanias: NombresDeCompanias = {
    leer: () => Promise.resolve(new Map(companias.map((c) => [c.companiaId, c.razonSocial]))),
  };
  const leerCompania: LeerCompania = (_, id) =>
    Promise.resolve(companias.find((c) => c.companiaId === id) ?? null);
  const quienResponde = new QuienResponde(huespedes, leerCompania);
  return { autorizado, companias, quienResponde, huespedes, nombresCompanias, leerCompania };
}
