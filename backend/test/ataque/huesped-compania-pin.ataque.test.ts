import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  type CompaniaPedida,
  conCompania,
  OPCIONES,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import {
  asociar,
  buscar,
  type Ficha,
  fotoHuespedes,
  HUESPEDES,
  idsDe,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  ruta,
} from './apoyo-huespedes';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { conToken } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** La empresa del huésped (#92) con PIN: ni se pone, ni se quita, ni se ve. */
const { hotelA } = inject('entorno');
let luis: Persona;
let conPin: Llamar;
let agencia: CompaniaPedida;
let f: Ficha;

usarIpsDesde(17408);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  await limpiarHuespedes();
  await vaciarCompanias();
  const leido = await ponerContacto('hotelA');
  const admin = await como('administrador');
  agencia = await conCompania(admin, { razonSocial: 'Viajes Con Clave' });
  f = await registrar(admin, leido);
  sinFuga(await asociar(admin, f.huespedId, agencia.companiaId), 200, 'asociar');
  const caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
  conPin = conToken((await abrirConPin(caja.cookie, luis)).token, hotelA.sedeId);
});
afterAll(async () => {
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
  await limpiarHuespedes();
  await vaciarCompanias();
  await limpiarPines();
  await restaurarHoteles();
});
const intentos = (): [string, string, unknown][] => [
  ['PUT', ruta(f.huespedId, '/compania'), { companiaId: agencia.companiaId, version: 2 }],
  ['PUT', ruta(f.huespedId, '/compania'), { companiaId: null, version: 2 }],
  ['POST', OPCIONES, { texto: '' }],
  ['GET', ruta(f.huespedId), undefined],
];

describe('con PIN', () => {
  it('repetir el registro de un huésped no revela por cuál empresa viene', async () => {
    // La búsqueda con PIN da el id, y quien lo atiende ya sabe lo demás. La ficha, en cambio, no se abre con PIN.
    const r = await buscar(conPin, f.documento!.numero);
    expect(idsDe(r)).toEqual([f.huespedId]);
    expect(r.texto).not.toContain('Con Clave');
    const repetido = await conPin('POST', HUESPEDES, f);
    sinFuga(repetido, 201, 'repetir con PIN');
    expect(repetido.texto).not.toContain('Con Clave');
  });

  it('no asocia, no quita ni ve opciones, tampoco con rol de administrador', async () => {
    const antes = await fotoHuespedes('hotelA');
    for (const v of intentos()) {
      const r = await conPin(...v);
      sinFuga(r, 403, v[1]);
      expect(codigo(r), v[1]).toBe('cuenta.requiere_contrasena');
    }
    await consultar("UPDATE roles_sede SET rol = 'administrador' WHERE miembro_id = $1", [
      luis.miembroId,
    ]);
    for (const v of intentos()) expect([401, 403], v[1]).toContain((await conPin(...v)).estado);
    expect(await fotoHuespedes('hotelA')).toEqual(antes);
  });
});
