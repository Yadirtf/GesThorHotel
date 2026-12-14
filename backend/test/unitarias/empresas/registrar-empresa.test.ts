import { errorDominio, exito, fallo } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { PreparadorCuenta } from '../../../src/modulos/empresas/aplicacion/puertos/preparador-cuenta';
import type { RepositorioRegistro } from '../../../src/modulos/empresas/aplicacion/puertos/repositorio-registro';
import {
  RegistrarEmpresa,
  type SolicitudRegistro,
} from '../../../src/modulos/empresas/aplicacion/registrar-empresa';
import { validarEmpresaYSede } from '../../../src/modulos/empresas/dominio/solicitud-registro';

const IDS = { empresaId: 'e', sedeId: 's', cuentaId: 'c' };
const solicitud: SolicitudRegistro = {
  empresa: {
    nit: '800.197.268-4',
    razonSocial: '  Hotel   Las Palmas SAS ',
    nombreSede: 'Las Palmas',
    ciudad: 'Santa Marta',
    habitaciones: 24,
  },
  dueno: { correo: 'ana@hotel.co', nombre: 'Ana', contrasena: 'una frase segura' },
};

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
    expect(con({ habitaciones: 0 })).toBe('sede.habitaciones_invalidas');
    expect(con({ habitaciones: 5001 })).toBe('sede.habitaciones_invalidas');
    expect(con({ habitaciones: 2.5 })).toBe('sede.habitaciones_invalidas');
  });
});

describe('RegistrarEmpresa', () => {
  it('guarda empresa y cuenta preparadas y devuelve los ids', async () => {
    const { repo, guardados } = repositorioQueGuarda();
    const r = await new RegistrarEmpresa(preparadorOk, repo).ejecutar(solicitud);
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
    const r = await new RegistrarEmpresa(preparador, repo).ejecutar(malo);
    expect(r.ok).toBe(false);
    expect(preparadas).toBe(0);
    expect(guardados).toHaveLength(0);
  });

  it('no guarda nada si la cuenta es inválida, y pasa los conflictos del repositorio', async () => {
    const malo: PreparadorCuenta = {
      ejecutar: () => Promise.resolve(fallo(errorDominio('contrasena.comun', 'común'))),
    };
    const { repo, guardados } = repositorioQueGuarda();
    expect(await new RegistrarEmpresa(malo, repo).ejecutar(solicitud)).toMatchObject({
      ok: false,
      error: { codigo: 'contrasena.comun' },
    });
    expect(guardados).toHaveLength(0);

    const conflicto: RepositorioRegistro = {
      guardar: () => Promise.resolve(fallo(errorDominio('registro.nit_registrado', 'ya existe'))),
    };
    expect(await new RegistrarEmpresa(preparadorOk, conflicto).ejecutar(solicitud)).toMatchObject({
      ok: false,
      error: { codigo: 'registro.nit_registrado' },
    });
  });
});
