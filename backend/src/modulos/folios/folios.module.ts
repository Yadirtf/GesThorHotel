import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_EMPRESA,
  type EjecutorEmpresa,
} from '../../compartido/infraestructura/base-datos/ejecutor-empresa';
import { CUENTA_DE_RESERVA, type CuentaDeReserva, ReservasModule } from '../reservas';
import { AnularMovimiento } from './aplicacion/anular-movimiento';
import { CargarConsumo } from './aplicacion/cargar-consumo';
import { ConsultarFolio } from './aplicacion/consultar-folio';
import { REPOSITORIO_FOLIOS, type RepositorioFolios } from './aplicacion/puertos/folios';
import { RegistrarPago } from './aplicacion/registrar-pago';
import { RepositorioFoliosPg } from './infraestructura/repositorio-folios-pg';
import { AnulacionesController } from './presentacion/anulaciones.controller';
import { FoliosController } from './presentacion/folios.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));

/** Composición de la cuenta de cada reserva: consumos, pagos y lo que falta por pagar (#86). */
@Module({
  imports: [ReservasModule],
  controllers: [FoliosController, AnulacionesController],
  providers: [
    {
      provide: REPOSITORIO_FOLIOS,
      inject: [EJECUTOR_EMPRESA, CUENTA_DE_RESERVA],
      useFactory: (
        ejecutor: EjecutorEmpresa | null,
        reservas: CuentaDeReserva,
      ): RepositorioFolios =>
        ejecutor
          ? new RepositorioFoliosPg(ejecutor, reservas)
          : { leer: sinBase, cambiar: sinBase },
    },
    {
      provide: AnularMovimiento,
      inject: [REPOSITORIO_FOLIOS, RELOJ],
      useFactory: (folios: RepositorioFolios, reloj: Reloj) =>
        new AnularMovimiento(folios, reloj, randomUUID),
    },
    ...[ConsultarFolio, CargarConsumo, RegistrarPago].map((Caso) => ({
      provide: Caso,
      inject: [REPOSITORIO_FOLIOS, RELOJ],
      useFactory: (folios: RepositorioFolios, reloj: Reloj) => new Caso(folios, reloj),
    })),
  ],
})
export class FoliosModule {}
