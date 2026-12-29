import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  archivar,
  compania,
  COMPANIAS,
  conCompania,
  filaDe,
  reactivar,
  rutaDe,
  sinFuga,
  sinTocar,
} from './apoyo-companias';
import type { Llamar } from './apoyo-invitaciones';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  conRoles,
  estadoDe,
  fiada,
  hotelListo,
  type HotelListo,
  limpiarTraslados,
  niega,
  pasada,
  pasar,
  traslado,
} from './apoyo-traslados';
import { pedir, usarIpsDesde } from './cliente';

/** El plazo y el tope los pone solo el dueño (#101): quien administra no lo logra por ningún camino. */
const SOLO_DUENO = 'compania.credito_solo_dueno';
let dueno: Llamar;
let admin: Llamar;
let token: string;
let ana: Llamar;
let h: HotelListo;

usarIpsDesde(35328);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  ({ llamar: admin, token } = await conRoles('administrador', 'contador'));
  ana = (await conRoles('recepcion')).llamar;
  h = await hotelListo(dueno, 6);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

const CREDITOS = [
  ...[
    { plazoDias: 90, cupo: null },
    { plazoDias: 1, cupo: '1' },
  ],
  { plazoDias: 30, cupo: '5000000.00' },
];

describe('quien administra', () => {
  it('no la registra con crédito, ni repitiendo el pedido del dueño', async () => {
    const deDueno = await conCompania(dueno, { credito: CREDITOS[0] });
    await sinTocar(async () => {
      for (const credito of CREDITOS)
        niega(await admin('POST', COMPANIAS, compania({ credito })), 403, SOLO_DUENO);
      niega(await admin('POST', COMPANIAS, deDueno), 403, SOLO_DUENO);
      // Sin crédito no es la misma: ni la pisa ni se lo quita.
      const sin = await admin('POST', COMPANIAS, { ...deDueno, credito: null });
      sinFuga(sin, 409, 'mismo id');
    });
  });

  it('no se lo pone, cambia ni quita al editar, solo o entre otros cambios', async () => {
    const [sin, con] = [await conCompania(admin), await fiada('300000')];
    await sinTocar(async () => {
      for (const credito of CREDITOS)
        for (const resto of [{}, { razonSocial: 'Otra' }, { version: 99 }])
          for (const id of [sin.companiaId, con])
            niega(
              await admin('PATCH', rutaDe(id), { version: 1, credito, ...resto }),
              403,
              SOLO_DUENO,
            );
      niega(await admin('PATCH', rutaDe(con), { version: 1, credito: null }), 403, SOLO_DUENO);
      const crudo = `{"version":1,"credito":null,"credito":{"plazoDias":90,"cupo":null}}`;
      const cabeceras = {
        Authorization: `Bearer ${token}`,
        'X-Gesthor-Sede': inject('entorno').hotelA.sedeId,
      };
      niega(await pedir('PATCH', rutaDe(con), { crudo, cabeceras }), 403, SOLO_DUENO);
      for (const suelto of [
        { plazoDias: 90 },
        { cupo: '9' },
        { plazo_dias: 90 },
        { puedeFiar: true },
      ])
        sinFuga(await admin('PATCH', rutaDe(sin.companiaId), { version: 1, ...suelto }), 400, '');
    });
    // Lo demás sí, dejando el crédito como estaba.
    const igual = { plazoDias: 30, cupo: '300000.00' };
    const cambio = { version: 1, razonSocial: 'Corregida', credito: igual };
    sinFuga(await admin('PATCH', rutaDe(con), cambio), 200, 'el mismo crédito');
    expect(await filaDe(con)).toMatchObject({ plazo_dias: 30, cupo: '300000.00', version: 2 });
  });

  it('archivar y reactivar, o registrar de nuevo el NIT, no le da crédito a la que no tenía', async () => {
    const sin = await conCompania(admin);
    sinFuga(await admin('POST', archivar(sin.companiaId)), 204, 'archivar');
    const nueva = compania({ nit: sin.nit, credito: CREDITOS[0] });
    niega(await admin('POST', COMPANIAS, nueva), 403, SOLO_DUENO);
    sinFuga(await admin('POST', COMPANIAS, { ...nueva, credito: null }), 409, 'NIT archivado');
    const conCredito = { credito: CREDITOS[0], version: 1 };
    const r = await admin('POST', reactivar(sin.companiaId), conCredito);
    expect([204, 400]).toContain(r.estado);
    if (r.estado === 400) sinFuga(await admin('POST', reactivar(sin.companiaId)), 204, 'reactivar');
    expect(await filaDe(sin.companiaId)).toMatchObject({ plazo_dias: null, cupo: null });
    const { id } = await h.conLlegada(ana, { companiaId: sin.companiaId });
    niega(await pasar(admin, id, traslado(sin.companiaId)), 409, 'folio.empresa_sin_credito');
  });

  it('recepción y contador no tocan empresas', async () => {
    const contador = (await conRoles('contador')).llamar;
    const { companiaId } = await conCompania(admin);
    await sinTocar(async () => {
      for (const llamar of [ana, contador])
        for (const r of [
          await llamar('POST', COMPANIAS, compania()),
          await llamar('PATCH', rutaDe(companiaId), { version: 1, credito: CREDITOS[0] }),
          await llamar('POST', archivar(companiaId)),
        ])
          sinFuga(r, 403, 'sin permiso');
    });
  });
});

describe('con deuda', () => {
  it('no se archiva, ni con la sesión del dueño; bajarle el tope no toca lo que debe pero frena lo nuevo', async () => {
    const id = await fiada('480000');
    await pasada(ana, (await h.conLlegada(ana, { companiaId: id })).id, id);
    for (const llamar of [admin, dueno])
      niega(await llamar('POST', archivar(id)), 409, 'compania.con_saldo');
    const baja = { version: 1, credito: { plazoDias: 1, cupo: '1000' } };
    sinFuga(await dueno('PATCH', rutaDe(id), baja), 200, 'bajar el tope');
    const otra = (await h.conLlegada(ana, { companiaId: id })).id;
    for (const llamar of [ana, admin, dueno])
      niega(await pasar(llamar, otra, traslado(id)), 409, 'folio.cupo_excedido');
    expect((await estadoDe(dueno, id)).json).toMatchObject({ saldo: '240000.00' });
    sinFuga(await dueno('PATCH', rutaDe(id), { version: 2, credito: null }), 200, 'quitar');
    niega(await pasar(dueno, otra, traslado(id)), 409, 'folio.empresa_sin_credito');
    niega(await dueno('POST', archivar(id)), 409, 'compania.con_saldo');
  });
});
