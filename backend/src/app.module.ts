import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AvisosModule } from './compartido/infraestructura/avisos/avisos.module';
import { BaseDatosModule } from './compartido/infraestructura/base-datos/base-datos.module';
import { BordeModule } from './compartido/infraestructura/borde/borde.module';
import { ConfiguracionModule } from './compartido/infraestructura/configuracion/configuracion.module';
import { EventosModule } from './compartido/infraestructura/eventos/eventos.module';
import { RelojModule } from './compartido/infraestructura/reloj/reloj.module';
import { ObservabilidadModule } from './compartido/infraestructura/observabilidad/observabilidad.module';
import { RegistroModule } from './compartido/infraestructura/registro/registro.module';
import { VerificacionHumanaModule } from './compartido/infraestructura/verificacion-humana/verificacion-humana.module';
import { FiltroErrores } from './compartido/presentacion/filtros/filtro-errores';
import { LimitadorModule } from './compartido/presentacion/seguridad/limitador.module';
import { AuditoriaModule } from './modulos/auditoria';
import { CierreDiaModule } from './modulos/cierre-dia';
import { CobrosModule } from './modulos/cobros';
import { ConsolaModule } from './modulos/consola';
import { ConversionModule } from './modulos/conversion';
import { EmpresasModule } from './modulos/empresas';
import { FoliosModule } from './modulos/folios';
import { HabitacionesModule } from './modulos/habitaciones';
import { CompaniasModule } from './modulos/companias';
import { HuespedesModule } from './modulos/huespedes';
import { IdentidadModule } from './modulos/identidad';
import { InformesModule } from './modulos/informes';
import { LimpiezaModule } from './modulos/limpieza';
import { OfertaModule } from './modulos/oferta';
import { ReservasModule } from './modulos/reservas';
import { SaludModule } from './modulos/salud';
import { SuscripcionesModule } from './modulos/suscripciones';
import { TarifasModule } from './modulos/tarifas';
import { TiempoRealModule } from './modulos/tiempo-real';

/** Raíz de la aplicación: solo reúne módulos. Cada módulo de negocio nuevo se agrega aquí. */
@Module({
  imports: [
    ConfiguracionModule,
    RegistroModule,
    RelojModule,
    ObservabilidadModule,
    AvisosModule,
    BaseDatosModule,
    EventosModule,
    BordeModule,
    LimitadorModule,
    VerificacionHumanaModule,
    // Va aquí aunque empresas también lo importe: registra la guarda global de autenticación (ADR-0012).
    IdentidadModule,
    SaludModule,
    EmpresasModule,
    // Después de empresas: su guarda de módulos lee el acceso que deja la de autorización (ADR-0011).
    SuscripcionesModule,
    HabitacionesModule,
    TarifasModule,
    ReservasModule,
    FoliosModule,
    CierreDiaModule,
    InformesModule,
    LimpiezaModule,
    HuespedesModule,
    CompaniasModule,
    AuditoriaModule,
    OfertaModule,
    CobrosModule,
    ConsolaModule,
    ConversionModule,
    TiempoRealModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: FiltroErrores }],
})
export class AppModule {}
