import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { FirmadorJose } from '../../src/modulos/identidad/infraestructura/firmador-jose';
import { llaveDeSemilla } from '../../src/modulos/identidad/infraestructura/llaves-ed25519';
import { type OtraApi, otraApi } from './apoyo-api-en-vivo';
import {
  deDispositivo,
  entrarCon,
  limpiarDispositivos,
  marcado,
  sidDe,
} from './apoyo-dispositivos';
import { sedeExtra } from './apoyo-hotel-nuevo';
import { consultar } from './apoyo-habitaciones';
import { enviar, operador, quitarOperadores } from './apoyo-oferta';
import { abrirConPin, personaConPin } from './apoyo-pin';
import { limpiasEnVenta } from './apoyo-llegadas';
import { despedir, recepcionistas, vendida } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import {
  accesoDe,
  conTokenEn,
  limpiarSoporte,
  MOTIVO,
  type Operador,
  persona,
  SOPORTE,
  visita,
} from './apoyo-soporte';
import { usarIpsDesde } from './cliente';
import { codigoVigente } from './segundo-factor-sembrado';

/** Tokens torcidos y sesiones que no bastan para entrar como el hotel (#118, ADR-0044). */
const { hotelA, hotelB } = inject('entorno');
const RUTA = '/api/v1/habitaciones';
const semilla = randomBytes(32).toString('hex');
const personas: Operador[] = [];
let op: Operador;
let api: OtraApi;

usarIpsDesde(63_900);
beforeAll(async () => {
  op = await nueva();
  api = await otraApi({ CLAVE_SESION: semilla, NIVEL_REGISTRO: 'debug' });
});
afterAll(async () => {
  await api.apagar();
  await limpiarSoporte(personas);
  await quitarOperadores();
  await limpiarDispositivos();
  await despedir();
  await restaurarHoteles();
});
async function nueva(): Promise<Operador> {
  const p = await persona();
  personas.push(p);
  return p;
}
const b64 = (valor: unknown) => Buffer.from(JSON.stringify(valor)).toString('base64url');

describe('el token', () => {
  it('alterado sin la llave: 401 siempre', async () => {
    const { token } = await visita(op, hotelA);
    const [cabeza, cuerpo, firma] = token.split('.') as [string, string, string];
    const reclamos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as { exp: number };
    const malos = [
      { emp: hotelB.empresaId },
      { emp: op.hotel.empresaId },
      { amr: ['otp'] },
      { exp: reclamos.exp + 86_400 },
      { sub: randomUUID() },
      { sid: randomUUID() },
    ].map((cambio) => b64({ ...reclamos, ...cambio }));
    for (const malo of malos)
      for (const t of [`${cabeza}.${malo}.${firma}`, `${b64({ alg: 'none' })}.${malo}.x`])
        expect((await conTokenEn(t, hotelA.sedeId)('GET', RUTA)).estado).toBe(401);
    expect((await conTokenEn(token, hotelA.sedeId)('GET', RUTA)).estado).toBe(200);
  });

  it('bien firmado pero de otro hotel, otra persona, otra sesión u otro método: 401 por la base', async () => {
    const sesionId = accesoDe((await visita(op, hotelA)).token);
    const bueno = { cuentaId: op.cuentaId, empresaId: hotelA.empresaId, sesionId };
    const firmador = new FirmadorJose([llaveDeSemilla(semilla)]);
    const enUnRato = new Date(Date.now() + 600_000);
    const probar = async (token: string) =>
      (
        await fetch(`${api.url}${RUTA}`, {
          headers: { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId },
        })
      ).status;
    const deSoporte = async (cambios: Partial<typeof bueno>, vence = enUnRato) =>
      probar((await firmador.firmarSoporte({ ...bueno, ...cambios }, vence)).token);
    expect(await deSoporte({})).toBe(200);
    for (const cambios of [
      { empresaId: hotelB.empresaId },
      { empresaId: op.hotel.empresaId },
      { cuentaId: (await nueva()).cuentaId },
      { sesionId: randomUUID() },
      { sesionId: sidDe(op.token) },
      { sesionId: sidDe(op.token), empresaId: op.hotel.empresaId },
    ])
      expect(await deSoporte(cambios), JSON.stringify(cambios)).toBe(401);
    expect(await deSoporte({}, new Date(Date.now() - 1_000))).toBe(401);
    // El acceso no pasa por sesión, ni la sesión del operador por la de otro hotel.
    for (const sesion of [sesionId, sidDe(op.token)])
      for (const metodo of ['otp', 'pwd', 'pin'] as const) {
        const { token } = await firmador.firmar({ ...bueno, sesionId: sesion, metodo });
        expect(await probar(token), metodo).toBe(401);
      }
    // Con el registro al máximo se ve qué acceso pidió, nunca el token.
    expect(api.registro()).toContain(`"soporte_id":"${sesionId}"`);
    expect(api.registro()).not.toMatch(/Bearer|eyJ[\w-]+\./);
  });

  it('con los ids de otro hotel: 404 sin contar nada; en una sede inactiva: 403', async () => {
    const t = await limpiasEnVenta(await como('dueno', 'hotelB'), 1);
    const { llamar: enB } = (await recepcionistas(1, 'hotelB'))[0]!;
    const { p, numero } = await vendida(enB, t.tipoId);
    const { token, llamar } = await visita(op, hotelA);
    for (const ruta of [`reservas/${p.reservaId}`, `reservas/${p.reservaId}/folio`]) {
      const r = await llamar('GET', `/api/v1/${ruta}`);
      expect([r.estado, r.texto.includes(String(p.tipoId))], ruta).toEqual([404, false]);
    }
    expect((await llamar('GET', `/api/v1/reservas/numero/${numero}`)).texto).not.toContain(
      p.reservaId,
    );
    const cerrada = await sedeExtra(hotelA.empresaId, 'inactiva');
    const r = await conTokenEn(token, cerrada)('GET', RUTA);
    expect([r.estado, r.json?.codigo]).toEqual([403, 'acceso.denegado']);
    expect((await llamar('GET', '/api/v1/mi-acceso')).texto).not.toContain(cerrada);
  });
});

describe('una sesión de operador que no basta, con su contraseña y su código buenos', () => {
  const { administrador } = hotelA;
  const intentar = async (token: string) =>
    enviar(token, 'POST', SOPORTE, {
      ...{ hotelId: hotelB.empresaId, motivo: MOTIVO, contrasena: administrador.contrasena },
      codigo: await codigoVigente(administrador.miembroId, administrador.secretoTotp!),
    });

  it('de contraseña sola, en un equipo compartido o con PIN', async () => {
    const buena = await operador(administrador);
    expect((await intentar(buena.token)).estado).toBe(200);
    await consultar(`UPDATE plataforma.sesiones SET metodo = 'pwd' WHERE id = $1`, [
      sidDe(buena.token),
    ]);
    expect([401, 403]).toContain((await intentar(buena.token)).estado);

    const caja = await marcado((await entrarCon(hotelA)).token);
    const enCaja = await entrarCon(administrador, deDispositivo(caja.cookie));
    const r = await intentar(enCaja.token);
    expect([r.estado, r.json?.codigo]).toEqual([403, 'consola.solo_operador']);

    const conPin = await abrirConPin(caja.cookie, await personaConPin());
    expect((await intentar(conPin.token)).estado).toBe(403);
  });

  it('si después marca ese equipo como compartido, el acceso que tenía deja de servir', async () => {
    const buena = await operador(administrador);
    const token = (await intentar(buena.token)).json?.tokenAcceso as string;
    const enB = conTokenEn(token, hotelB.sedeId);
    expect((await enB('GET', RUTA)).estado).toBe(200);
    await marcado(buena.token);
    expect((await enB('GET', RUTA)).estado).toBe(401);
  });
});
