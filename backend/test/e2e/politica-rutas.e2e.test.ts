import { Controller, Get, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { permisosDe } from '../../src/compartido/dominio/permisos';
import { configuracionPrueba, crearAppPrueba, servidor } from './app-de-prueba';
import { caminos, OLVIDADA, politicas } from './apoyo-politica-rutas';

/** Un controlador nuevo que olvidó declarar su política: debe quedar cerrado. */
@Controller({ path: OLVIDADA, version: '1' })
class RutaOlvidada {
  @Get()
  datos(): { secreto: string } {
    return { secreto: 'no debería verse' };
  }
}

it('la dirección de una ruta se reconoce en la clase, en el método o en una lista', () => {
  class Suelta {
    @Get('/consola/x')
    ver(): void {}
  }
  class ConLista {
    @Get()
    ver(): void {}
  }
  Controller({ version: '1' })(Suelta);
  Controller({ path: ['otra', '/consola/y'] })(ConLista);
  expect(caminos(Suelta, Suelta.prototype.ver)).toEqual(['consola/x']);
  expect(caminos(ConLista, ConLista.prototype.ver)).toEqual(['otra', 'consola/y']);
});

describe('política de autenticación y autorización de las rutas (ADR-0012, ADR-0013)', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await crearAppPrueba(null, configuracionPrueba, [RutaOlvidada]);
  });
  afterAll(async () => app.close());

  it('cada ruta declara si es pública, de borde o con sesión, y las públicas son exactamente estas', () => {
    const rutas = politicas(app);
    expect([...rutas].filter(([, p]) => p === 'sin declarar')).toEqual([]);
    // ADR-0013: toda ruta con sesión pide un permiso o declara que solo necesita la sesión.
    expect([...rutas].filter(([, p]) => p === 'sesion sin permiso')).toEqual([]);
    // ADR-0020: la consola de la plataforma. Ningún rol de un hotel alcanza.
    expect(
      [...rutas]
        .filter(([, p]) => p === 'operador')
        .map(([r]) => r)
        .sort(),
    ).toEqual([
      'consola#consultar',
      'consola#otorgar',
      'consola#retirar',
      'consola/conversion#ver',
      'consola/hoteles#lista',
      'consola/hoteles#ver',
      'consola/oferta#guardar',
      'consola/oferta#publicar',
      'consola/oferta#ver',
      'consola/soporte#entrar',
      'consola/soporte#salir',
    ]);
    // Una ruta nueva de la consola que olvide exigirlo no pasa de aquí (#112).
    const sinOperador = new Set<string>();
    politicas(app, undefined, undefined, sinOperador);
    expect([...sinOperador]).toEqual([]);
    expect(
      [...rutas]
        .filter(([, p]) => p === 'solo-sesion')
        .map(([r]) => r)
        .sort(),
    ).toEqual([
      // Gestionar la verificación propia (#176): lo que cambia algo pide contraseña y código otra vez.
      'cuenta/pin#definir',
      'cuenta/pin#estado',
      'cuenta/pin#quitar',
      'cuenta/segundo-factor#confirmarCambio',
      'cuenta/segundo-factor#estado',
      'cuenta/segundo-factor#iniciarCambio',
      'cuenta/segundo-factor#regenerarCodigos',
      'mi-acceso#miAcceso',
      // No lee ni devuelve nada: la guarda anota que el token nuevo llegó (ADR-0040).
      'sesion#confirmar',
      'sesion#yo',
    ]);
    expect(
      [...rutas]
        .filter(([, p]) => p === 'publica')
        .map(([r]) => r)
        .sort(),
    ).toEqual([
      // Suma uno a un paso del armador (#83), sin saber de quién.
      'conversion/pasos#recibir',
      'empresas#registro',
      'invitaciones#aceptar',
      'invitaciones#consultar',
      // Los planes publicados (#219): sin cuenta, y nunca el borrador.
      'oferta#vigente',
      'salud#salud',
      'salud#vivo',
      'sesion#cerrarSesion',
      'sesion#entrar',
      'sesion#renovarSesion',
      // Cambiar de persona (#66): las protege la cookie del dispositivo compartido.
      'sesion/pin#conPin',
      'sesion/pin#personas',
      // Segundo paso de entrar (#62): las protege el desafío de un solo uso.
      'sesion/segundo-factor#activarApp',
      'sesion/segundo-factor#verificarCodigo',
    ]);
  });

  it('una ruta de módulo opcional siempre pide un permiso: sin sede no se sabe si está encendido (ADR-0011)', () => {
    const deModulo = new Set<string>();
    const rutas = politicas(app, deModulo);
    expect([...deModulo].filter((ruta) => rutas.get(ruta) !== 'permiso')).toEqual([]);
  });

  it('solo no cuentan como uso las consultas que la app repite sola (ADR-0012, ADR-0018)', () => {
    const sinContarUso = new Set<string>();
    politicas(app, undefined, sinContarUso);
    expect([...sinContarUso].sort()).toEqual([
      'GET calendario#ver',
      'GET disponibilidad#disponibilidad',
      'GET habitaciones#tablero',
      'GET habitaciones/importaciones#ultima',
      'GET habitaciones/importaciones#ver',
      'GET limpieza/mis-tareas#ver',
      'GET limpieza/reparto#ver',
      'POST sesion#confirmar',
    ]);
  });

  it('soporte solo lee esta lista, y su rol tiene justo los permisos de ella (ADR-0044)', () => {
    const aSoporte = new Map<string, unknown>();
    politicas(app, undefined, undefined, undefined, aSoporte);
    // Agregar una pide revisar que no muestre huéspedes, correos, celulares ni documentos.
    expect([...aSoporte.keys()].sort()).toEqual([
      'GET caja#mia',
      'GET caja/turnos#listar',
      'GET caja/turnos#uno',
      'GET calendario#ver',
      'GET cierre-dia#ver',
      'GET disponibilidad#disponibilidad',
      'GET folios/sin-garantia#ver',
      'GET grupos#uno',
      'GET grupos#vigentes',
      'GET habitaciones#inventario',
      'GET habitaciones#tablero',
      'GET habitaciones/importaciones#ultima',
      'GET habitaciones/importaciones#ver',
      'GET informes#ocupacion',
      'GET informes/caja#resumen',
      'GET informes/caja#turnos',
      'GET informes/caja#uno',
      'GET limpieza/reparto#ver',
      'GET mi-acceso#miAcceso',
      'GET politicas#vigentes',
      'GET reservas#porNumero',
      'GET reservas#ultimas',
      'GET reservas#una',
      'GET reservas/:reservaId/folio#ver',
      'GET reservas/:reservaId/folio/traslados#ver',
      'GET sedes#sedes',
      'GET tarifas#tarifas',
    ]);
    const pedidos = new Set([...aSoporte.values()].filter((permiso) => permiso !== undefined));
    // Ver las cajas de los demás lo decide el caso de uso, no la ruta.
    expect([...pedidos, 'caja.supervisar'].sort()).toEqual([...permisosDe('soporte')].sort());
  });

  it('una ruta que olvidó declararla responde 401, no sus datos', async () => {
    const r = await request(servidor(app)).get('/api/v1/olvidada').expect(401);
    expect(JSON.stringify(r.body)).not.toContain('secreto');
  });
});
