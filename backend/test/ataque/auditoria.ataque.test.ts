import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, inject, it } from 'vitest';
import {
  AUDITORIA,
  conHoy,
  conToken,
  cuentaDe,
  cursor,
  FUGA_AUDITORIA,
  type Movimiento,
  movimientosDe,
  quitarSembrados,
  registroEnBase,
  sembrarHechos,
} from './apoyo-auditoria';
import { consultar, limpio, registroDesde } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar, ruta } from './apoyo-huespedes';
import { como, tokenDe } from './apoyo-sedes';
import { entrarComo, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Ataques al registro de actividad (#67, ADR-0016) contra la API en modo producción. */
const { hotelA, hotelB } = inject('entorno');
usarIpsDesde(100);
afterAll(async () => {
  await quitarSembrados();
  await limpiarHuespedes();
});

const nada = (r: Respuesta, estado: number, muestra: string) => {
  limpio(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_AUDITORIA);
  expect(r.json, muestra).not.toHaveProperty('movimientos');
};

describe('auditoría: quién la ve', () => {
  it('sin token, con uno falso o con un rol que no es dueño no se ve nada', async () => {
    nada(await pedir('GET', conHoy(), { desde: ipNueva() }), 401, 'sin token');
    const token = await tokenDe('dueno');
    nada(await conToken(`${token.slice(0, -4)}AAAA`, 'hotelA')('GET', conHoy()), 401, 'falso');
    for (const quien of ['administrador', 'recepcion'] as const)
      nada(await (await como(quien))('GET', conHoy()), 403, quien);
  });

  it('la sede de otro hotel, una inventada o SQL en la cabecera: rechazo igual para todas', async () => {
    const ajena = await (await como('dueno', 'hotelA', hotelB.sedeId))('GET', conHoy());
    const inventada = await (await como('dueno', 'hotelA', randomUUID()))('GET', conHoy());
    nada(ajena, 403, 'ajena');
    expect([inventada.estado, inventada.json]).toEqual([ajena.estado, ajena.json]);
    const rota = await (await como('dueno', 'hotelA', "' OR 1=1 --"))('GET', conHoy());
    expect([400, 403]).toContain(rota.estado);
    nada(rota, rota.estado, 'SQL');
  });

  it('a quien le quitan ser dueño deja de verla con el mismo token', async () => {
    const { miembroId } = hotelB.administrador;
    const dueno = await como('dueno', 'hotelB');
    const marcar = (esDueno: boolean) =>
      dueno('PUT', `/api/v1/equipo/${miembroId}/dueno`, { esDueno });
    const { token } = await entrarComo('hotelB', ipNueva(), 'administrador');
    const el = conToken(token, 'hotelB');
    nada(await el('GET', conHoy()), 403, 'antes');
    try {
      expect((await marcar(true)).estado).toBe(204);
      expect((await el('GET', conHoy())).estado).toBe(200);
    } finally {
      expect((await marcar(false)).estado).toBe(204);
      await consultar(
        "INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'administrador')",
        [hotelB.empresaId, miembroId, hotelB.sedeId],
      );
    }
    nada(await el('GET', conHoy()), 403, 'después');
    // Y que se lo dieron y se lo quitaron quedó escrito.
    const tipos = movimientosDe(await dueno('GET', conHoy('grupo=equipo'))).map((m) => m.tipo);
    expect(tipos.filter((t) => t === 'empresas.dueno-cambiado')).toHaveLength(2);
  });

  it('no hay forma de escribirla ni de borrarla por HTTP', async () => {
    const dueno = await como('dueno');
    const id = (await registroEnBase(hotelA.empresaId))[0]!.id;
    const antes = (await registroEnBase(hotelA.empresaId)).map((f) => f.todo);
    for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE'])
      for (const r of [AUDITORIA, `${AUDITORIA}/${id}`])
        nada(await dueno(metodo, r, { tipo: 'empresas.sede-creada' }), 404, `${metodo} ${r}`);
    nada(await dueno('GET', `${AUDITORIA}/${id}`), 404, 'uno solo');
    expect((await registroEnBase(hotelA.empresaId)).map((f) => f.todo)).toEqual(antes);
  });
});

describe('auditoría: lo de otro hotel', () => {
  it('un miembro de otra empresa es igual que uno que no existe', async () => {
    const dueno = await como('dueno');
    const ajeno = await dueno('GET', conHoy(`miembroId=${hotelB.miembroId}`));
    const nadie = await dueno('GET', conHoy(`miembroId=${randomUUID()}`));
    limpio(ajeno, 200, 'ajeno');
    expect(ajeno.json).toEqual({ movimientos: [], siguiente: null });
    expect(nadie.json).toEqual(ajeno.json);
    // La cuenta (id interno) no sirve como miembro.
    const cuenta = await cuentaDe(hotelA.miembroId);
    expect((await dueno('GET', conHoy(`miembroId=${cuenta}`))).json).toEqual(ajeno.json);
  });

  it('un cursor sacado del otro hotel solo mueve el punto de lectura', async () => {
    await (
      await como('dueno', 'hotelB')
    )('GET', conHoy());
    const deB = await registroEnBase(hotelB.empresaId);
    const { id } = deB.at(-1)!;
    const r = await (
      await como('dueno')
    )('GET', conHoy(`cursor=${cursor({ e: new Date(Date.now() + 60_000).toISOString(), i: id })}`));
    limpio(r, 200, 'cursor de B');
    const deA = new Set((await registroEnBase(hotelA.empresaId)).map((f) => f.id));
    expect(movimientosDe(r).length).toBeGreaterThan(0);
    expect(movimientosDe(r).every((m) => deA.has(m.id))).toBe(true);
    for (const { id: ajeno } of deB) expect(r.texto).not.toContain(ajeno);
  });
});

describe('auditoría: fugas', () => {
  it('lo del huésped sale sin nombre, celular ni documento, y nada interno', async () => {
    const recepcion = await como('recepcion');
    const f = await registrar(recepcion, await ponerContacto('hotelA'));
    limpio(await recepcion('POST', ruta(f.huespedId, '/documento/revelar')), 200, 'revelar');
    const cambio = { version: 1, nombres: 'Corregida Sintética' };
    limpio(await recepcion('PATCH', ruta(f.huespedId), cambio), 200, 'corregir');
    const r = await (await como('dueno'))('GET', conHoy('grupo=huespedes'));
    limpio(r, 200, 'huéspedes');
    expect(r.cabeceras['cache-control']).toMatch(/no-store/);
    const suyos = movimientosDe(r).filter((m) => m.detalle.huespedId === f.huespedId);
    expect(suyos.map((m) => m.tipo)).toContain('huespedes.documento-revelado');
    expect(suyos.every((m) => m.autor?.miembroId === hotelA.recepcion.miembroId)).toBe(true);
    const base = (await registroEnBase(hotelA.empresaId, 'huespedes.%')).map((x) => x.todo).join();
    const datos = [f.nombres, f.apellidos!, f.telefono!, f.documento!.numero, 'Corregida'];
    for (const dato of datos) {
      expect(r.texto).not.toContain(dato);
      expect(base).not.toContain(dato);
    }
    const internos = [
      hotelA.empresaId,
      await cuentaDe(hotelA.miembroId),
      await cuentaDe(hotelA.recepcion.miembroId),
      hotelA.recepcion.correo,
    ];
    for (const interno of internos) expect(r.texto).not.toContain(interno);
    expect(r.texto).not.toMatch(FUGA_AUDITORIA);
    expect(registroDesde()).not.toContain(f.documento!.numero);
  });

  it('dar de baja a alguien no borra lo que hizo ni impide buscarlo', async () => {
    const { miembroId } = hotelA.recepcion;
    const dueno = await como('dueno');
    await tokenDe('recepcion');
    const suyos = async (): Promise<Movimiento[]> =>
      movimientosDe(await dueno('GET', conHoy(`miembroId=${miembroId}`)));
    const antes = await suyos();
    expect(antes.length).toBeGreaterThan(0);
    expect((await dueno('POST', `/api/v1/equipo/${miembroId}/desactivar`)).estado).toBe(204);
    try {
      expect(await suyos()).toEqual(antes);
    } finally {
      expect((await dueno('POST', `/api/v1/equipo/${miembroId}/reactivar`)).estado).toBe(204);
    }
  });
});

describe('auditoría: volumen', () => {
  it('con 200.000 hechos en el trimestre responde pronto, también si el filtro casi no encuentra', async () => {
    const cuenta = await cuentaDe(hotelB.miembroId);
    await sembrarHechos(hotelB.empresaId, cuenta, 200_000, 'habitaciones.actualizada');
    const dueno = await como('dueno', 'hotelB');
    const lejos = cursor({ e: '2021-03-01T12:01:00.000Z', i: randomUUID() });
    for (const resto of ['', 'grupo=precios', `miembroId=${hotelB.miembroId}`, `cursor=${lejos}`]) {
      const inicio = performance.now();
      const r = await dueno('GET', `${AUDITORIA}?desde=2021-02-01&hasta=2021-05-03&${resto}`);
      const ms = Math.round(performance.now() - inicio);
      limpio(r, 200, resto);
      expect(movimientosDe(r).length, resto).toBe(resto === 'grupo=precios' ? 0 : 50);
      expect(ms, resto).toBeLessThan(1_000);
    }
  });
});
