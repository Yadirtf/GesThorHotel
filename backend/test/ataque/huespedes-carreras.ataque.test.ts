import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estados, limpio } from './apoyo-habitaciones';
import {
  buscar,
  cedula,
  celular,
  CONTACTO,
  eventosDeFicha,
  ficha,
  fotoHuespedes,
  HUESPEDES,
  idsDe,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  revocar,
  ruta,
  sembrarFicha,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Repetición, carreras y fichas retiradas del perfil del huésped (#72). */
let leido: Leido;
let admin: Llamar;
let dueno: Llamar;

usarIpsDesde(85);
beforeAll(async () => {
  await limpiarHuespedes();
  leido = await ponerContacto('hotelA');
  admin = await como('administrador');
  dueno = await como('dueno');
});
afterAll(limpiarHuespedes);
const a8 = <T>(f: (i: number) => T): T[] => Array.from({ length: 8 }, (_, i) => f(i));

describe('huéspedes: repetir y chocar', () => {
  it('el mismo documento en 8 registros a la vez: uno solo, el resto 409', async () => {
    const numero = cedula();
    const documento = { tipo: 'cc', numero };
    const rs = await Promise.all(a8(() => admin('POST', HUESPEDES, ficha(leido, { documento }))));
    expect(estados(rs)).toEqual({ 201: 1, 409: 7 });
    expect(rs.map((r) => r.texto).join()).not.toContain(numero);
    expect(idsDe(await buscar(admin, numero))).toHaveLength(1);
  });

  it('el mismo registro 8 veces a la vez: una ficha, una constancia y un evento', async () => {
    const f = ficha(leido);
    const rs = await Promise.all(a8(() => dueno('POST', HUESPEDES, f)));
    expect(estados(rs)).toEqual({ 201: 8 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect(await eventosDeFicha(f.huespedId)).toHaveLength(1);
  });

  it('el mismo id con otro contenido: 409, sin mostrar ni cambiar lo guardado', async () => {
    const f = await registrar(dueno, leido);
    const antes = await fotoHuespedes('hotelA');
    for (const cambio of [
      { nombres: 'Otra' },
      { apellidos: null },
      { telefono: celular() },
      { documento: { tipo: 'cc', numero: cedula() } },
      { documento: { tipo: 'ce', numero: f.documento!.numero } },
      { documento: null },
    ]) {
      const r = await dueno('POST', HUESPEDES, { ...f, ...cambio });
      limpio(r, 409, JSON.stringify(cambio));
      expect(Object.keys(r.json!).sort()).toEqual(['codigo', 'estado', 'mensaje']);
    }
    expect(await fotoHuespedes('hotelA')).toEqual(antes);
  });

  it('dos fichas que se cruzan el documento a la vez: 409, nunca un 500 por bloqueo mutuo', async () => {
    const una = await registrar(admin, leido);
    const otra = await registrar(admin, leido);
    const rs = [];
    // Pocas vueltas, por el tope de la cuenta: con turnos por documento no hay ventana que buscar.
    for (let i = 0; i < 8; i += 1) {
      rs.push(
        ...(await Promise.all([
          admin('PATCH', ruta(una.huespedId), { version: 1, documento: otra.documento }),
          admin('PATCH', ruta(otra.huespedId), { version: 1, documento: una.documento }),
        ])),
      );
    }
    expect(estados(rs)).toEqual({ 409: 16 });
  });

  it('8 correcciones a la vez con la misma versión: gana una', async () => {
    const { huespedId } = await sembrarFicha('hotelA', leido);
    const rs = await Promise.all(
      a8((i) => admin('PATCH', ruta(huespedId), { version: 1, nombres: `Turno ${i}` })),
    );
    expect(estados(rs)).toEqual({ 200: 1, 409: 7 });
    expect((await admin('GET', ruta(huespedId))).json?.version).toBe(2);
  });

  it('dos contactos a la vez no se pisan sin aviso ni dan 500', async () => {
    const rs = await Promise.all(
      a8((i) => dueno('PUT', CONTACTO, { correo: `c${i}@hotel.test`, telefono: celular() })),
    );
    expect(Object.keys(estados(rs)).filter((e) => !['200', '409'].includes(e))).toEqual([]);
    leido = await ponerContacto('hotelA');
  });
});

describe('huéspedes: autorización', () => {
  it('versión de texto o contacto viejos, futuros o heredados: 409 y nada se guarda', async () => {
    const viejo = leido;
    leido = await ponerContacto('hotelA');
    const { huespedId } = await sembrarFicha('hotelA', leido);
    await revocar(admin, huespedId);
    const antes = await fotoHuespedes('hotelA');
    for (const malo of [
      viejo,
      { ...leido, responsable: leido.responsable + 1 },
      { ...leido, versionTexto: '2020-01-01' },
      { ...leido, versionTexto: '__proto__' },
      { ...leido, versionTexto: 'toString' },
      { ...leido, versionTexto: `${leido.versionTexto.slice(0, 9)}` },
    ]) {
      const cuerpo = { decision: 'otorgada', previa: 2, ...malo };
      const r = await admin('POST', ruta(huespedId, '/autorizaciones'), cuerpo);
      limpio(r, 409, JSON.stringify(malo));
      expect(r.json?.codigo).toBe('autorizacion.version_vieja');
    }
    limpio(await dueno('POST', HUESPEDES, ficha(viejo)), 409, 'registrar con contacto viejo');
    expect(await fotoHuespedes('hotelA')).toEqual(antes);
  });

  it('retirada: no muestra celular ni documento, no se corrige y registrarla otra vez no la abre', async () => {
    const f = await registrar(admin, leido);
    limpio(await revocar(admin, f.huespedId), 200, 'retirar');
    const { telefono, documento } = f;
    const vistas = [
      await admin('GET', ruta(f.huespedId)),
      await buscar(admin, documento!.numero),
      await buscar(admin, telefono!),
      await admin('POST', HUESPEDES, f),
      await admin('PATCH', ruta(f.huespedId), { version: 1, telefono: celular() }),
      await admin('PATCH', ruta(f.huespedId), { version: 1, telefono }),
      await admin('PATCH', ruta(f.huespedId), { version: 1 }),
      await admin('POST', ruta(f.huespedId, '/documento/revelar')),
      await admin('POST', HUESPEDES, ficha(leido, { documento })),
    ];
    expect(vistas.map((r) => r.estado)).toEqual([200, 200, 200, 201, 409, 409, 409, 409, 409]);
    for (const r of vistas) {
      expect(r.texto).not.toContain(telefono!.slice(-4));
      expect(r.texto).not.toContain(documento!.numero);
    }
    expect((vistas[3]!.json?.autorizacion as { estado: string }).estado).toBe('revocada');
    const tipos = (await eventosDeFicha(f.huespedId)).map((e) => e.tipo);
    expect(tipos).not.toContain('huespedes.documento-revelado');
  });

  it('retirar a la vez que se corrige y se revela: al final queda bloqueada, con una sola constancia', async () => {
    for (let i = 0; i < 4; i += 1) {
      const { huespedId } = await sembrarFicha('hotelA', leido);
      const rs = await Promise.all([
        ...a8(() => revocar(admin, huespedId)).slice(0, 4),
        admin('PATCH', ruta(huespedId), { version: 1, nombres: `Carrera ${randomUUID()}` }),
        admin('POST', ruta(huespedId, '/documento/revelar')),
      ]);
      expect(rs.filter((r) => r.estado >= 500)).toEqual([]);
      limpio(await admin('PATCH', ruta(huespedId), { version: 2, nombres: 'X' }), 409, 'después');
      const tipos = (await eventosDeFicha(huespedId)).map((e) => e.tipo);
      expect(tipos.filter((t) => t === 'huespedes.autorizacion-revocada')).toHaveLength(1);
    }
  });
});
