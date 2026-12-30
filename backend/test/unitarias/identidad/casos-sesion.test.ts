import { describe, expect, it } from 'vitest';
import { AutenticarAcceso } from '../../../src/modulos/identidad/aplicacion/autenticar-acceso';
import { CerrarSesion } from '../../../src/modulos/identidad/aplicacion/cerrar-sesion';
import { IniciarSesion } from '../../../src/modulos/identidad/aplicacion/iniciar-sesion';
import { RenovarSesion } from '../../../src/modulos/identidad/aplicacion/renovar-sesion';
import {
  armarSesiones,
  CONTRASENA,
  CORREO,
  CUENTA,
  EMPRESA,
  secretosDePrueba,
  SIN_SOPORTE,
} from './sesiones-en-memoria';

const solicitud = (cambios: Partial<Parameters<IniciarSesion['ejecutar']>[0]> = {}) => ({
  identificador: CORREO,
  contrasena: CONTRASENA,
  empresaId: null,
  ip: '203.0.113.7',
  ipAproximada: '203.0.113.0/24',
  ipCliente: '203.0.113.7',
  verificacionHumana: null,
  agente: 'Prueba',
  dispositivo: null,
  refreshAnterior: null,
  ...cambios,
});
const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
  r.ok ? 'ok' : (r.error?.codigo ?? '');
/** La sesión abierta, o falla si la respuesta fue otra cosa (error o paso del código). */
const abierta = (r: Awaited<ReturnType<IniciarSesion['ejecutar']>>) => {
  if (!r.ok) throw new Error(r.error.codigo);
  if (r.valor.tipo !== 'abierta') throw new Error(r.valor.tipo);
  return r.valor;
};

describe('IniciarSesion', () => {
  it('con la contraseña correcta abre sesión y firma un token de esa cuenta y empresa', async () => {
    const { dependencias } = armarSesiones();
    const r = await new IniciarSesion(dependencias).ejecutar(
      solicitud({ identificador: ' Ana@LasPalmas.co ' }),
    );
    const sesion = abierta(r);
    const reclamos = await dependencias.firmador?.verificar(sesion.acceso.token);
    expect(reclamos).toMatchObject({ cuentaId: CUENTA, empresaId: EMPRESA, metodo: 'pwd' });
    expect(sesion.refresh).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('el correo que no existe da el mismo error y gasta el hash ficticio', async () => {
    const { dependencias, hasheador } = armarSesiones();
    const casos = new IniciarSesion(dependencias);
    const noExiste = await casos.ejecutar(solicitud({ identificador: 'nadie@hotel.co' }));
    const malFormado = await casos.ejecutar(solicitud({ identificador: 'sin arroba' }));
    const equivocada = await casos.ejecutar(solicitud({ contrasena: 'otra frase larga' }));
    expect([noExiste, malFormado, equivocada].map(codigo)).toEqual(
      Array(3).fill('sesion.credenciales_invalidas'),
    );
    expect(noExiste).toEqual(equivocada);
    expect(hasheador.ficticios).toBe(2);
  });

  it('al quinto fallo frena un minuto, sin mirar la contraseña mientras dura', async () => {
    const { dependencias, reloj } = armarSesiones();
    const casos = new IniciarSesion(dependencias);
    for (let i = 0; i < 4; i++) {
      expect(codigo(await casos.ejecutar(solicitud({ contrasena: 'mala mala mala' })))).toBe(
        'sesion.credenciales_invalidas',
      );
    }
    const quinto = await casos.ejecutar(solicitud({ contrasena: 'mala mala mala' }));
    expect(quinto.ok ? 0 : quinto.error.segundos).toBe(60);
    reloj.avanzar(30_000);
    const frenada = await casos.ejecutar(solicitud());
    expect(frenada.ok ? 0 : frenada.error).toMatchObject({
      codigo: 'sesion.bloqueada',
      segundos: 30,
    });
    expect(frenada.ok ? '' : frenada.error.mensaje).toContain('30 segundos');
    reloj.avanzar(31_000);
    expect(codigo(await casos.ejecutar(solicitud()))).toBe('ok');
  });

  it('el freno es por correo e IP: otra IP entra, y un acierto lo limpia', async () => {
    const { dependencias, frenos } = armarSesiones();
    const casos = new IniciarSesion(dependencias);
    for (let i = 0; i < 5; i++) await casos.ejecutar(solicitud({ contrasena: 'mala mala mala' }));
    expect(codigo(await casos.ejecutar(solicitud({ ip: '198.51.100.9' })))).toBe('ok');
    await casos.ejecutar(solicitud({ ip: '198.51.100.9', contrasena: 'mala mala mala' }));
    expect(codigo(await casos.ejecutar(solicitud({ ip: '198.51.100.9' })))).toBe('ok');
    expect(frenos.mapa.has(`${CORREO}\n198.51.100.9`)).toBe(false);
  });

  it('cuenta suspendida o sin empresa activa: sin acceso, aunque la contraseña sea buena', async () => {
    const suspendida = armarSesiones('suspendida');
    expect(codigo(await new IniciarSesion(suspendida.dependencias).ejecutar(solicitud()))).toBe(
      'sesion.sin_acceso',
    );
    const sinEmpresa = armarSesiones();
    sinEmpresa.sesiones.empresas.set(CUENTA, []);
    expect(codigo(await new IniciarSesion(sinEmpresa.dependencias).ejecutar(solicitud()))).toBe(
      'sesion.sin_acceso',
    );
  });

  it('con varias empresas pide elegir, y con la elegida entra a esa', async () => {
    const { dependencias, sesiones } = armarSesiones();
    const otra = crypto.randomUUID();
    sesiones.empresas.set(CUENTA, [EMPRESA, otra]);
    const casos = new IniciarSesion(dependencias);
    expect(codigo(await casos.ejecutar(solicitud()))).toBe('sesion.elegir_empresa');
    const r = await casos.ejecutar(solicitud({ empresaId: otra }));
    expect((await dependencias.firmador?.verificar(abierta(r).acceso.token))?.empresaId).toBe(otra);
  });

  it('sin llave de firma no abre sesión', async () => {
    const { dependencias } = armarSesiones();
    const casos = new IniciarSesion({ ...dependencias, firmador: null });
    expect(codigo(await casos.ejecutar(solicitud()))).toBe('sesion.no_configurada');
  });
});

describe('RenovarSesion, CerrarSesion y AutenticarAcceso', () => {
  const entrar = async () => {
    const armado = armarSesiones();
    const r = await new IniciarSesion(armado.dependencias).ejecutar(solicitud());
    if (!r.ok) throw new Error(r.error.codigo);
    const { sesiones, firmador } = armado.dependencias;
    return {
      ...armado,
      inicio: abierta(r),
      renovar: new RenovarSesion(sesiones, firmador, secretosDePrueba),
      cerrar: new CerrarSesion(sesiones),
      autenticar: new AutenticarAcceso(firmador, sesiones, SIN_SOPORTE),
    };
  };

  it('renovar cambia el refresh y emite otro token de la misma sesión', async () => {
    const { inicio, renovar, autenticar } = await entrar();
    const r = await renovar.ejecutar(inicio.refresh);
    if (!r.ok) throw new Error(r.error.codigo);
    expect(r.valor.refresh).not.toBe(inicio.refresh);
    const antes = await autenticar.ejecutar(inicio.acceso.token);
    expect(await autenticar.ejecutar(r.valor.acceso.token)).toEqual({ ...antes, rotacion: 1 });
  });

  it('el refresh viejo dentro de 30 s pide reintentar; después, con el nuevo en uso, revoca toda la sesión', async () => {
    const { inicio, renovar, autenticar, reloj } = await entrar();
    const r = await renovar.ejecutar(inicio.refresh);
    await autenticar.ejecutar(r.ok ? r.valor.acceso.token : '');
    expect(codigo(await renovar.ejecutar(inicio.refresh))).toBe('sesion.reintentar');
    reloj.avanzar(31_000);
    expect(codigo(await renovar.ejecutar(inicio.refresh))).toBe('sesion.invalida');
    expect(codigo(await renovar.ejecutar(r.ok ? r.valor.refresh : ''))).toBe('sesion.invalida');
    expect(await autenticar.ejecutar(inicio.acceso.token)).toBeNull();
  });

  it('si la respuesta se perdió, el refresh viejo vuelve a servir pasada la gracia (#282)', async () => {
    const { inicio, renovar, reloj } = await entrar();
    await renovar.ejecutar(inicio.refresh);
    reloj.avanzar(31_000);
    expect(codigo(await renovar.ejecutar(inicio.refresh))).toBe('ok');
  });

  it('sin cookie o sin llave no renueva', async () => {
    const { renovar, dependencias, inicio } = await entrar();
    expect(codigo(await renovar.ejecutar(null))).toBe('sesion.invalida');
    const sinLlave = new RenovarSesion(dependencias.sesiones, null, secretosDePrueba);
    expect(codigo(await sinLlave.ejecutar(inicio.refresh))).toBe('sesion.no_configurada');
  });

  it('cerrar revoca al instante: el token aún sin vencer deja de servir', async () => {
    const { inicio, cerrar, autenticar, renovar } = await entrar();
    expect(await autenticar.ejecutar(inicio.acceso.token)).not.toBeNull();
    await cerrar.ejecutar(null);
    await cerrar.ejecutar(inicio.refresh);
    expect(await autenticar.ejecutar(inicio.acceso.token)).toBeNull();
    expect(codigo(await renovar.ejecutar(inicio.refresh))).toBe('sesion.invalida');
  });

  it('dar de baja al miembro corta la sesión; un token falso o sin llave no pasa', async () => {
    const { inicio, autenticar, sesiones, dependencias } = await entrar();
    expect(await autenticar.ejecutar('a.b.c')).toBeNull();
    expect(
      await new AutenticarAcceso(null, dependencias.sesiones, SIN_SOPORTE).ejecutar(
        inicio.acceso.token,
      ),
    ).toBeNull();
    sesiones.empresas.set(CUENTA, []);
    expect(await autenticar.ejecutar(inicio.acceso.token)).toBeNull();
  });
});
