import { errorDominio, exito, fallo } from '@gesthor/dominio';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { RepositorioRegistro } from '../../src/modulos/empresas/aplicacion/puertos/repositorio-registro';
import { VerificadorSinTurnstile } from '../../src/compartido/infraestructura/verificacion-humana/verificador-turnstile';
import type { VerificadorHumano } from '../../src/compartido/aplicacion/puertos/verificador-humano';
import { ServicioSaturado } from '../../src/compartido/aplicacion/concurrencia/servicio-saturado';
import { verificadorFalso } from '../unitarias/identidad/topes-en-memoria';
import { RegistrarEmpresa } from '../../src/modulos/empresas/aplicacion/registrar-empresa';
import { REGISTRAR_EMPRESA } from '../../src/modulos/empresas/presentacion/registro.controller';
import { PrepararCuenta } from '../../src/modulos/identidad/aplicacion/preparar-cuenta';
import { configuracionPrueba, crearAppPrueba, servidor } from './app-de-prueba';

const RUTA = '/api/v1/empresas/registro';
const EMPRESA_ID = '11111111-1111-4111-8111-111111111111';
const SEDE_ID = '22222222-2222-4222-8222-222222222222';

const cuerpo = () => ({
  empresa: { nit: '800197268', razonSocial: 'Hotel Las Palmas SAS' },
  sede: { nombre: 'Las Palmas', ciudad: 'Santa Marta, Magdalena' },
  dueno: { nombre: 'Ana Gómez', correo: 'ana@laspalmas.co', contrasena: 'una frase segura' },
});

/** Repositorio en memoria con las mismas reglas de unicidad que la base. */
const repositorioEnMemoria = (): RepositorioRegistro => {
  const nits = new Set<string>();
  const correos = new Set<string>();
  return {
    guardar: (empresa, dueno) => {
      if (correos.has(dueno.correo)) {
        return Promise.resolve(fallo(errorDominio('registro.correo_registrado', 'Correo usado')));
      }
      if (nits.has(empresa.nit.base)) {
        return Promise.resolve(fallo(errorDominio('registro.nit_registrado', 'NIT usado')));
      }
      nits.add(empresa.nit.base);
      correos.add(dueno.correo);
      return Promise.resolve(exito({ empresaId: EMPRESA_ID, sedeId: SEDE_ID, cuentaId: 'x' }));
    },
  };
};

interface CuerpoError {
  estado: number;
  mensaje: string;
  codigo?: string;
  campos?: Record<string, string>;
}
const error = (r: { body: unknown }) => r.body as CuerpoError;

const hasheador = { hashear: () => Promise.resolve('$argon2id$prueba') };

describe('POST /api/v1/empresas/registro (e2e)', () => {
  let app: INestApplication;
  afterEach(async () => app?.close());

  const abierta = async (
    verificador: VerificadorHumano = new VerificadorSinTurnstile(),
    hash: { hashear: () => Promise<string> } = hasheador,
  ) => {
    const registrar = new RegistrarEmpresa(
      new PrepararCuenta(hash),
      repositorioEnMemoria(),
      verificador,
    );
    app = await crearAppPrueba(
      null,
      configuracionPrueba,
      [],
      [{ provide: REGISTRAR_EMPRESA, useValue: registrar }],
    );
    return request(servidor(app));
  };

  it('registra y responde 201 con los ids, sin abrir sesión', async () => {
    const api = await abierta();
    const respuesta = await api.post(RUTA).send(cuerpo()).expect(201);
    expect(respuesta.body).toEqual({ empresaId: EMPRESA_ID, sedeId: SEDE_ID });
    expect(respuesta.headers['set-cookie']).toBeUndefined();
  });

  it('el mismo NIT no se registra dos veces: 409 marcando el campo', async () => {
    const api = await abierta();
    await api.post(RUTA).send(cuerpo()).expect(201);
    const otroCorreo = { ...cuerpo(), dueno: { ...cuerpo().dueno, correo: 'otro@hotel.co' } };
    const respuesta = await api.post(RUTA).send(otroCorreo).expect(409);
    expect(error(respuesta).codigo).toBe('registro.nit_registrado');
    expect(error(respuesta).campos?.['empresa.nit']).toBe('NIT usado');
  });

  it('un DV equivocado responde 400 en el campo del NIT', async () => {
    const api = await abierta();
    const malo = { ...cuerpo(), empresa: { ...cuerpo().empresa, nit: '800197268-5' } };
    const respuesta = await api.post(RUTA).send(malo).expect(400);
    expect(respuesta.body).toMatchObject({
      estado: 400,
      codigo: 'nit.digito_invalido',
      campos: { 'empresa.nit': 'El dígito de verificación no corresponde al NIT' },
    });
  });

  it('la sede ya no lleva habitaciones: el inventario las cuenta (#65), así que el campo se rechaza', async () => {
    const api = await abierta();
    const conHabitaciones = { ...cuerpo(), sede: { ...cuerpo().sede, habitaciones: 24 } };
    const respuesta = await api.post(RUTA).send(conHabitaciones).expect(400);
    expect(error(respuesta).codigo).toBe('solicitud.invalida');
  });

  it('una contraseña común responde 400 en su campo', async () => {
    const api = await abierta();
    const malo = { ...cuerpo(), dueno: { ...cuerpo().dueno, contrasena: 'contraseña123' } };
    const respuesta = await api.post(RUTA).send(malo).expect(400);
    expect(Object.keys(error(respuesta).campos ?? {})).toEqual(['dueno.contrasena']);
    expect(error(respuesta).campos?.['dueno.contrasena']).toMatch(/común/);
  });

  it('un cuerpo mal formado responde 400 con un mensaje por campo y sin copiar la entrada', async () => {
    const api = await abierta();
    const respuesta = await api
      .post(RUTA)
      .send({
        empresa: { nit: 7 },
        sede: { ciudad: '<b>x</b>'.repeat(20) },
        '<img src=x onerror=alert(1)>': 1,
      })
      .expect(400);
    expect(error(respuesta).codigo).toBe('solicitud.invalida');
    expect(Object.keys(error(respuesta).campos ?? {})).toEqual(
      expect.arrayContaining(['empresa.nit', 'sede.ciudad', 'dueno']),
    );
    expect(JSON.stringify(respuesta.body)).not.toContain('<b>');
    expect(JSON.stringify(respuesta.body)).not.toContain('<img');
    expect(error(respuesta).campos?.['cuerpo']).toBe('Hay datos que no esperábamos');
  });

  it('con el registro cerrado responde 403 con su código', async () => {
    app = await crearAppPrueba(null);
    const respuesta = await request(servidor(app)).post(RUTA).send(cuerpo()).expect(403);
    expect(respuesta.body).toMatchObject({ codigo: 'registro.cerrado' });
  });

  it('sin el reto de Turnstile responde 400 marcando la verificación, y con él registra', async () => {
    const api = await abierta(verificadorFalso());
    const sinReto = await api.post(RUTA).send(cuerpo()).expect(400);
    expect(error(sinReto)).toMatchObject({ codigo: 'registro.verificacion_fallida' });
    expect(Object.keys(error(sinReto).campos ?? {})).toEqual(['verificacionHumana']);
    await api
      .post(RUTA)
      .send({ ...cuerpo(), verificacionHumana: 'humano' })
      .expect(201);
    await api
      .post(RUTA)
      .send({ ...cuerpo(), verificacionHumana: 'x'.repeat(2049) })
      .expect(400);
  });

  it('con Argon2 saturado responde 503 reintentable', async () => {
    const saturado = { hashear: () => Promise.reject(new ServicioSaturado(2)) };
    const api = await abierta(undefined, saturado);
    const respuesta = await api.post(RUTA).send(cuerpo()).expect(503);
    expect(respuesta.headers['retry-after']).toBe('2');
    expect(error(respuesta).codigo).toBe('servicio.saturado');
  });
});
