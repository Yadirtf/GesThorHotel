import { randomInt } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { registroEnBase } from './apoyo-auditoria';
import {
  apartadasEn,
  apartado,
  apartar,
  eventosDe,
  guardado,
  liberar,
  masPara,
  niega,
  pedidoBloqueo,
  plazo,
  sinFuga,
  sinTocar,
  vencer,
} from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { GRUPOS, porTurnos, ver } from './apoyo-grupos';
import { registroDesde } from './apoyo-habitaciones';
import {
  letra,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  revocar,
  sembrarFicha,
} from './apoyo-huespedes';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Qué se sabe de quien responde y de lo apartado (#93, ADR-0015): respuestas, calendario, eventos y registro. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
/** Otro nombre cada vez: así lo que dejó un caso no se confunde con lo del siguiente. */
const nombreNuevo = (): string =>
  `Zenobia${Array.from({ length: 8 }, () => letra(randomInt(97, 123))).join('')}`;
let personal: Empleado[];
let tipo: TipoSembrado;
let leido: Leido;
let huespedB: string;
const quien = porTurnos(() => personal);
const calendario = (llamar = quien()): Promise<Respuesta> =>
  llamar('GET', `/api/v1/calendario?desde=${dia(6)}&noches=14`);

usarIpsDesde(13312);
beforeAll(async () => {
  await limpiarHuespedes();
  await limpiar();
  leido = await ponerContacto('hotelA');
  huespedB = (await sembrarFicha('hotelB', await ponerContacto('hotelB'))).huespedId;
  tipo = await enVenta(await como('dueno'), 20);
  personal = await recepcionistas(8);
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
});

async function deZenobia() {
  const nombre = nombreNuevo();
  const f = await registrar(quien(), leido, { nombres: nombre, apellidos: 'Reservada' });
  return {
    f,
    nombre,
    ...(await apartado(quien(), tipo.tipoId, 2, { responsableId: f.huespedId })),
  };
}
/** Lo mismo, y después retira su autorización. */
async function revocada() {
  const z = await deZenobia();
  sinFuga(await revocar(await como('dueno'), z.f.huespedId), 200, 'revocar');
  return z;
}
async function enTodas(grupoId: string): Promise<string> {
  const rs = [await ver(quien(), grupoId), await quien()('GET', GRUPOS), await calendario()];
  for (const r of rs) expect(r.estado, r.texto).toBe(200);
  return rs.map((r) => r.texto).join('\n');
}

describe('quien retira su autorización', () => {
  it('no se le aparta más ni se le alarga; acortar y liberar sí', async () => {
    const { p, f } = await revocada();
    const NO = 'reserva.huesped_no_disponible';
    await sinTocar(async () => {
      niega(await apartar(quien(), masPara(p.grupoId, tipo.tipoId)), 409, NO, 'su grupo');
      const nuevo = pedidoBloqueo(tipo.tipoId, 1, { responsableId: f.huespedId });
      niega(await apartar(quien(), nuevo), 409, NO, 'grupo nuevo');
      niega(await plazo(quien(), p.bloqueoId, dia(8)), 409, NO, 'alargar');
    });
    sinFuga(await plazo(quien(), p.bloqueoId, dia(4)), 200, 'acortar');
    await sinTocar(async () => {
      // Volver a la fecha de antes, o mentir sobre la que se veía, también es alargar.
      niega(await plazo(quien(), p.bloqueoId, dia(5), dia(4)), 409, NO, 'volver');
      const miente = await plazo(quien(), p.bloqueoId, dia(5), dia(9));
      niega(miente, 409, 'bloqueo.cambio_entretanto');
    });
    sinFuga(await liberar(quien(), p.bloqueoId), 200, 'liberar');
  });

  it('se nombra mientras siga apartado; liberado o vencido, en ninguna parte', async () => {
    const [uno, dos] = [await revocada(), await revocada()];
    expect(await enTodas(uno.p.grupoId)).toContain(uno.nombre);
    sinFuga(await liberar(quien(), uno.p.bloqueoId), 200, 'liberar');
    await vencer(dos.p.bloqueoId);
    for (const { p, nombre } of [uno, dos]) expect(await enTodas(p.grupoId)).not.toContain(nombre);
    const tarde = await apartar(quien(), uno.p);
    sinFuga(tarde, 201, 'reintento');
    expect(tarde.texto).not.toContain(uno.nombre);
  });

  it('la huésped de otra empresa: el mismo rechazo que quien no autoriza', async () => {
    const { f } = await revocada();
    await sinTocar(async () => {
      const [suya, ajena] = [
        await apartar(quien(), pedidoBloqueo(tipo.tipoId, 1, { responsableId: f.huespedId })),
        await apartar(quien(), pedidoBloqueo(tipo.tipoId, 1, { responsableId: huespedB })),
      ];
      niega(ajena, 409, 'reserva.huesped_no_disponible');
      expect(ajena.json).toEqual(suya.json);
    });
  });
});

describe('lo que se responde y se escribe', () => {
  it('las respuestas no traen ids de ficha, de habitación ni de sede', async () => {
    const { r, f } = await deZenobia();
    const [visto] = apartadasEn(r);
    expect(Object.keys(visto ?? {}).sort()).toEqual([
      ...['bloqueoId', 'entrada', 'habitaciones', 'hasta', 'salida'],
    ]);
    expect(visto?.habitaciones).toEqual([{ tipoId: tipo.tipoId, tipo: tipo.nombre, cuantas: 2 }]);
    expect(r.cabeceras['cache-control']).toContain('no-store');
    for (const id of [f.huespedId, ...tipo.ids, hotelA.sedeId, hotelA.empresaId])
      expect(r.texto).not.toContain(id);
  });

  it('el calendario de otra sede u otra empresa no muestra lo apartado aquí', async () => {
    const { p, nombre } = await deZenobia();
    const mio = await calendario();
    for (const dato of [p.bloqueoId, nombre]) expect(mio.texto).toContain(dato);
    for (const llamar of [
      await como('dueno', 'hotelA', hotelA.sedeSinRol),
      await como('dueno', 'hotelB'),
    ]) {
      const r = await calendario(llamar);
      expect(r.estado).toBe(200);
      for (const id of [p.bloqueoId, p.grupoId, nombre]) expect(r.texto).not.toContain(id);
    }
  });

  it('ni eventos, ni auditoría, ni registro guardan el nombre, documento o celular', async () => {
    const { p, f, nombre } = await deZenobia();
    sinFuga(await plazo(quien(), p.bloqueoId, dia(3)), 200, 'acortar');
    sinFuga(await liberar(quien(), p.bloqueoId), 200, 'liberar');
    expect((await guardado(p.bloqueoId))?.soltado).toBe(true);
    const datos = new RegExp(`${nombre}|${f.documento?.numero}|${f.telefono}`);
    const eventos = await eventosDe(p.bloqueoId);
    expect(eventos.map((e) => e.tipo)).toEqual([
      'reservas.habitaciones-apartadas',
      'reservas.apartadas-prorrogadas',
      'reservas.apartadas-liberadas',
    ]);
    expect(JSON.stringify(eventos)).not.toMatch(datos);
    const hechos = await registroEnBase(hotelA.empresaId, 'reservas.%');
    expect(JSON.stringify(hechos)).not.toMatch(datos);
    expect(registroDesde(marca)).not.toMatch(datos);
    expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  });
});
