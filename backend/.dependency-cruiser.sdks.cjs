/**
 * SDKs y piezas internas confinados a una sola carpeta, detrás de un puerto. Las importa .dependency-cruiser.cjs.
 * @type {import('dependency-cruiser').IForbiddenRuleType[]}
 */
module.exports = [
  {
    name: 'cifrado-solo-tras-puerto',
    comment:
      'Cifrar datos guardados pasa por un puerto del módulo dueño: solo estos tres adaptadores usan el cifrado compartido (ADR-0012, ADR-0015, ADR-0032).',
    severity: 'error',
    from: {
      pathNot: [
        '^src/compartido/infraestructura/cifrado/',
        '^src/modulos/identidad/infraestructura/cifrador-aes-gcm\\.ts$',
        '^src/modulos/huespedes/infraestructura/protector-documentos-node\\.ts$',
        '^src/modulos/reservas/infraestructura/protector-firmas-node\\.ts$',
      ],
    },
    to: { path: '^src/compartido/infraestructura/cifrado/' },
  },
  {
    name: 'sentry-solo-en-observabilidad',
    comment:
      'El SDK de Sentry solo se usa en observabilidad/, detrás del puerto ReportadorErrores, que limpia datos personales antes de enviar.',
    severity: 'error',
    from: { pathNot: ['^src/compartido/infraestructura/observabilidad/'] },
    to: { path: 'node_modules/@sentry/' },
  },
  {
    name: 'argon2-solo-en-identidad',
    comment:
      'Argon2 solo se usa en identidad/infraestructura/, detrás del puerto Hasheador (ADR-0012): nadie más calcula hashes de contraseñas.',
    severity: 'error',
    from: { pathNot: ['^src/modulos/identidad/infraestructura/'] },
    to: { path: 'node_modules/@node-rs/argon2' },
  },
  {
    name: 'jose-solo-en-identidad',
    comment:
      'jose firma y verifica los tokens de sesión: solo en identidad/infraestructura/, detrás del puerto FirmadorTokens (ADR-0012).',
    severity: 'error',
    from: { pathNot: ['^src/modulos/identidad/infraestructura/'] },
    to: { path: 'node_modules/jose/' },
  },
  {
    name: 'ejecutor-identidad-solo-en-identidad',
    comment:
      'El ejecutor de identidad fija la cuenta sin sede: solo lo usan base-datos/, el módulo de identidad (ADR-0012), la lectura de accesos de la guarda de autorización, los hoteles, planes y módulos que lee la consola (ADR-0011), la oferta de planes, que no es de ningún hotel (ADR-0020), los conteos de la conversión, que no son de nadie (ADR-0022), la empresa de un pago que confirma Wompi (ADR-0021), y el retiro de invitaciones vencidas, que recorre todas las empresas (ADR-0013).',
    severity: 'error',
    from: {
      pathNot: [
        '^src/compartido/infraestructura/base-datos/',
        '^src/modulos/identidad/',
        '^src/modulos/cobros/(infraestructura/(pagos-por-referencia-pg|planes-de-hoteles-pg)|cobros\\.module)\\.ts$',
        '^src/modulos/suscripciones/infraestructura/derechos-de-hoteles-pg\\.ts$',
        '^src/modulos/oferta/(infraestructura/ofertas-pg|oferta\\.module)\\.ts$',
        '^src/modulos/conversion/(infraestructura/conteo-pasos-pg|conversion\\.module)\\.ts$',
        '^src/modulos/empresas/(infraestructura/(accesos-pg|buscador-hoteles-pg|lista-hoteles-pg|purga-invitaciones-pg)|empresas\\.module)\\.ts$',
      ],
    },
    to: { path: '^src/compartido/infraestructura/base-datos/ejecutor-identidad\\.ts$' },
  },
  {
    name: 'derechos-sin-otros-caminos',
    comment:
      'Solo un pago aprobado o la consola encienden módulos (ADR-0011): el caso de uso y el puerto que escriben derechos no los importa ninguna ruta ni otro módulo. Las pruebas y regalos de la consola pasan por dar-cortesia (#74) y retirar-cortesia (#112), y lo pagado por derechos-de-pago (#82).',
    severity: 'error',
    from: {
      pathNot: [
        '^src/modulos/suscripciones/suscripciones\\.module\\.ts$',
        '^src/modulos/suscripciones/aplicacion/(cambiar-derechos|dar-cortesia|retirar-cortesia|derechos-de-pago)\\.ts$',
        '^src/modulos/suscripciones/infraestructura/repositorio-derechos-pg\\.ts$',
      ],
    },
    to: {
      path: '^src/modulos/suscripciones/aplicacion/(cambiar-derechos|puertos/escritor-derechos)\\.ts$',
    },
  },
  {
    name: 'contexto-solo-por-fabrica',
    comment:
      'Los módulos arman el contexto con contextoDe, que respeta la solo lectura de un módulo apagado (ADR-0011), o con contextoDeEvento en las colas, que consultan ConsultarDerechos antes de escribir. El registro es la excepción: crea la empresa y aún no hay sesión.',
    severity: 'error',
    from: {
      path: '^src/modulos/',
      pathNot: ['^src/modulos/empresas/infraestructura/repositorio-registro-pg\\.ts$'],
    },
    to: {
      path: '^src/compartido/dominio/contexto-empresa\\.ts$',
      dependencyTypesNot: ['type-only'],
    },
  },
  {
    name: 'transaccion-compartida-solo-con-adr',
    comment:
      'Pasar la transacción abierta a otro módulo es la excepción (ADR-0014): cada par se autoriza aquí. Hoy, reservas → habitaciones, reservas → empresas, reservas → huespedes (ADR-0032), folios → reservas, folios → companias (ADR-0033 y ADR-0034), limpieza → habitaciones y reservas (ADR-0025) y cierre-dia → reservas, folios y habitaciones (ADR-0042).',
    severity: 'error',
    from: {
      pathNot: [
        '^src/compartido/infraestructura/base-datos/compartir-transaccion\\.ts$',
        '^src/modulos/habitaciones/aplicacion/puertos/habitaciones-vendibles\\.ts$',
        '^src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg\\.ts$',
        '^src/modulos/empresas/aplicacion/puertos/sede-vendible\\.ts$',
        '^src/modulos/empresas/infraestructura/sede-vendible-pg\\.ts$',
        '^src/modulos/reservas/infraestructura/(calendario|repositorio-(bloqueos|cambio-habitacion|cambios|estadias|firmas|grupos|llegadas|reservas))-pg\\.ts$',
        '^src/modulos/huespedes/aplicacion/puertos/permiso-de-firma\\.ts$',
        '^src/modulos/huespedes/infraestructura/permisos-de-firma-pg\\.ts$',
        '^src/modulos/reservas/aplicacion/puertos/cuenta-de-reserva\\.ts$',
        '^src/modulos/reservas/infraestructura/cuenta-de-reserva-pg\\.ts$',
        '^src/modulos/reservas/aplicacion/puertos/cierre-de-estadia\\.ts$',
        '^src/modulos/reservas/infraestructura/cierre-de-estadia-pg\\.ts$',
        '^src/modulos/companias/aplicacion/puertos/credito-de-compania\\.ts$',
        '^src/modulos/companias/infraestructura/credito-de-compania-pg\\.ts$',
        '^src/modulos/folios/infraestructura/(lector-garantias|repositorio-folios|repositorio-pagos-compania)-pg\\.ts$',
        '^src/modulos/habitaciones/aplicacion/puertos/estados-para-limpieza\\.ts$',
        '^src/modulos/habitaciones/infraestructura/estados-para-limpieza-pg\\.ts$',
        '^src/modulos/reservas/aplicacion/puertos/ocupacion-del-dia\\.ts$',
        '^src/modulos/reservas/infraestructura/ocupacion-del-dia-pg\\.ts$',
        '^src/modulos/limpieza/infraestructura/repositorio-reparto-pg\\.ts$',
        '^src/modulos/reservas/aplicacion/puertos/pendientes-del-dia\\.ts$',
        '^src/modulos/reservas/infraestructura/pendientes-del-dia-pg\\.ts$',
        '^src/modulos/folios/aplicacion/puertos/cuentas-para-el-cierre\\.ts$',
        '^src/modulos/folios/infraestructura/cuentas-para-el-cierre-pg\\.ts$',
        '^src/modulos/cierre-dia/infraestructura/repositorio-cierres-pg\\.ts$',
      ],
    },
    to: {
      path: '^src/compartido/(aplicacion/puertos/transaccion-abierta|infraestructura/base-datos/compartir-transaccion)\\.ts$',
    },
  },
  {
    name: 'colas-solo-en-eventos',
    comment:
      'BullMQ y Redis solo se usan en infraestructura/eventos/, detrás del puerto ColaEventos (ADR-0009), y en avisos/canal-redis, detrás de CanalAvisos (ADR-0023): los módulos publican con registrarEventos, nunca directo.',
    severity: 'error',
    from: {
      pathNot: [
        '^src/compartido/infraestructura/eventos/',
        '^src/compartido/infraestructura/avisos/canal-redis\\.ts$',
      ],
    },
    to: { path: 'node_modules/(bullmq|ioredis)/' },
  },
  {
    name: 'ws-solo-en-tiempo-real',
    comment:
      'Los WebSocket se abren en un solo lugar, con sus topes y su autorización (ADR-0023): ningún módulo abre otro.',
    severity: 'error',
    from: { pathNot: ['^src/modulos/tiempo-real/presentacion/'] },
    to: { path: 'node_modules/(@types/)?ws/' },
  },
  {
    name: 'avisos-solo-en-tiempo-real',
    comment:
      'Los avisos en vivo salen solos al confirmar un cambio y solo los reparte el módulo tiempo-real (ADR-0023).',
    severity: 'error',
    from: { path: '^src/modulos/', pathNot: ['^src/modulos/tiempo-real/'] },
    to: { path: '^src/compartido/(aplicacion/puertos/avisos|infraestructura/avisos/.+)\\.ts$' },
  },
  {
    name: 'contrato-solo-en-presentacion',
    comment:
      'Los decoradores de OpenAPI describen HTTP: solo en presentacion/ y en arranque/ (generador de openapi.json).',
    severity: 'error',
    from: { pathNot: ['/presentacion/', '^src/arranque/'] },
    to: { path: 'node_modules/@nestjs/swagger/' },
  },
  {
    name: 'ejecutor-plataforma-solo-en-eventos',
    comment:
      'El rol gesthor_worker ve los eventos de todas las empresas: solo lo usan base-datos/ y eventos/ (ADR-0009).',
    severity: 'error',
    from: { pathNot: ['^src/compartido/infraestructura/(base-datos|eventos)/'] },
    to: {
      path: '^src/compartido/infraestructura/base-datos/(ejecutor-plataforma|crear-ejecutor-plataforma)\\.ts$',
    },
  },
  {
    name: 'eventos-solo-por-api',
    comment:
      'Los módulos publican con registrarEventos y suscriben con RegistroManejadores; el resto de eventos/ es interno (ADR-0009).',
    severity: 'error',
    from: { path: '^src/modulos/' },
    to: {
      path: '^src/compartido/infraestructura/eventos/',
      pathNot:
        '^src/compartido/infraestructura/eventos/(registrar-eventos|registro-manejadores)\\.ts$',
    },
  },
];
