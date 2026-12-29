import type { Provider } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { CerrarEstadia } from '../aplicacion/cerrar-estadia';
import { REPOSITORIO_FOLIOS, type RepositorioFolios } from '../aplicacion/puertos/folios';
import { ReabrirEstadia } from '../aplicacion/reabrir-estadia';
import { SalirAntes } from '../aplicacion/salir-antes';

/** El check-out, deshacerlo e irse antes (#102, ADR-0035 y 0036). */
export const PROVEEDORES_SALIDAS: readonly Provider[] = [
  CerrarEstadia,
  ReabrirEstadia,
  SalirAntes,
].map((Caso) => ({
  provide: Caso,
  inject: [REPOSITORIO_FOLIOS, RELOJ],
  useFactory: (folios: RepositorioFolios, reloj: Reloj) => new Caso(folios, reloj),
}));
