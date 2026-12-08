import { PanelFacturas } from '../funcionalidades/facturas';
import { repositorioReservasHttp } from '../funcionalidades/reservas/composicion';

export const repositorio = repositorioReservasHttp;

export function Aplicacion() {
  return <PanelFacturas />;
}
