import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { apartado, apartar, liberar, plazo } from './apoyo-bloqueos';
import { cotizar, cuerpo, guardada, limpiar, mover } from './apoyo-cambios';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { CON_DESCUENTO, conConvenio, puesto } from './apoyo-convenios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { agregar, crear, GRUPOS, habitaciones, vendido, venta, ver } from './apoyo-grupos';
import { consultar } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { gerentes, type PlanPedido } from './apoyo-planes';
import {
  conToken,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
} from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Con PIN, un grupo de empresa se ve como uno sin responsable (#246, ADR-0026 punto 14): ni cuál es ni su convenio. */
const { hotelA } = inject('entorno');
const CON_CLAVE = 'cuenta.requiere_contrasena';
const CALENDARIO = `/api/v1/calendario?desde=${dia(9)}&noches=5`;
let admin: Llamar;
let ana: Llamar;
let conPin: Llamar;
let luis: Persona;
let tipo: TipoSembrado;
let agencia: CompaniaPedida;
let suyo: PlanPedido;

usarIpsDesde(20992);
beforeAll(async () => {
  await limpiarPines();
  await limpiar();
  await vaciarCompanias();
  admin = (await gerentes(1))[0]?.llamar ?? (await como('dueno'));
  tipo = await enVenta(await como('dueno'), 24);
  ana = (await recepcionistas(1))[0]?.llamar ?? admin;
  agencia = await conCompania(admin, { razonSocial: 'Viajes Con Clave' });
  suyo = await conConvenio(admin, { nombre: 'Tarifa Viajes Con Clave' });
  await puesto(admin, agencia.companiaId, suyo.planId);
  const caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
  conPin = conToken((await abrirConPin(caja.cookie, luis)).token, hotelA.sedeId);
});
afterAll(async () => {
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
  await despedir();
  await limpiar();
  await vaciarCompanias();
  await limpiarPines();
});

const callada = (r: Respuesta, estado: number, que: string) => {
  sinFuga(r, estado, que);
  expect(r.texto, que).not.toMatch(/Con Clave|deCompania/);
  for (const dato of [agencia.companiaId, suyo.planId, String(agencia.nit)])
    expect(r.texto, que).not.toContain(dato);
};
const deEmpresa = (cambios = {}) =>
  vendido(ana, tipo.tipoId, 2, { companiaId: agencia.companiaId, ...cambios });
/** Con el convenio de la empresa. */
const conSuTarifa = () => deEmpresa({ planId: suyo.planId, totalVisto: '432000.00' });

describe('mirar', () => {
  it('ninguna salida la dice: grupo, reserva, número, lista, cuenta, costo ni calendario', async () => {
    const { p, r, ids } = await conSuTarifa();
    expect(r.json?.empresa).toMatchObject({ companiaId: agencia.companiaId, archivada: false });
    await apartado(ana, tipo.tipoId, 2, { companiaId: agencia.companiaId });
    const una = `${RESERVAS}/${ids[0]}`;
    const numero = String((await ana('GET', una)).json?.numero);
    const rutas = [
      ...[`${GRUPOS}/${p.grupoId}`, una, `${RESERVAS}/numero/${numero}`, RESERVAS],
      ...[`${una}/folio`, `${una}/cancelacion`, CALENDARIO],
    ];
    for (const ruta of rutas) callada(await conPin('GET', ruta), 200, ruta);
    // Las mismas rutas sí la nombran con contraseña: el ataque mira donde está el dato.
    for (const ruta of [rutas[0], una, RESERVAS, CALENDARIO])
      expect((await ana('GET', ruta ?? '')).texto, ruta).toContain('Viajes Con Clave');
    const calendario = (await conPin('GET', CALENDARIO)).texto;
    expect(calendario).toContain(p.grupoId);
    expect(calendario).toMatch(/"bloqueoId"/);
  });

  it('no se distingue de uno sin responsable, ni con la empresa archivada', async () => {
    const otra = await conCompania(admin, { razonSocial: 'Otra Con Clave' });
    const { p } = await deEmpresa({ companiaId: otra.companiaId });
    const { p: nadie } = await vendido(ana, tipo.tipoId);
    const forma = async (grupoId: string) => {
      const r = await ver(conPin, grupoId);
      callada(r, 200, 'grupo');
      expect(r.json).toMatchObject({ responsable: null, empresa: null });
      return r.texto
        .replaceAll(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id')
        .replaceAll(/"numero":\d+/g, '"numero":0');
    };
    const esperado = await forma(nadie.grupoId);
    expect(await forma(p.grupoId)).toBe(esperado);
    sinFuga(await admin('POST', archivar(otra.companiaId)), 204, 'archivar');
    expect(await forma(p.grupoId)).toBe(esperado);
  });
});

describe('cambiar', () => {
  it('mover, alargar y cancelar una suya responden sin decirla, y nada la quita', async () => {
    const { p, ids } = await conSuTarifa();
    const [una = '', otra = ''] = ids;
    const { habitacion } = await guardada(una);
    const alargada = cuerpo(habitacion, [10, 13], { totalVisto: '324000.00' });
    callada(await cotizar(conPin, una, habitacion, [10, 13]), 200, 'cotizar');
    callada(await mover(conPin, una, alargada), 200, 'alargar');
    callada(await mover(conPin, una, alargada), 200, 'repetir');
    const cancelacion = { motivo: 'huesped', penalidadVista: '0.00' };
    for (const que of ['cancelar', 'repetir la cancelación'])
      callada(await conPin('POST', `${RESERVAS}/${otra}/cancelacion`, cancelacion), 200, que);
    expect((await ver(ana, p.grupoId)).json?.responsable).toBe('Viajes Con Clave');
  });
});

describe('repetir y tantear', () => {
  it('vender, agregar, apartar, alargar, liberar y listar piden la contraseña', async () => {
    const { p } = await deEmpresa();
    const { p: b } = await apartado(ana, tipo.tipoId, 1, { companiaId: agencia.companiaId });
    await sinVender(async () => {
      for (const r of [
        await crear(conPin, p),
        await crear(conPin, { ...p, companiaId: null }),
        await agregar(conPin, p.grupoId, venta(habitaciones(tipo.tipoId, 1))),
        await apartar(conPin, b),
        await apartar(conPin, { ...b, companiaId: null }),
        await plazo(conPin, b.bloqueoId, dia(6)),
        await liberar(conPin, b.bloqueoId),
        await conPin('GET', GRUPOS),
      ]) {
        callada(r, 403, 'con clave');
        expect(codigo(r)).toBe(CON_CLAVE);
      }
    });
  });

  it('repetir una de sus reservas como suelta falla igual que con la de un grupo sin responsable', async () => {
    const { ids } = await conSuTarifa();
    const { ids: deNadie } = await vendido(ana, tipo.tipoId);
    await sinVender(async () => {
      const suelta = await reservar(conPin, pedido(tipo.tipoId, { reservaId: deNadie[0] }));
      sinFuga(suelta, 409, 'sin responsable');
      for (const cambios of [
        {},
        { totalVisto: CON_DESCUENTO },
        { planId: suyo.planId, totalVisto: CON_DESCUENTO },
      ]) {
        const r = await reservar(conPin, pedido(tipo.tipoId, { reservaId: ids[0], ...cambios }));
        callada(r, 409, 'de empresa');
        expect(r.json).toEqual(suelta.json);
      }
    });
  });
});
