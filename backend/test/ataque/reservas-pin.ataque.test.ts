import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { registroEnBase } from './apoyo-auditoria';
import { buscar as cotizar, dia, sinFuga } from './apoyo-disponibilidad';
import { entrarCon, marcado, type Marcado, type Sesion } from './apoyo-dispositivos';
import { consultar, estados } from './apoyo-habitaciones';
import {
  buscar,
  ficha,
  fotoHuespedes,
  HUESPEDES,
  idsDe,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  ruta,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import {
  conToken,
  despedir,
  enVenta,
  pedido,
  recepcionistas,
  reservar,
  RESERVAS,
  sinVender,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, usarIpsDesde } from './cliente';

/** Reservar con PIN en un equipo compartido (#80, ADR-0017 punto 8): qué abre y qué no. */
const { hotelA, hotelB } = inject('entorno');
const playaId = hotelA.sedeSinRol;
let dueno: Sesion;
let caja: Marcado;
let luis: Persona & { sesion: Sesion };
let sesion: Sesion;
let conPin: Llamar;
let tipoId: string;
let tipoPlaya: string;
let leido: Leido;

usarIpsDesde(165);
beforeAll(async () => {
  await limpiarPines();
  await limpiarHuespedes();
  await restaurarHoteles();
  leido = await ponerContacto('hotelA');
  dueno = await entrarCon(hotelA);
  ({ tipoId } = await enVenta(await como('dueno'), 30));
  ({ tipoId: tipoPlaya } = await enVenta(await como('dueno', 'hotelA', playaId), 1));
  caja = await marcado(dueno.token);
  luis = await personaConPin();
  await consultar(
    `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')`,
    [hotelA.empresaId, luis.miembroId, playaId],
  );
  sesion = await abrirConPin(caja.cookie, luis);
  conPin = conToken(sesion.token, hotelA.sedeId);
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await restaurarHoteles();
  await limpiarHuespedes();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
});
const CON_CLAVE = 'cuenta.requiere_contrasena';

describe('con PIN: la tarea del turno', () => {
  it('cotiza, registra al huésped, lo encuentra, vende y lo ve; queda a su nombre', async () => {
    sinFuga(await conPin('GET', cotizar(dia(10), dia(12))), 200, 'cotizar');
    const f = ficha(leido);
    const creado = await conPin('POST', HUESPEDES, f);
    sinFuga(creado, 201, 'registrar');
    expect(creado.texto).not.toContain(f.documento!.numero);
    const hallado = await buscar(conPin, f.documento!.numero);
    expect(idsDe(hallado)).toEqual([f.huespedId]);
    expect(hallado.texto).not.toContain(f.documento!.numero);
    const { p } = await vendida(conPin, tipoId, { huespedId: f.huespedId });
    sinFuga(await conPin('GET', RESERVAS), 200, 'lista');
    const hechos = await registroEnBase(hotelA.empresaId, 'reservas.reserva-creada');
    const mio = hechos.filter((h) => h.todo.includes(p.reservaId));
    expect(mio).toHaveLength(1);
    expect(mio[0]!.todo).toContain(luis.cuentaId);
    expect(mio[0]!.todo).not.toMatch(/Sintética|De Prueba/);
  });

  it('no abre la ficha, no la corrige, no revela el documento ni cambia la autorización', () =>
    sinVender(async () => {
      const f = ficha(leido);
      sinFuga(await conPin('POST', HUESPEDES, f), 201, 'registrar');
      for (const [metodo, donde, cuerpo] of [
        ['GET', ruta(f.huespedId), undefined],
        ['PATCH', ruta(f.huespedId), { version: 1, nombres: 'Otro' }],
        ['POST', ruta(f.huespedId, '/documento/revelar'), undefined],
        ['POST', ruta(f.huespedId, '/autorizaciones'), { decision: 'revocada', canal: 'telefono' }],
        ['PUT', '/api/v1/autorizacion-datos/contacto', { correo: 'x@hotel.test', telefono: null }],
      ] as const) {
        const r = await conPin(metodo, donde, cuerpo);
        sinFuga(r, 403, `${metodo} ${donde}`);
        expect(r.json?.codigo).toBe(CON_CLAVE);
      }
    }));

  it('repetir el registro con otros datos no muestra ni cambia la ficha de nadie', async () => {
    const f = ficha(leido);
    sinFuga(await conPin('POST', HUESPEDES, f), 201, 'registrar');
    const antes = await fotoHuespedes('hotelA');
    for (const cuerpo of [
      { ...ficha(leido), huespedId: f.huespedId },
      { ...ficha(leido), documento: f.documento },
    ]) {
      const r = await conPin('POST', HUESPEDES, cuerpo);
      sinFuga(r, 409, 'repetido');
      for (const dato of [f.telefono!, f.documento!.numero, f.nombres])
        expect(r.texto).not.toContain(dato);
      expect(r.texto.includes(f.huespedId)).toBe(false);
    }
    expect(await fotoHuespedes('hotelA')).toEqual(antes);
  });
});

describe('con PIN: hasta dónde llega', () => {
  it('otra sede donde también trabaja, de otra empresa o rara: 403 y no vende', () =>
    sinVender(async () => {
      for (const sede of [
        playaId,
        hotelB.sedeId,
        randomUUID(),
        '',
        `${hotelA.sedeId}, ${playaId}`,
      ]) {
        const enOtra = conToken(sesion.token, sede);
        sinFuga(await reservar(enOtra, pedido(tipoPlaya)), 403, sede);
        sinFuga(await enOtra('GET', RESERVAS), 403, sede);
        sinFuga(await enOtra('POST', HUESPEDES, ficha(leido)), 403, sede);
        sinFuga(await buscar(enOtra, '1100000000'), 403, sede);
      }
    }));

  it('con dos cabeceras de sede tampoco: Node las une y no es ninguna', () =>
    sinVender(async () => {
      const r = await pedir('POST', RESERVAS, {
        cuerpo: pedido(tipoPlaya),
        cabeceras: {
          Authorization: `Bearer ${sesion.token}`,
          'x-gesthor-sede': `${hotelA.sedeId},${playaId}`,
        },
        desde: ipNueva(),
      });
      sinFuga(r, 403, 'dos sedes');
    }));

  it('ve las últimas ventas, no recorre el historial de la sede', async () => {
    const conClave = conToken(dueno.token, hotelA.sedeId);
    const personal = await recepcionistas(2);
    for (let i = 0; i < 22; i += 1) await vendida(personal[i % 2]!.llamar, tipoId);
    const todas = await conClave('GET', RESERVAS);
    expect(todas.json?.siguiente).toEqual(expect.any(String));
    const lista = await conPin('GET', RESERVAS);
    sinFuga(lista, 200, 'lista');
    expect(lista.json?.siguiente).toBeNull();
    const cursor = String(todas.json?.siguiente);
    const vieja = await conPin('GET', `${RESERVAS}?cursor=${cursor}`);
    sinFuga(vieja, 403, 'página siguiente');
    expect(vieja.json?.codigo).toBe(CON_CLAVE);
    sinFuga(await conClave('GET', `${RESERVAS}?cursor=${cursor}`), 200, 'con contraseña');
  });

  it('la cookie sola, sin el token, no vende (CSRF)', () =>
    sinVender(async () => {
      const cookie = `__Host-gesthor_sesion=${sesion.refresh}; __Host-gesthor_dispositivo=${caja.cookie}`;
      for (const cabeceras of [{ Cookie: cookie }, { ...deLaApp(), Cookie: cookie }]) {
        const cuerpo = pedido(tipoId);
        const conSede = { ...cabeceras, 'X-Gesthor-Sede': hotelA.sedeId };
        const r = await pedir('POST', RESERVAS, { cuerpo, cabeceras: conSede, desde: ipNueva() });
        sinFuga(r, 401, 'solo cookie');
      }
    }));

  it('el tope es de la cuenta: con PIN y con contraseña suman, y no gastan el de otro', async () => {
    const ana = await personaConPin();
    const suPin = conToken((await abrirConPin(caja.cookie, ana)).token, hotelA.sedeId);
    const suClave = conToken(ana.sesion.token, hotelA.sedeId);
    const rs = await Promise.all(
      Array.from({ length: 30 }, (_, i) => reservar(i % 2 ? suPin : suClave, {})),
    );
    expect(estados(rs)).toEqual({ 400: 20, 429: 10 });
    sinFuga(await reservar(conPin, {}), 400, 'otra cuenta');
  });

  it('al quitar el equipo, la sesión de PIN deja de vender de inmediato', async () => {
    sinFuga(await conPin('GET', RESERVAS), 200, 'antes');
    const duena = conToken(dueno.token, hotelA.sedeId);
    const quitar = await duena('POST', `/api/v1/dispositivos/${caja.id}/revocar`);
    expect(quitar.estado, quitar.texto).toBeLessThan(300);
    await sinVender(async () => {
      sinFuga(await reservar(conPin, pedido(tipoId)), 401, 'equipo quitado');
      sinFuga(await conPin('GET', RESERVAS), 401, 'equipo quitado');
    });
  });
});
