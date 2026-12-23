import { Logger, Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../compartido/aplicacion/puertos/reloj';
import {
  EJECUTOR_IDENTIDAD,
  type EjecutorIdentidad,
} from '../../compartido/infraestructura/base-datos/ejecutor-identidad';
import { Semaforo } from '../../compartido/infraestructura/concurrencia/semaforo';
import { IdentidadModule } from '../identidad';
import { ContarPaso } from './aplicacion/contar-paso';
import { CONTEO_PASOS, type ConteoPasos } from './aplicacion/puertos/conteo-pasos';
import { ConteoPasosPg } from './infraestructura/conteo-pasos-pg';
import { ConsolaConversionController } from './presentacion/consola-conversion.controller';
import { PasosController } from './presentacion/pasos.controller';

const sinBase = (): Promise<never> => Promise.reject(new Error('Sin base de datos configurada'));
/** De las diez conexiones de la API, los conteos usan dos como mucho; los que sobran no hacen fila. */
const TURNOS = { maximo: 2, enEspera: 0, esperaMs: 1000 };

/** Composición de la conversión del armador (#83, ADR-0022). Importa identidad por su verificador de operadores. */
@Module({
  imports: [IdentidadModule],
  controllers: [PasosController, ConsolaConversionController],
  providers: [
    {
      provide: CONTEO_PASOS,
      inject: [EJECUTOR_IDENTIDAD],
      useFactory: (ejecutor: EjecutorIdentidad | null): ConteoPasos =>
        ejecutor ? new ConteoPasosPg(ejecutor) : { sumar: sinBase, totales: sinBase },
    },
    {
      provide: ContarPaso,
      inject: [CONTEO_PASOS, RELOJ],
      useFactory: (conteo: ConteoPasos, reloj: Reloj) => {
        const registro = new Logger('Conversion');
        return new ContarPaso(conteo, new Semaforo(TURNOS), reloj, (n) => {
          registro.warn(`Pasos sin contar por carga: ${n}`);
        });
      },
    },
  ],
})
export class ConversionModule {}
