import { beforeAll, describe, expect, it } from 'vitest';
import { cruzarDependencias, type ResultadoCruce } from './ejecutar-reglas';

const RESERVAS = 'src/modulos/reservas';
const COMPARTIDO = 'src/compartido';

/** Cada regla de .dependency-cruiser.cjs con el fixture que la rompe a propósito. */
const CASOS: readonly { regla: string; desde: string; severidad?: string }[] = [
  { regla: 'dominio-puro', desde: `${RESERVAS}/dominio/viola-dominio-puro.ts` },
  {
    regla: 'aplicacion-sin-detalles',
    desde: `${RESERVAS}/aplicacion/viola-aplicacion-sin-detalles.ts`,
  },
  {
    regla: 'infraestructura-sin-presentacion',
    desde: `${RESERVAS}/infraestructura/viola-infraestructura-sin-presentacion.ts`,
  },
  {
    regla: 'presentacion-sin-infraestructura',
    desde: `${RESERVAS}/presentacion/viola-presentacion-sin-infraestructura.ts`,
  },
  {
    regla: 'modulos-solo-por-api-publica',
    desde: 'src/modulos/facturas/aplicacion/viola-api-publica.ts',
  },
  {
    regla: 'compartido-no-conoce-modulos',
    desde: `${COMPARTIDO}/infraestructura/viola-compartido-conoce-modulos.ts`,
  },
  {
    regla: 'compartido-capas-(infraestructura|presentacion)',
    desde: `${COMPARTIDO}/aplicacion/viola-compartido-capas.ts`,
  },
  {
    regla: 'solo-capas-conocidas-en-modulos',
    desde: `${RESERVAS}/utilidades/viola-capa-desconocida-modulo.ts`,
  },
  {
    regla: 'solo-capas-conocidas-en-compartido',
    desde: `${COMPARTIDO}/utilidades/viola-capa-desconocida-compartido.ts`,
  },
  { regla: 'orm-solo-en-infraestructura', desde: `${RESERVAS}/presentacion/viola-orm.ts` },
  { regla: 'driver-solo-en-base-datos', desde: `${RESERVAS}/infraestructura/viola-driver.ts` },
  { regla: 'pool-solo-en-base-datos', desde: `${RESERVAS}/infraestructura/viola-pool.ts` },
  { regla: 'index-sin-detalles', desde: `${RESERVAS}/index.ts` },
  {
    regla: 'compartido-presentacion-sin-infraestructura',
    desde: `${COMPARTIDO}/presentacion/viola-compartido-presentacion.ts`,
  },
  {
    regla: 'sin-dependencias-de-desarrollo',
    desde: `${RESERVAS}/infraestructura/viola-dependencia-desarrollo.ts`,
  },
  {
    regla: 'sin-paquetes-fuera-de-package-json',
    desde: `${RESERVAS}/infraestructura/viola-paquete-fuera.ts`,
  },
  { regla: 'sin-imports-irresolubles', desde: `${RESERVAS}/infraestructura/viola-irresoluble.ts` },
  { regla: 'sin-ciclos', desde: `${RESERVAS}/dominio/viola-ciclo-a.ts` },
  { regla: 'sin-huerfanos', desde: `${RESERVAS}/dominio/viola-huerfano.ts`, severidad: 'warn' },
];

/** Archivos que violan algo a propósito: viola-*.ts y el index.ts que expone infraestructura. */
const esFixtureDeViolacion = (archivo: string): boolean =>
  /\/viola-[^/]+\.ts$/.test(archivo) || archivo === `${RESERVAS}/index.ts`;

describe('Reglas de capas del backend (dependency-cruiser)', () => {
  let resultado: ResultadoCruce;

  beforeAll(async () => {
    resultado = await cruzarDependencias();
  }, 60_000);

  it.each(CASOS)('la regla $regla falla ante $desde', ({ regla, desde, severidad }) => {
    expect(resultado.violaciones).toContainEqual({
      regla,
      desde,
      severidad: severidad ?? 'error',
    });
  });

  it('toda regla configurada tiene un fixture que la rompe', () => {
    const cubiertas = new Set(CASOS.map((caso) => caso.regla));
    const sinFixture = resultado.reglasConfiguradas.filter((regla) => !cubiertas.has(regla));
    expect(sinFixture).toEqual([]);
  });

  it('ninguna regla se borró ni se desactivó sin actualizar esta prueba', () => {
    const configuradas = new Set(resultado.reglasConfiguradas);
    expect(CASOS.filter((caso) => !configuradas.has(caso.regla))).toEqual([]);
  });

  it('el código válido de los fixtures no tiene violaciones (sin falsos positivos)', () => {
    const enArchivosValidos = resultado.violaciones.filter((v) => !esFixtureDeViolacion(v.desde));
    expect(enArchivosValidos).toEqual([]);
  });
});
