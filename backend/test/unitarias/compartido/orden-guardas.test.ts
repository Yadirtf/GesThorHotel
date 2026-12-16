import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../../../src/app.module';
import { EmpresasModule } from '../../../src/modulos/empresas';
import { IdentidadModule } from '../../../src/modulos/identidad';

/**
 * NestJS corre las guardas globales (APP_GUARD) en el orden en que registra sus módulos. La autorización
 * (empresas) lee la sesión que deja la autenticación (identidad), así que identidad va antes (ADR-0013).
 * Si alguien reordena los imports, la API fallaría cerrada (todo 401), y esta prueba lo avisa antes.
 */
describe('orden de las guardas globales', () => {
  it('la autenticación se registra antes que la autorización', () => {
    const modulos = Reflect.getMetadata('imports', AppModule) as unknown[];
    const identidad = modulos.indexOf(IdentidadModule);
    const empresas = modulos.indexOf(EmpresasModule);
    expect(identidad).toBeGreaterThanOrEqual(0);
    expect(empresas).toBeGreaterThan(identidad);
  });
});
