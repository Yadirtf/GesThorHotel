import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { CreditoDeCompaniaPg } from '../../src/modulos/companias/infraestructura/credito-de-compania-pg';
import { sedeVendiblePg } from '../../src/modulos/empresas/infraestructura/sede-vendible-pg';
import { RepositorioFoliosPg } from '../../src/modulos/folios/infraestructura/repositorio-folios-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { CierreDeEstadiaPg } from '../../src/modulos/reservas/infraestructura/cierre-de-estadia-pg';
import { FACTURACION_PENDIENTE } from '../../src/modulos/folios/infraestructura/facturacion-pendiente';
import { cuentaDeReservaPg } from '../../src/modulos/reservas/infraestructura/cuenta-de-reserva-pg';

/** Las cuentas sobre la base real, como las arma el módulo. */
export const foliosPg = (ejecutor: EjecutorEmpresa) =>
  new RepositorioFoliosPg(
    ejecutor,
    cuentaDeReservaPg,
    new CreditoDeCompaniaPg(ejecutor),
    sedeVendiblePg,
    new CierreDeEstadiaPg(habitacionesVendiblesPg),
    FACTURACION_PENDIENTE,
  );
