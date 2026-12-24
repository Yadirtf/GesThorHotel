import { exito } from '@gesthor/dominio';

import type { Manejadores } from './app-falsa';
import { conGrupos } from './datos-grupos';
import { ANDINOS, OPCIONES, VIAJES } from './datos-huespedes';
import { conReservas, cotiza, COTIZAR, tipoDe } from './datos-reservas';

const CORPORATIVO = {
  ...{ planId: 'corporativo', nombre: 'Corporativo', convenio: true },
  ...{ suplemento: null, descuento: 10, noReembolsable: false },
};

const ACCESO = 'GET /api/v1/mi-acceso';
const soloAcceso = (permisos: readonly string[]): Manejadores =>
  Object.fromEntries(
    Object.entries(conReservas('companias.ver', ...permisos)).filter(([ruta]) => ruta === ACCESO),
  );

/** Grupos por los que puede responder una empresa (#246): solo Transportes Andinos tiene convenio. */
export const conEmpresas = (otros: Manejadores = {}, ...permisos: string[]): Manejadores => ({
  ...conGrupos(),
  ...soloAcceso(permisos),
  [OPCIONES]: () => exito({ companias: [ANDINOS, VIAJES], hayMas: false }),
  [COTIZAR]: conConvenio(() => true),
  ...otros,
});

export const conConvenio =
  (sigue: () => boolean): Manejadores[string] =>
  (cuerpo, parametros, consulta) => {
    const suyo = sigue() && consulta?.['companiaId'] === ANDINOS.companiaId;
    const planes = suyo ? [{ planId: CORPORATIVO.planId, total: '162000.00' }] : [];
    const tipos = [tipoDe({ libres: 5, planes })];
    return cotiza(tipos, [], null, suyo ? [CORPORATIVO] : [])(cuerpo, parametros, consulta);
  };
