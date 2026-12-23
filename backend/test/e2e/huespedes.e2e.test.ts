import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { REPOSITORIO_HUESPEDES } from '../../src/modulos/huespedes/aplicacion/puertos/huespedes';
import { DATOS_LEGALES_EMPRESA } from '../../src/modulos/empresas';
import { SEDE_1 } from '../unitarias/empresas/equipo-en-memoria';
import { CONTACTO, huespedesEnMemoria, pedido } from '../unitarias/huespedes/huespedes-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';

/** Huéspedes sobre HTTP (#72), con la empresa en memoria. */
const RUTA = '/api/v1/huespedes';
const TEXTO = '/api/v1/autorizacion-datos';
let a: Awaited<ReturnType<typeof armarAutorizacion>>;
let app: INestApplication;
const conRol = (
  rol: 'administrador' | 'recepcion' | 'ama-de-llaves' | 'mantenimiento' | 'contador',
) =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: false,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
const comoDueno = () =>
  a.darAccesos({
    miembroId: MIEMBRO,
    esDueno: true,
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol: 'dueno' }],
  });
const enviar = (ruta: string, cuerpo: object) => a.con(a.api.post(ruta), SEDE_1).send(cuerpo);

beforeAll(async () => {
  a = await armarAutorizacion([], () => [
    { provide: REPOSITORIO_HUESPEDES, useValue: huespedesEnMemoria().repositorio },
    {
      provide: DATOS_LEGALES_EMPRESA,
      useValue: { leer: () => Promise.resolve({ razonSocial: 'Hotel Sol', nit: '900373913' }) },
    },
  ]);
  app = a.app;
});
beforeEach(() => conRol('recepcion'));
afterAll(() => app.close());

describe('huéspedes por HTTP', () => {
  it('sin contacto no hay texto; solo el dueño lo pone', async () => {
    const antes = await a.con(a.api.get(TEXTO), SEDE_1).expect(200);
    expect(antes.body).toMatchObject({ abierta: true, texto: null, contacto: null });
    for (const rol of ['administrador', 'recepcion'] as const) {
      conRol(rol);
      await a
        .con(a.api.put(`${TEXTO}/contacto`), SEDE_1)
        .send(CONTACTO)
        .expect(403);
    }
    comoDueno();
    const mal = await a
      .con(a.api.put(`${TEXTO}/contacto`), SEDE_1)
      .send({ ...CONTACTO, correo: 'x' })
      .expect(400);
    expect(mal.body).toMatchObject({ campos: { correo: expect.any(String) as string } });
    const r = await a
      .con(a.api.put(`${TEXTO}/contacto`), SEDE_1)
      .send(CONTACTO)
      .expect(200);
    expect(r.body).toMatchObject({ contacto: { responsable: 1, telefono: '+573001112233' } });
  });

  it('recepción registra, busca, corrige y ve el número; nada queda en caché', async () => {
    const h = pedido();
    const creada = await enviar(RUTA, h).expect(201);
    expect(creada.body).toMatchObject({
      huespedId: h.huespedId,
      documento: { tipo: 'cc', terminaEn: '5678' },
      autorizacion: { estado: 'otorgada' },
    });
    const hallado = await enviar(`${RUTA}/busquedas`, { texto: '1082345678' }).expect(200);
    expect(hallado.body).toEqual({
      hayMas: false,
      huespedes: [
        {
          huespedId: h.huespedId,
          nombres: 'Ana María',
          apellidos: 'Pérez',
          telefonoTerminaEn: '4567',
          documento: { tipo: 'cc', terminaEn: '5678' },
          estado: 'otorgada',
        },
      ],
    });
    const porNombre = await enviar(`${RUTA}/busquedas-por-nombre`, { nombre: 'pér' }).expect(200);
    expect(porNombre.body).toEqual(hallado.body);
    expect(porNombre.headers['cache-control']).toContain('no-store');
    const corto = await enviar(`${RUTA}/busquedas-por-nombre`, { nombre: 'pé' }).expect(400);
    expect(corto.body).toMatchObject({ codigo: 'huesped.nombre_invalido' });
    const corregida = await a
      .con(a.api.patch(`${RUTA}/${h.huespedId}`), SEDE_1)
      .send({ version: 1, apellidos: null })
      .expect(200);
    expect(corregida.body).toMatchObject({ apellidos: null, version: 2 });
    const visto = await enviar(`${RUTA}/${h.huespedId}/documento/revelar`, {}).expect(200);
    expect(visto.body).toEqual({ tipo: 'cc', numero: '1082345678' });
    const ficha = await a.con(a.api.get(`${RUTA}/${h.huespedId}`), SEDE_1).expect(200);
    for (const r of [creada, hallado, corregida, visto, ficha]) {
      expect(r.headers['cache-control']).toContain('no-store');
    }
    for (const r of [creada, hallado, corregida, ficha]) expect(r.text).not.toContain('1082345678');
    const retirada = await enviar(`${RUTA}/${h.huespedId}/autorizaciones`, {
      decision: 'revocada',
      canal: 'presencial',
    }).expect(200);
    expect(retirada.body).toMatchObject({ telefono: null, autorizacion: { estado: 'revocada' } });
    await enviar(`${RUTA}/${h.huespedId}/documento/revelar`, {}).expect(409);
  });

  it('los demás roles no llegan a ninguna ruta, y sin sesión tampoco', async () => {
    const id = pedido().huespedId;
    const rutas = [
      () => a.api.post(RUTA),
      () => a.api.post(`${RUTA}/busquedas`),
      () => a.api.post(`${RUTA}/busquedas-por-nombre`),
      () => a.api.get(`${RUTA}/${id}`),
      () => a.api.patch(`${RUTA}/${id}`),
      () => a.api.post(`${RUTA}/${id}/autorizaciones`),
      () => a.api.post(`${RUTA}/${id}/documento/revelar`),
      () => a.api.get(TEXTO),
      () => a.api.put(`${TEXTO}/contacto`),
    ];
    for (const ruta of rutas) await ruta().expect(401);
    for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
      conRol(rol);
      for (const ruta of rutas) await a.con(ruta(), SEDE_1).expect(403);
    }
  });

  it('marca el campo que falla, sin repetir lo escrito', async () => {
    const casos = [
      [{ documento: { tipo: 'cc', numero: '99x99' } }, 'documento.numero'],
      [{ documento: { tipo: 'ti', numero: '9999999' } }, 'documento.tipo'],
      [{ telefono: '9999' }, 'telefono'],
      [{ nombres: '9999' }, 'nombres'],
      [{ telefono: null, documento: null }, 'documento.numero'],
      [{ notas: '9999' }, 'cuerpo'],
    ] as const;
    for (const [cambios, campo] of casos) {
      const r = await enviar(RUTA, { ...pedido(), ...cambios }).expect(400);
      expect(Object.keys((r.body as { campos: object }).campos)).toEqual([campo]);
      expect(r.text).not.toContain('99');
    }
    const mala = await a.con(a.api.get(`${RUTA}/no-es-uuid`), SEDE_1).expect(404);
    const ajena = await a.con(a.api.get(`${RUTA}/${pedido().huespedId}`), SEDE_1).expect(404);
    expect({ ...(mala.body as object), idPeticion: '' }).toEqual({
      ...(ajena.body as object),
      idPeticion: '',
    });
  });

  it('frena a la cuenta que busca sin parar', async () => {
    const estados: number[] = [];
    for (let i = 0; i < 32; i += 1) {
      const ip = `203.0.113.${i}`;
      const r = await enviar(`${RUTA}/busquedas`, { texto: '3009999999' }).set(
        'X-Forwarded-For',
        ip,
      );
      estados.push(r.status);
    }
    expect(estados.slice(0, 28).every((e) => e === 200)).toBe(true);
    expect(estados.at(-1)).toBe(429);
  });
});
