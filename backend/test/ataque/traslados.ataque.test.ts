import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conCompania } from './apoyo-companias';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir } from './apoyo-reservas';
import { consumido } from './apoyo-repartos';
import { como, tokenDe } from './apoyo-sedes';
import {
  CARTERA,
  conRoles,
  debe,
  deshacerPase,
  estadoDe,
  fiada,
  hotelListo,
  type HotelListo,
  limpiarTraslados,
  niega,
  pasada,
  pasar,
  sinFuga,
  sinPasar,
  traslado,
  verTraslados,
} from './apoyo-traslados';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Pasar una cuenta a una empresa (#101) sin permiso, desde otra sede u otro hotel. */
const { hotelA } = inject('entorno');
const playa = hotelA.sedeSinRol;
const NO_HAY = 'folio.reserva_no_encontrada';
type Persona = Awaited<ReturnType<typeof conRoles>>;
let ana: Persona;
let admin: Persona;
let dueno: Llamar;
let deB: Llamar;
let aqui: HotelListo;
let empresa: string;
let deEmpresaB: string;
let reserva: string;
let vivo: string;

usarIpsDesde(33024);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  deB = await como('dueno', 'hotelB');
  aqui = await hotelListo(dueno, 6);
  ana = await conRoles('recepcion');
  admin = await conRoles('administrador');
  empresa = await fiada();
  deEmpresaB = await fiada(null, 'hotelB');
  reserva = (await aqui.conLlegada(ana.llamar, { companiaId: empresa })).id;
  vivo = (await pasada(ana.llamar, reserva, empresa)).trasladoId;
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

const todas = (llamar: Llamar, id = reserva) => [
  verTraslados(llamar, id),
  pasar(llamar, id, traslado(empresa)),
  deshacerPase(llamar, id, vivo),
  llamar('GET', CARTERA),
  estadoDe(llamar, empresa),
];

describe('sin entrar', () => {
  it('sin token, falso, trucado o en la dirección: 401', () =>
    sinPasar(async () => {
      const [cabeza, cuerpo] = ana.token.split('.') as [string, string];
      const nadie: Llamar = (metodo, ruta, c) => pedir(metodo, ruta, { cuerpo: c });
      const llamadas = ['x', `${cabeza}.${cuerpo}.`, `${ana.token}x`].map((t) =>
        conToken(t, hotelA.sedeId),
      );
      for (const llamar of [nadie, ...llamadas])
        for (const r of await Promise.all(todas(llamar))) sinFuga(r, 401, 'sin entrar');
      const r = await pedir('GET', `${CARTERA}?token=${ana.token}`, { desde: ipNueva() });
      expect([400, 401]).toContain(r.estado);
    }));
});

describe('por rol', () => {
  it('recepción pasa y ve, pero ni deshace ni ve lo que deben', () =>
    sinPasar(async () => {
      sinFuga(await verTraslados(ana.llamar, reserva), 200, 'ver');
      for (const r of (await Promise.all(todas(ana.llamar))).slice(2)) sinFuga(r, 403, 'recepción');
    }));

  it('camarera, mantenimiento y sin rol: nada. El contador, solo la cartera', () =>
    sinPasar(async () => {
      for (const rol of ['ama-de-llaves', 'mantenimiento'] as const)
        for (const r of await Promise.all(todas((await conRoles(rol)).llamar)))
          sinFuga(r, 403, rol);
      const rs = await Promise.all(todas((await conRoles('contador')).llamar));
      expect(rs.map((r) => r.estado)).toEqual([403, 403, 403, 200, 200]);
      for (const r of await Promise.all(todas(admin.enOtra))) sinFuga(r, 403, 'sin rol allá');
    }));

  it('recepción no elige la empresa si la reserva no viene por ninguna; quien anula pagos, sí', async () => {
    const { id } = await aqui.conLlegada(ana.llamar);
    await sinPasar(async () => {
      for (const c of [empresa, randomUUID(), deEmpresaB])
        niega(await pasar(ana.llamar, id, traslado(c)), 403, 'folio.sin_empresa');
    });
    await pasada(admin.llamar, id, empresa);
    // Ya elegida, recepción pasa a la misma lo que aparezca en esa cuenta: a otra, o de otra cuenta, no.
    const nuevo = { saldoVisto: '5000.00' };
    await consumido(ana.llamar, id);
    niega(await pasar(ana.llamar, id, traslado(deEmpresaB, nuevo)), 409, 'folio.empresa_distinta');
    niega(
      await pasar(ana.llamar, id, traslado(empresa, { ...nuevo, cuenta: 2 })),
      403,
      'folio.sin_empresa',
    );
    await pasada(ana.llamar, id, empresa, nuevo);
  });

  it('la de la reserva no se cambia por otra, ni siendo el dueño', async () => {
    const { id } = await aqui.conLlegada(ana.llamar, { companiaId: empresa });
    const otra = await fiada();
    await sinPasar(async () => {
      for (const llamar of [ana.llamar, admin.llamar, dueno])
        for (const c of [otra, deEmpresaB, randomUUID()])
          niega(await pasar(llamar, id, traslado(c)), 409, 'folio.empresa_distinta');
    });
  });
});

describe('otro hotel y otra sede', () => {
  it('desde el otro hotel la reserva, el pase y la empresa no existen, tampoco con la sede ajena', () =>
    sinPasar(async () => {
      niega(await verTraslados(deB, reserva), 404, NO_HAY);
      for (const c of [empresa, deEmpresaB])
        niega(await pasar(deB, reserva, traslado(c)), 404, NO_HAY);
      niega(await deshacerPase(deB, reserva, vivo), 404, NO_HAY);
      niega(await estadoDe(deB, empresa), 404, 'folio.empresa_no_encontrada');
      expect((await deB('GET', CARTERA)).json).toEqual({ empresas: [], hayMas: false });
      const cruzada = conToken(await tokenDe('dueno', 'hotelB'), hotelA.sedeId);
      for (const r of await Promise.all(todas(cruzada))) sinFuga(r, 403, 'sede de A');
    }));

  it('la empresa del otro hotel no se distingue de una inventada', async () => {
    const { id } = await aqui.conLlegada(ana.llamar);
    await sinPasar(async () => {
      const [ajena, nada] = [
        await pasar(admin.llamar, id, traslado(deEmpresaB)),
        await pasar(admin.llamar, id, traslado(randomUUID())),
      ];
      niega(ajena, 404, 'folio.empresa_no_encontrada');
      expect(ajena.texto).toBe(nada.texto);
      expect((await estadoDe(dueno, deEmpresaB)).texto).toBe(
        (await estadoDe(dueno, randomUUID())).texto,
      );
    });
  });

  it('desde la otra sede del mismo hotel tampoco se pasa ni se deshace', () =>
    sinPasar(async () => {
      const enPlaya = await como('dueno', 'hotelA', playa);
      niega(await verTraslados(enPlaya, reserva), 404, NO_HAY);
      niega(await pasar(enPlaya, reserva, traslado(empresa)), 404, NO_HAY);
      niega(await deshacerPase(enPlaya, reserva, vivo), 404, NO_HAY);
    }));

  it('el mismo id de empresa en los dos hoteles: cada deuda es de su hotel', async () => {
    const gemela = (await conCompania(deB, { companiaId: empresa })).companiaId;
    const suya = (await estadoDe(deB, gemela)).json;
    expect(suya).toMatchObject({ saldo: '0.00', enOtrasSedes: '0.00', renglones: [] });
    // La de A debe; la de B se puede archivar.
    sinFuga(await deB('POST', `/api/v1/companias/${gemela}/archivar`), 204, 'archivar en B');
    expect((await debe(empresa))[0]).toBeGreaterThan(0);
  });

  it('el pase de una reserva no se deshace desde otra', async () => {
    const { id } = await aqui.conLlegada(ana.llamar, { companiaId: empresa });
    const jefa = (await conRoles('administrador')).llamar;
    await sinPasar(async () => {
      for (const t of [vivo, randomUUID(), 'x', `${vivo}'--`])
        sinFuga(await deshacerPase(jefa, id, encodeURIComponent(t)), 404, t);
    });
  });
});
