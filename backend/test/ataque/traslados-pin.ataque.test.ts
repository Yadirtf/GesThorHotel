import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { rutaDe } from './apoyo-companias';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { ver } from './apoyo-folios';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { conToken, despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { consultar } from './apoyo-habitaciones';
import {
  CARTERA,
  conRoles,
  deshacerPase,
  estadoDe,
  fiada,
  hotelListo,
  limpiarTraslados,
  niega,
  pasada,
  pasar,
  rutaTraslados,
  sinFuga,
  sinPasar,
  traslado,
  verTraslados,
} from './apoyo-traslados';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Desde un equipo compartido con PIN (#101, ADR-0033 punto 11): ni pasar, ni deshacer, ni ver la empresa. */
const { hotelA } = inject('entorno');
const CON_CLAVE = 'cuenta.requiere_contrasena';
let luis: Persona;
let token: string;
let conPin: Llamar;
let empresa: string;
let porPasar: string;
let pasadaYa: string;
let trasladoId: string;

usarIpsDesde(35840);
beforeAll(async () => {
  await limpiarPines();
  await limpiarTraslados();
  const caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
  ({ token } = await abrirConPin(caja.cookie, luis));
  conPin = conToken(token, hotelA.sedeId);
  const ana = (await conRoles('recepcion')).llamar;
  const h = await hotelListo(await como('dueno'), 2);
  empresa = await fiada();
  porPasar = (await h.conLlegada(ana, { companiaId: empresa })).id;
  pasadaYa = (await h.conLlegada(ana, { companiaId: empresa })).id;
  ({ trasladoId } = await pasada(ana, pasadaYa, empresa));
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarTraslados();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
});

const intentos = () => [
  verTraslados(conPin, pasadaYa),
  verTraslados(conPin, porPasar),
  pasar(conPin, porPasar, traslado(empresa)),
  pasar(conPin, porPasar, {}),
  pasar(conPin, pasadaYa, traslado(empresa, { trasladoId })),
  deshacerPase(conPin, pasadaYa, trasladoId),
  conPin('GET', CARTERA),
  estadoDe(conPin, empresa),
  conPin('PATCH', rutaDe(empresa), { version: 1, credito: null }),
];

describe('con PIN', () => {
  it('ninguna ruta, ni con el cuerpo bueno, ni malo, ni repetido', () =>
    sinPasar(async () => {
      for (const r of await Promise.all(intentos())) niega(r, 403, CON_CLAVE);
    }));

  it('con trucos de ruta o de método tampoco', () =>
    sinPasar(async () => {
      const base = rutaTraslados(porPasar);
      for (const [metodo, ruta] of [
        ...[
          ['POST', `${base}/`],
          ['POST', base.toUpperCase()],
          ['HEAD', base],
        ],
        ...[
          ['POST', base.replace('/folio', '//folio')],
          ['PUT', base],
        ],
        ...[
          ['POST', `${base}/../traslados`],
          ['POST', `${base}%2f`],
          ['GET', `${CARTERA}/`],
        ],
        ...[
          ['HEAD', CARTERA],
          ['GET', `/api/v1/reservas/../cartera`],
        ],
      ] as [string, string][]) {
        const r = await pedir(metodo, ruta, {
          ...{ cuerpo: metodo === 'POST' ? traslado(empresa) : undefined, desde: ipNueva() },
          cabeceras: {
            Authorization: `Bearer ${token}`,
            'X-Gesthor-Sede': hotelA.sedeId,
            'X-HTTP-Method-Override': 'POST',
          },
        });
        expect([400, 403, 404], `${metodo} ${ruta} ${r.texto}`).toContain(r.estado);
      }
    }));

  it('la cuenta sí se ve, sin a cuál empresa pasó', async () => {
    const r = await ver(conPin, pasadaYa);
    sinFuga(r, 200, 'cuenta');
    expect(r.json).toMatchObject({ saldo: '0.00' });
    expect(r.texto).not.toMatch(/compania|razonSocial|"empresa"/i);
    expect(r.texto).not.toContain(empresa);
    expect(r.texto).not.toContain(trasladoId);
  });

  it('ascenderlo a administrador no le abre nada con la sesión de PIN', async () => {
    await consultar("UPDATE roles_sede SET rol = 'administrador' WHERE miembro_id = $1", [
      luis.miembroId,
    ]);
    await sinPasar(async () => {
      for (const r of await Promise.all(intentos())) expect([401, 403]).toContain(r.estado);
    });
  });
});
