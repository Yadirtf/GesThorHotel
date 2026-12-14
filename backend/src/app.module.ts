import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { BaseDatosModule } from './compartido/infraestructura/base-datos/base-datos.module';
import { BordeModule } from './compartido/infraestructura/borde/borde.module';
import { ConfiguracionModule } from './compartido/infraestructura/configuracion/configuracion.module';
import { EventosModule } from './compartido/infraestructura/eventos/eventos.module';
import { RelojModule } from './compartido/infraestructura/reloj/reloj.module';
import { ObservabilidadModule } from './compartido/infraestructura/observabilidad/observabilidad.module';
import { RegistroModule } from './compartido/infraestructura/registro/registro.module';
import { FiltroErrores } from './compartido/presentacion/filtros/filtro-errores';
import { LimitadorModule } from './compartido/presentacion/seguridad/limitador.module';
import { EmpresasModule } from './modulos/empresas';
import { SaludModule } from './modulos/salud';

/** Raíz de la aplicación: solo reúne módulos. Cada módulo de negocio nuevo se agrega aquí. */
@Module({
  imports: [
    ConfiguracionModule,
    RegistroModule,
    RelojModule,
    ObservabilidadModule,
    BaseDatosModule,
    EventosModule,
    BordeModule,
    LimitadorModule,
    SaludModule,
    EmpresasModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: FiltroErrores }],
})
export class AppModule {}
