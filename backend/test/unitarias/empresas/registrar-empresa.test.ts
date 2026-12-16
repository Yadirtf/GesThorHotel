import { errorDominio, exito, fallo } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { PreparadorCuenta } from '../../../src/modulos/empresas/aplicacion/puertos/preparador-cuenta';
import type { RepositorioRegistro } from '../../../src/modulos/empresas/aplicacion/puertos/repositorio-registro';
import {
  RegistrarEmpresa,
  type SolicitudRegistro,
} from '../../../src/modulos/empresas/aplicacion/registrar-empresa';
import { verificadorFalso } from '../identidad/topes-en-memoria';
import { validarEmpresaYSede } from '../../../src/modulos/empresas/dominio/solicitud-registro';

const IDS = { empresaId: 'e', sedeId: 's', cuentaId: 'c' };
const solicitud: SolicitudRegistro = {
  empresa: {
    nit: '800.197.268-4',
    razonSocial: '  Hotel   Las Palmas SAS ',
    nombreSede: 'Las Palmas',
    ciudad: 'Santa Marta, Magdalena',
  },
  dueno: { correo: 'ana@hotel.co', nombre: 'Ana', contrasena: 'una frase segura' },
  verificacion: { token: 'humano', ip: '203.0.113.7' },
};

const humano = verificadorFalso();

const preparadorOk: PreparadorCuenta = {
  ejecutar: (d) =>
    Promise.resolve(exito({ correo: d.correo, nombre: d.nombre, hash: '$argon2id$h' })),
};

const repositorioQueGuarda = () => {
  const guardados: unknown[] = [];
  const repo: RepositorioRegistro = {
    guardar: (empresa, dueno) => {
      guardados.push({ empresa, dueno });
      return Promise.resolve(exito(IDS));
    },
  };
  return { repo, guardados };
};

describe('validarEmpresaYSede', () => {
  const con = (cambios: Partial<SolicitudRegistro['empresa']>) => {
    const r = validarEmpresaYSede({ ...solicitud.empresa, ...cambios });
    return r.ok ? 'ok' : r.error.codigo;
  };

  it('normaliza el NIT y colapsa espacios', () => {
    const r = validarEmpresaYSede(solicitud.empresa);
    expect(r.ok && r.valor.nit.aTexto()).toBe('800197268-4');
    expect(r.ok && r.valor.razonSocial).toBe('Hotel Las Palmas SAS');
  });

  it('rechaza cada dato inválido con su código', () => {
    expect(con({ nit: '800197268-5' })).toBe('nit.digito_invalido');
    expect(con({ nit: 'abc' })).toBe('nit.formato_invalido');
    expect(con({ razonSocial: ' x ' })).toBe('empresa.razon_social_invalida');
    expect(con({ nombreSede: '' })).toBe('sede.nombre_invalido');
    expect(con({ ciudad: 'y' })).toBe('sede.ciudad_invalida');
    expect(con({ ciudad: 'Medellín' })).toBe('sede.ciudad_invalida');
  });

  it('guarda el código DIVIPOLA del municipio elegido en la lista', () => {
    const r = validarEmpresaYSede({ ...solicitud.empresa, ciudad: '  Medellín,   Antioquia ' });
    expect(r.ok && [r.valor.municipioCodigo, r.valor.ciudad]).toEqual([
      '05001',
      'Medellín, Antioquia',
    ]);
  });

  it('rechaza NUL e invisibles (PostgreSQL no guarda NUL) y cuenta el largo en caracteres', () => {
    expect(con({ razonSocial: 'Hotel\u0000SAS' })).toBe('empresa.razon_social_invalida');
    expect(con({ nombreSede: 'Las\u202EPalmas' })).toBe('sede.nombre_invalido');
    expect(con({ ciudad: 'Cali\u200B' })).toBe('sede.ciudad_invalida');
    // Rellenos que se ven en blanco y marcas apiladas.
    expect(con({ razonSocial: '\u2800\u2800\u2800' })).toBe('empresa.razon_social_invalida');
    expect(con({ nombreSede: 'Hotel \u3164\u3164' })).toBe('sede.nombre_invalido');
    expect(con({ ciudad: 'Cali\u0301\u0301\u0301\u0301' })).toBe('sede.ciudad_invalida');
    expect(con({ ciudad: 'Medellín, Antioquia' })).toBe('ok');
    // 120 caracteres con emojis son más de 120 unidades UTF-16: caben igual.
    expect(con({ nombreSede: `H${'🏨'.repeat(119)}` })).toBe('ok');
    expect(con({ nombreSede: '🏨🏨🏨' })).toBe('sede.nombre_invalido');
  });
});

describe('RegistrarEmpresa', () => {
  it('guarda empresa y cuenta preparadas y devuelve los ids', async () => {
    const { repo, guardados } = repositorioQueGuarda();
    const r = await new RegistrarEmpresa(preparadorOk, repo, humano).ejecutar(solicitud);
    expect(r).toEqual(exito(IDS));
    expect(guardados).toHaveLength(1);
  });

  it('no prepara la cuenta (hash costoso) si la empresa es inválida', async () => {
    let preparadas = 0;
    const preparador: PreparadorCuenta = {
      ejecutar: (d) => {
        preparadas += 1;
        return preparadorOk.ejecutar(d);
      },
    };
    const { repo, guardados } = repositorioQueGuarda();
    const malo = { ...solicitud, empresa: { ...solicitud.empresa, nit: '1' } };
    const r = await new RegistrarEmpresa(preparador, repo, humano).ejecutar(malo);
    expect(r.ok).toBe(false);
    expect(preparadas).toBe(0);
    expect(guardados).toHaveLength(0);
  });

  it('no guarda nada si la cuenta es inválida, y pasa los conflictos del repositorio', async () => {
    const malo: PreparadorCuenta = {
      ejecutar: () => Promise.resolve(fallo(errorDominio('contrasena.comun', 'común'))),
    };
    const { repo, guardados } = repositorioQueGuarda();
    expect(await new RegistrarEmpresa(malo, repo, humano).ejecutar(solicitud)).toMatchObject({
      ok: false,
      error: { codigo: 'contrasena.comun' },
    });
    expect(guardados).toHaveLength(0);

    const conflicto: RepositorioRegistro = {
      guardar: () => Promise.resolve(fallo(errorDominio('registro.nit_registrado', 'ya existe'))),
    };
    expect(
      await new RegistrarEmpresa(preparadorOk, conflicto, humano).ejecutar(solicitud),
    ).toMatchObject({
      ok: false,
      error: { codigo: 'registro.nit_registrado' },
    });
  });

  it('sin el reto de Turnstile no calcula el hash ni guarda, y no gasta el token en un NIT malo', async () => {
    let preparadas = 0;
    const preparador: PreparadorCuenta = {
      ejecutar: (d) => {
        preparadas += 1;
        return preparadorOk.ejecutar(d);
      },
    };
    const verificador = verificadorFalso();
    const { repo, guardados } = repositorioQueGuarda();
    const casos = new RegistrarEmpresa(preparador, repo, verificador);
    const bot = { ...solicitud, verificacion: { token: 'bot', ip: '198.51.100.1' } };
    expect(await casos.ejecutar(bot)).toMatchObject({
      ok: false,
      error: { codigo: 'registro.verificacion_fallida' },
    });
    expect(verificador.llamadas).toEqual([
      { token: 'bot', ip: '198.51.100.1', accion: 'registro' },
    ]);
    await casos.ejecutar({ ...bot, empresa: { ...solicitud.empresa, nit: '1' } });
    expect(verificador.llamadas).toHaveLength(1);
    expect(preparadas).toBe(0);
    expect(guardados).toHaveLength(0);
  });

  it('sin verificador (producción sin Turnstile) rechaza todo registro', async () => {
    const { repo, guardados } = repositorioQueGuarda();
    expect(await new RegistrarEmpresa(preparadorOk, repo, null).ejecutar(solicitud)).toMatchObject({
      ok: false,
      error: { codigo: 'registro.verificacion_fallida' },
    });
    expect(guardados).toHaveLength(0);
  });
});
