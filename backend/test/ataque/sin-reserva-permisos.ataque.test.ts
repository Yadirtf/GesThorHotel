import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type CompaniaPedida, conCompania, vaciarCompanias } from './apoyo-companias';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado, type Marcado, type Sesion } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { enSede, limpiarLlegadas, limpiasEnVenta, niega, sinFuga } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { persona } from './apoyo-reparto';
import { conToken, despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  ofrecidas,
  paraHoy,
  pedido,
  recibido,
  recibir,
  SIN_RESERVA,
  sinRecibir,
} from './apoyo-sin-reserva';
import { conCookie, deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién puede recibir a alguien sin reserva (#103) y, con PIN, hasta dónde. */
const { hotelA, hotelB } = inject('entorno');
const playa = hotelA.sedeSinRol;
const CON_CLAVE = 'cuenta.requiere_contrasena';
let [t, enPlaya, enB]: TipoSembrado[] = [];
let ana: Empleado;
let caja: Marcado;
let luis: Persona;
let pin: Sesion;
let conPin: Llamar;
let agencia: CompaniaPedida;

usarIpsDesde(47104);
beforeAll(async () => {
  await limpiarPines();
  await limpiarLlegadas();
  await vaciarCompanias();
  t = await limpiasEnVenta(await como('dueno'), 12);
  enPlaya = await limpiasEnVenta(await como('dueno', 'hotelA', playa), 2);
  enB = await limpiasEnVenta(await como('dueno', 'hotelB'), 2);
  ana = (await recepcionistas(1))[0]!;
  agencia = await conCompania(await como('administrador'), { razonSocial: 'Viajes Con Clave' });
  caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
  await consultar(
    `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')`,
    [hotelA.empresaId, luis.miembroId, playa],
  );
  pin = await abrirConPin(caja.cookie, luis);
  conPin = enSede(pin.token);
});
afterAll(async () => {
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
  await despedir();
  await limpiarPines();
  await limpiarLlegadas();
  await vaciarCompanias();
});

describe('quién no', () => {
  it('camarera, ama de llaves, mantenimiento y contador: 403 en las dos', () =>
    sinRecibir(async () => {
      for (const rol of ['camarera', 'ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await persona(rol);
        for (const r of [
          await recibir(llamar, pedido(t!.tipoId, t!.ids[0]!)),
          await recibir(llamar, {}),
          await paraHoy(llamar),
        ])
          sinFuga(r, 403, rol);
      }
    }));

  it('sin token, con uno torcido o solo con la cookie: 401', () =>
    sinRecibir(async () => {
      const [cabeza, cuerpo, firma] = ana.token.split('.') as [string, string, string];
      const datos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()) as object;
      const otro = Buffer.from(JSON.stringify({ ...datos, emp: hotelB.empresaId }));
      const nadie = Buffer.from('{"alg":"none"}').toString('base64url');
      for (const cabeceras of [
        {} as Record<string, string>,
        { Authorization: 'Bearer x' },
        { Authorization: `Bearer ${cabeza}.${otro.toString('base64url')}.${firma}` },
        { Authorization: `Bearer ${nadie}.${cuerpo}.` },
        { ...deLaApp(), ...conCookie(pin.refresh) },
      ])
        for (const metodo of ['GET', 'POST']) {
          const r = await pedir(metodo, SIN_RESERVA, {
            cabeceras: { ...cabeceras, 'X-Gesthor-Sede': hotelA.sedeId },
            ...(metodo === 'POST' ? { cuerpo: pedido(t!.tipoId, t!.ids[0]!) } : {}),
            desde: ipNueva(),
          });
          sinFuga(r, 401, Object.keys(cabeceras).join());
        }
    }));

  it('en una sede donde no trabaja, de otro hotel o rara: 403', () =>
    sinRecibir(async () => {
      for (const sede of [playa, hotelB.sedeId, randomUUID(), '', `${hotelA.sedeId}, ${playa}`]) {
        const ahi = conToken(ana.token, sede);
        sinFuga(await recibir(ahi, pedido(enPlaya!.tipoId, enPlaya!.ids[0]!)), 403, sede);
        sinFuga(await paraHoy(ahi), 403, sede);
      }
    }));

  it('una habitación o un tipo de otra sede o de otro hotel responden como inventados', () =>
    sinRecibir(async () => {
      for (const [codigo, casos] of [
        [
          'reserva.habitacion_ocupada',
          [enPlaya!.ids[0]!, enB!.ids[0]!, randomUUID()].map((h) => pedido(t!.tipoId, h)),
        ],
        [
          'disponibilidad.agotada',
          [enPlaya!, enB!, { tipoId: randomUUID(), ids: [randomUUID()] }].map((x) =>
            pedido(x.tipoId, x.ids[0]!),
          ),
        ],
      ] as const) {
        const rs = [];
        for (const p of casos) rs.push(await recibir(ana.llamar, p));
        for (const r of rs) niega(r, codigo);
        expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
      }
    }));

  it('los mismos ids en otro hotel no chocan ni se ven', async () => {
    const { p } = await recibido(ana.llamar, t!.tipoId, t!.ids[1]!);
    const { reservaId, llegadaId } = p;
    const [leo] = await recepcionistas(1, 'hotelB');
    const { r } = await recibido(leo!.llamar, enB!.tipoId, enB!.ids[1]!, { reservaId, llegadaId });
    expect(r.json?.numero).toBe(1001);
  });
});

describe('con PIN', () => {
  it('ve las libres y lo recibe a su nombre; en otra sede suya no', async () => {
    const vistas = await paraHoy(conPin);
    sinFuga(vistas, 200, 'libres');
    expect(ofrecidas(vistas).map((h) => h.habitacionId)).toContain(t!.ids[2]);
    const { p } = await recibido(conPin, t!.tipoId, t!.ids[2]!);
    const quienes = await consultar<{ usuario: string }>(
      `SELECT usuario_id AS usuario FROM plataforma.outbox WHERE carga->>'reservaId' = $1`,
      [p.reservaId],
    );
    expect(quienes.map((q) => q.usuario)).toEqual([luis.cuentaId, luis.cuentaId]);
    await sinRecibir(async () => {
      const alla = enSede(pin.token, playa);
      sinFuga(await recibir(alla, pedido(enPlaya!.tipoId, enPlaya!.ids[0]!)), 403, 'otra sede');
      sinFuga(await paraHoy(alla), 403, 'otra sede');
    });
  });

  it('por una empresa, exista o no, pide la contraseña', () =>
    sinRecibir(async () => {
      for (const companiaId of [agencia.companiaId, randomUUID()]) {
        const r = await recibir(conPin, pedido(t!.tipoId, t!.ids[3]!, { companiaId }));
        sinFuga(r, 403, 'empresa');
        expect(r.json?.codigo).toBe(CON_CLAVE);
      }
    }));

  it('repetir uno que vino por una empresa no lo delata', async () => {
    const { companiaId } = agencia;
    const { p: sin } = await recibido(ana.llamar, t!.tipoId, t!.ids[3]!);
    const { p: con } = await recibido(ana.llamar, t!.tipoId, t!.ids[4]!, { companiaId });
    await sinRecibir(async () => {
      const [a, b] = [
        await recibir(conPin, { ...sin, companiaId: null }),
        await recibir(conPin, { ...con, companiaId: null }),
      ];
      expect([b.estado, b.json?.compania, b.json?.codigo]).toEqual([a.estado, null, undefined]);
      expect(b.texto).not.toMatch(/Con Clave/);
      // Con la contraseña sí se sabe que era por una empresa: sin decirla es otro pedido.
      niega(await recibir(ana.llamar, { ...con, companiaId: null }), 'reserva.id_en_uso');
    });
  });
});
