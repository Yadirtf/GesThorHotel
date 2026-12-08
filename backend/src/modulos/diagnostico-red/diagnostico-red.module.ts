import { Module } from '@nestjs/common';
import { DiagnosticoRedController } from './presentacion/diagnostico-red.controller';

/** TEMPORAL (#51): se borra junto con su controlador al fijar trust proxy. */
@Module({ controllers: [DiagnosticoRedController] })
export class DiagnosticoRedModule {}
