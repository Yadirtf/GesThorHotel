import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  anularle,
  cajasAbiertas,
  niega,
  pagado,
  pagarle,
  pago,
  queda,
  retuvo,
  rutaPagos,
  sinCobrar,
  sinFuga,
} from './apoyo-pagar-compania';
import { deudaEn, deudora, fiarle } from './apoyo-pagos-compania';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { conToken, despedir } from './apoyo-reservas';
import { como, tokenDe } from './apoyo-sedes';
import { conRoles, hotelListo, limpiarTraslados } from './apoyo-traslados';
import { conCookie, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Anotar y anular lo que paga una empresa (#101) sin permiso, con PIN, desde otra sede u otro hotel. */
const { hotelA } = inject('entorno');
const { sedeId: centro, sedeSinRol: playa } = hotelA;
const [SIN_EMPRESA, SIN_PAGO] = ['folio.empresa_no_encontrada', 'folio.pago_no_encontrado'];
type Quien = Awaited<ReturnType<typeof conRoles>>;
let dueno: Llamar;
let deB: Llamar;
let jefa: Quien;
let cobra: Quien;
let luis: Persona;
let empresa: string;
let deEmpresaB: string;
let aqui: string;
let vivo: string;

usarIpsDesde(37888);
beforeAll(async () => {
  await limpiarPines();
  await limpiarTraslados();
  dueno = await como('dueno');
  deB = await como('dueno', 'hotelB');
  jefa = await conRoles('administrador', 'recepcion');
  // Administra las dos sedes: la cuenta del dueño la comparten todos los archivos y tiene tope.
  cobra = await conRoles('administrador', 'administrador');
  aqui = await (await hotelListo(dueno, 1)).reservada(jefa.llamar);
  const alla = await (
    await hotelListo(await como('dueno', 'hotelA', playa), 1)
  ).reservada(jefa.enOtra);
  const enB = await (await hotelListo(deB, 1)).reservada(deB);
  for (const reserva of [aqui, alla, enB]) await cajasAbiertas(reserva);
  empresa = await deudora(aqui, '101000');
  await fiarle(empresa, alla, '100000');
  deEmpresaB = await deudora(enB, '100000', 'hotelB');
  vivo = await pagado(cobra.llamar, empresa, pago({ saldoVisto: '101000.00' }));
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarTraslados();
  if (luis) await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
});

const todas = (llamar: Llamar) =>
  Promise.all([
    pagarle(llamar, empresa),
    pagarle(llamar, empresa, retuvo()),
    pagarle(llamar, empresa, pago({ pagoId: vivo, saldoVisto: '101000.00' })),
    pagarle(llamar, empresa, {}),
    anularle(llamar, empresa, vivo),
    anularle(llamar, randomUUID(), randomUUID(), {}),
  ]);

describe('sin entrar', () => {
  it('sin token, falso, trucado, en la dirección o en la cookie: 401', () =>
    sinCobrar(async () => {
      const [cabeza, cuerpo] = jefa.token.split('.') as [string, string];
      const nadie: Llamar = (metodo, ruta, c) =>
        pedir(metodo, ruta, { cuerpo: c, desde: ipNueva() });
      const falsas = ['x', `${cabeza}.${cuerpo}.`, `${jefa.token}x`].map((t) =>
        conToken(t, centro),
      );
      const enCookie: Llamar = (metodo, ruta, c) =>
        pedir(metodo, `${ruta}?token=${jefa.token}`, {
          ...{ cuerpo: c, desde: ipNueva() },
          cabeceras: { ...conCookie(jefa.token), 'X-Gesthor-Sede': centro },
        });
      for (const llamar of [nadie, ...falsas, enCookie])
        for (const r of await todas(llamar)) sinFuga(r, 401, 'sin entrar');
    }));
});

describe('por rol', () => {
  it('recepción, contador, ama de llaves, mantenimiento y camarera: 403 aunque tengan caja', () =>
    sinCobrar(async () => {
      for (const rol of [
        ...(['recepcion', 'contador', 'ama-de-llaves', 'mantenimiento'] as const),
        'camarera',
      ] as const) {
        const e = await conRoles(rol === 'camarera' ? 'recepcion' : rol);
        if (rol === 'camarera')
          await consultar("UPDATE roles_sede SET rol = 'camarera' WHERE miembro_id = $1", [
            e.miembroId,
          ]);
        await cajasAbiertas(aqui);
        for (const r of await todas(e.llamar)) sinFuga(r, 403, rol);
        // Sin ningún rol en la otra sede tampoco.
        for (const r of await todas(e.enOtra)) sinFuga(r, 403, `${rol} en la otra`);
      }
    }));

  it('administra una sede y recibe en la otra: allá no cobra, ni sin decir sede', () =>
    sinCobrar(async () => {
      for (const r of await todas(jefa.enOtra)) sinFuga(r, 403, 'en la otra');
      for (const sede of ['', 'x', randomUUID(), `${centro},${playa}`]) {
        const r = await pagarle(conToken(jefa.token, sede), empresa);
        expect([400, 403], sede).toContain(r.estado);
        sinFuga(r, r.estado, sede);
      }
    }));

  it('con PIN nada, ni ascendiendo a quien ya entró', async () => {
    const equipo = await marcado((await entrarCon(hotelA)).token);
    luis = await personaConPin();
    const conPin = conToken((await abrirConPin(equipo.cookie, luis)).token, centro);
    await cajasAbiertas(aqui);
    await sinCobrar(async () => {
      for (const r of await todas(conPin)) niega(r, 403, 'cuenta.requiere_contrasena');
      await consultar("UPDATE roles_sede SET rol = 'administrador' WHERE miembro_id = $1", [
        luis.miembroId,
      ]);
      for (const r of await todas(conPin)) expect([401, 403], r.texto).toContain(r.estado);
    });
  });
});

describe('otro hotel y otra sede', () => {
  it('desde el otro hotel no existe ni la empresa ni el pago; con la sede ajena, 403', () =>
    sinCobrar(async () => {
      const [ajena, nada] = [await pagarle(deB, empresa), await pagarle(deB, randomUUID())];
      niega(ajena, 404, SIN_EMPRESA);
      expect(ajena.texto).toBe(nada.texto);
      niega(await anularle(deB, empresa, vivo), 404, SIN_EMPRESA);
      niega(await anularle(deB, deEmpresaB, vivo), 404, SIN_PAGO);
      niega(await pagarle(cobra.llamar, deEmpresaB), 404, SIN_EMPRESA);
      const cruzada = conToken(await tokenDe('dueno', 'hotelB'), centro);
      for (const r of await todas(cruzada)) sinFuga(r, 403, 'sede de A');
    }));

  it('el mismo id de pago en los dos hoteles: cada uno el suyo', async () => {
    await pagado(deB, deEmpresaB, pago({ pagoId: vivo }));
    queda(await anularle(deB, deEmpresaB, vivo), 100_000);
    expect(await deudaEn(empresa, centro)).toBe(100_000);
  });

  it('en la otra sede del hotel ni se anula ni se reutiliza; cada deuda es de su sede', async () => {
    const enPlaya = cobra.enOtra;
    await sinCobrar(async () => {
      niega(await anularle(enPlaya, empresa, vivo), 404, SIN_PAGO);
      niega(await pagarle(enPlaya, empresa, pago({ pagoId: vivo })), 409, 'folio.id_en_uso');
      // Debe 200.000 en total, pero aquí solo la mitad.
      const todo = { monto: '200000.00', saldoVisto: '200000.00' };
      niega(await pagarle(enPlaya, empresa, pago(todo)), 409, 'folio.deuda_cambio');
      const deMas = pago({ monto: '100001.00' });
      niega(await pagarle(enPlaya, empresa, deMas), 409, 'folio.pago_mayor_a_la_deuda');
    });
    queda(await pagarle(enPlaya, empresa, pago({ monto: '100000.00' })), 0);
    expect([await deudaEn(empresa, centro), await deudaEn(empresa, playa)]).toEqual([100_000, 0]);
  });
});

it('los métodos y rutas vecinas no abren nada', () =>
  sinCobrar(async () => {
    const jefe = (metodo: string, ruta: string) =>
      pedir(metodo, ruta, {
        ...{ cuerpo: metodo === 'GET' ? undefined : pago(), desde: ipNueva() },
        cabeceras: { Authorization: `Bearer ${jefa.token}`, 'X-Gesthor-Sede': centro },
      });
    for (const [metodo, ruta] of [
      ...(['GET', 'PUT', 'PATCH', 'DELETE'] as const).map((m) => [m, rutaPagos(empresa)] as const),
      ...(['PUT', 'PATCH', 'DELETE'] as const).map(
        (m) => [m, `${rutaPagos(empresa)}/${vivo}`] as const,
      ),
      ...[['DELETE', `${rutaPagos(empresa)}/${vivo}/anulacion`] as const],
    ])
      expect((await jefe(metodo, ruta)).estado, `${metodo} ${ruta}`).toBe(404);
  }));
