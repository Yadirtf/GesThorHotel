import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  con,
  deDispositivo,
  DISPOSITIVOS,
  entrarCon,
  fotoDispositivos,
  type Marcado,
  marcado,
  marcar,
  type Sesion,
  sidDe,
  yo,
} from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import {
  abrirConPin,
  CON_PIN,
  definirPin,
  fotoPines,
  limpiarPines,
  MI_PIN,
  type Persona,
  personaConPin,
  pinNuevo,
} from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Hasta dónde llega una sesión de PIN (#66): solo la lista cerrada, solo la sede del dispositivo, y no escala. */
const { hotelA, hotelB } = inject('entorno');
let dueno: Sesion;
let caja: Marcado;
let luis: Persona;
let sesion: Sesion;

usarIpsDesde(130);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  dueno = await entrarCon(hotelA);
  caja = await marcado(dueno.token);
  luis = await personaConPin();
  // Trabaja en las dos sedes: con contraseña llega a ambas, con PIN solo a la del dispositivo.
  await consultar(
    `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')`,
    [hotelA.empresaId, luis.miembroId, hotelA.sedeSinRol],
  );
  sesion = await abrirConPin(caja.cookie, luis);
});
afterAll(async () => {
  await limpiarPines();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
});

const codigoDe = (texto: string) => (JSON.parse(texto) as { codigo?: string }).codigo;

describe('la lista cerrada', () => {
  it('cada ruta con sesión del contrato, salvo la tarea del turno, pide la contraseña y no hace nada', async () => {
    const { paths } = JSON.parse(readFileSync('openapi.json', 'utf8')) as {
      paths: Record<string, Record<string, { security?: unknown }>>;
    };
    const antes = [await fotoDispositivos(), await fotoPines()];
    const abiertas: string[] = [];
    let probadas = 0;
    for (const [plantilla, metodos] of Object.entries(paths))
      for (const metodo of Object.keys(metodos)) {
        if (metodos[metodo]?.security === undefined) continue;
        probadas += 1;
        const ruta = plantilla.replace(/\{\w+\}/g, luis.miembroId);
        const r = await con(sesion.token, metodo.toUpperCase(), ruta, hotelA.sedeId);
        if (r.estado !== 403 || codigoDe(r.texto) !== 'cuenta.requiere_contrasena')
          abiertas.push(`${metodo} ${plantilla.replace('/api/v1/', '')}`);
      }
    expect(probadas).toBeGreaterThan(45);
    expect(abiertas.sort()).toEqual(CON_PIN);
    expect([await fotoDispositivos(), await fotoPines()]).toEqual(antes);
  });

  it('ni con HEAD, cambio de método por cabecera, barra final o mayúsculas en la ruta', async () => {
    const cabeceras = {
      Authorization: `Bearer ${sesion.token}`,
      'X-Gesthor-Sede': hotelA.sedeId,
      'X-HTTP-Method-Override': 'GET',
    };
    const casos = [
      ['HEAD', '/api/v1/equipo'],
      ['HEAD', MI_PIN],
      ['GET', '/api/v1/equipo/'],
      ['GET', '/api/V1/EQUIPO'],
      ['GET', '/api/v1//equipo'],
      ['GET', '/api/v1/politicas/../equipo'],
      ['GET', '/api/v1/politicas%2f..%2fequipo'],
      ['PUT', '/api/v1/politicas'],
      ['POST', `/api/v1/huespedes/${randomUUID()}/documento/revelar?_method=GET`],
      ['GET', `/api/v1/huespedes/busquedas`],
      ['GET', '/api/v1/huespedes/busquedas/../../equipo'],
      ['GET', '/api/v1/reservas/../equipo'],
      ['PATCH', '/api/v1/reservas'],
    ] as const;
    for (const [metodo, ruta] of casos) {
      const r = await pedir(metodo, ruta, { cabeceras, desde: ipNueva() });
      expect([403, 404], `${metodo} ${ruta}: ${r.texto}`).toContain(r.estado);
    }
  });
});

describe('solo la sede del dispositivo', () => {
  it('otra sede propia, de otra empresa, repetida o rara en la cabecera: 403 sin datos', async () => {
    const conClave = await entrarCon(luis);
    expect((await con(conClave.token, 'GET', '/api/v1/politicas', hotelA.sedeSinRol)).estado).toBe(
      200,
    );
    for (const sede of [
      hotelA.sedeSinRol,
      hotelB.sedeId,
      randomUUID(),
      `${hotelA.sedeId}, ${hotelA.sedeSinRol}`,
      `${hotelA.sedeId}' OR 1=1`,
      '',
    ])
      for (const ruta of [
        'politicas',
        'disponibilidad?personas=1',
        'reservas',
        'autorizacion-datos',
      ]) {
        const r = await con(sesion.token, 'GET', `/api/v1/${ruta}`, sede);
        expect(r.estado, `${sede} ${ruta}: ${r.texto}`).toBe(403);
      }
    for (const ruta of ['politicas', 'disponibilidad?personas=1', 'reservas'])
      expect((await con(sesion.token, 'GET', `/api/v1/${ruta}`, hotelA.sedeId)).estado).toBe(200);
  });

  it('mi-acceso no nombra las demás sedes, ni pidiéndolas', async () => {
    const r = await con(sesion.token, 'GET', '/api/v1/mi-acceso', hotelA.sedeSinRol);
    expect(r.estado).toBe(200);
    expect((r.json?.sedes as { sedeId: string }[]).map((s) => s.sedeId)).toEqual([hotelA.sedeId]);
    expect(r.texto).not.toContain(hotelA.sedeSinRol);
    expect((await yo(sesion.token)).json).toMatchObject({ conPin: true, dispositivo: caja.nombre });
  });
});

describe('escalar', () => {
  it('ni cambia ni quita el PIN, ni sabiendo la contraseña; tampoco gasta el freno', async () => {
    const antes = await fotoPines();
    for (let i = 0; i < 6; i += 1)
      expect((await definirPin(sesion.token, pinNuevo(), luis.contrasena)).estado).toBe(403);
    for (const metodo of ['GET', 'DELETE'])
      expect((await con(sesion.token, metodo, MI_PIN)).json?.codigo).toBe(
        'cuenta.requiere_contrasena',
      );
    expect(await fotoPines()).toEqual(antes);
    // Con la contraseña sigue pudiendo: la sesión de PIN no le gastó los intentos.
    const conClave = await entrarCon(luis);
    expect((await definirPin(conClave.token, luis.pin, luis.contrasena)).estado).toBe(204);
    sesion = await abrirConPin(caja.cookie, luis);
  });

  it('no marca ni quita dispositivos', async () => {
    const antes = await fotoDispositivos();
    const marca = await marcar({ token: sesion.token, cookie: deDispositivo(caja.cookie) });
    expect(marca.estado).toBe(403);
    const quitar = await con(sesion.token, 'POST', `${DISPOSITIVOS}/${caja.id}/revocar`);
    expect(quitar.estado).toBe(403);
    expect(await fotoDispositivos()).toEqual(antes);
  });

  it('el token trucado (amr, sid o empresa) no vale', async () => {
    const [cabeza, cuerpo, firma] = sesion.token.split('.') as [string, string, string];
    const reclamos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as object;
    expect(reclamos).toMatchObject({ amr: ['pin'] });
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    for (const cambio of [
      { amr: ['pwd'] },
      { amr: ['otp'] },
      { amr: [] },
      { emp: hotelB.empresaId },
      { sid: sidDe(dueno.token) },
    ]) {
      const cuerpoMalo = b64({ ...reclamos, ...cambio });
      for (const t of [
        `${cabeza}.${cuerpoMalo}.${firma}`,
        `${b64({ alg: 'none' })}.${cuerpoMalo}.`,
      ])
        expect((await con(t, 'GET', '/api/v1/equipo')).estado, JSON.stringify(cambio)).toBe(401);
    }
  });

  it('renovarla sigue siendo PIN, con el token de la sesión de contraseña al lado', async () => {
    const r = await pedir('POST', '/api/v1/sesion/renovar', {
      cabeceras: {
        ...deLaApp(),
        Cookie: `__Host-gesthor_sesion=${sesion.refresh}`,
        Authorization: `Bearer ${dueno.token}`,
      },
      desde: ipNueva(),
    });
    expect(r.estado).toBe(200);
    const token = r.json?.tokenAcceso as string;
    expect((await con(token, 'GET', '/api/v1/sedes')).json?.codigo).toBe(
      'cuenta.requiere_contrasena',
    );
    expect((await yo(token)).json?.conPin).toBe(true);
  });
});
