const RESERVAS = 'src/modulos/reservas';
const COMPARTIDO = 'src/compartido';

/** Cada regla de .dependency-cruiser.cjs con el fixture que la rompe a propósito. */
export interface CasoDependencia {
  readonly regla: string;
  readonly desde: string;
  readonly severidad?: 'warn';
}

export const CASOS_DEPENDENCIAS: readonly CasoDependencia[] = [
  { regla: 'dominio-puro', desde: `${RESERVAS}/dominio/viola-dominio-puro.ts` },
  {
    regla: 'contrato-solo-en-presentacion',
    desde: `${RESERVAS}/infraestructura/viola-contrato-en-infraestructura.ts`,
  },
  {
    regla: 'paquetes-solo-por-nombre',
    desde: `${RESERVAS}/infraestructura/viola-paquete-por-ruta.ts`,
  },
  {
    regla: 'colas-solo-en-eventos',
    desde: `${RESERVAS}/infraestructura/viola-cola-directa.ts`,
  },
  {
    regla: 'ws-solo-en-tiempo-real',
    desde: `${RESERVAS}/infraestructura/viola-websocket-propio.ts`,
  },
  {
    regla: 'avisos-solo-en-tiempo-real',
    desde: `${RESERVAS}/infraestructura/viola-aviso-directo.ts`,
  },
  {
    regla: 'ejecutor-plataforma-solo-en-eventos',
    desde: `${RESERVAS}/infraestructura/viola-ejecutor-plataforma.ts`,
  },
  {
    regla: 'eventos-solo-por-api',
    desde: `${RESERVAS}/infraestructura/viola-eventos-internos.ts`,
  },
  {
    regla: 'cifrado-solo-tras-puerto',
    desde: `${RESERVAS}/infraestructura/viola-cifrado.ts`,
  },
  {
    regla: 'argon2-solo-en-identidad',
    desde: `${RESERVAS}/infraestructura/viola-argon2.ts`,
  },
  {
    regla: 'jose-solo-en-identidad',
    desde: `${RESERVAS}/infraestructura/viola-jose.ts`,
  },
  {
    regla: 'ejecutor-identidad-solo-en-identidad',
    desde: `${RESERVAS}/infraestructura/viola-ejecutor-identidad.ts`,
  },
  {
    regla: 'derechos-sin-otros-caminos',
    desde: 'src/modulos/suscripciones/presentacion/viola-derechos-sin-otros-caminos.ts',
  },
  {
    regla: 'derechos-sin-otros-caminos',
    desde: 'src/modulos/suscripciones/presentacion/viola-escritor-derechos.ts',
  },
  {
    regla: 'contexto-solo-por-fabrica',
    desde: `${RESERVAS}/aplicacion/viola-contexto-solo-por-fabrica.ts`,
  },
  {
    regla: 'transaccion-compartida-solo-con-adr',
    desde: 'src/modulos/facturas/infraestructura/viola-transaccion-compartida.ts',
  },
  {
    regla: 'sentry-solo-en-observabilidad',
    desde: `${RESERVAS}/infraestructura/viola-sentry.ts`,
  },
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
  // La misma violación también rompe la regla general de la capa de aplicación.
  { regla: 'aplicacion-sin-detalles', desde: `${COMPARTIDO}/aplicacion/viola-compartido-capas.ts` },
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
  { regla: 'src-no-importa-test', desde: `${RESERVAS}/infraestructura/viola-importa-pruebas.ts` },
  { regla: 'sin-ciclos', desde: `${RESERVAS}/dominio/viola-ciclo-a.ts` },
  { regla: 'sin-huerfanos', desde: `${RESERVAS}/dominio/viola-huerfano.ts`, severidad: 'warn' },
  // Los fixtures que solo prueban ESLint no importan nada ni nadie los importa.
  { regla: 'sin-huerfanos', desde: `${RESERVAS}/dominio/viola-dinero.ts`, severidad: 'warn' },
  { regla: 'sin-huerfanos', desde: `${RESERVAS}/dominio/viola-tamano.ts`, severidad: 'warn' },
];
