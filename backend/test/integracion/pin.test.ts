import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EntrarConPin } from '../../src/modulos/identidad/aplicacion/entrar-con-pin';
import { GestionarDispositivos } from '../../src/modulos/identidad/aplicacion/gestionar-dispositivos';
import { GestionarMiPin } from '../../src/modulos/identidad/aplicacion/gestionar-mi-pin';
import { apoyoSegundoFactor } from './apoyo-segundo-factor';
import { armarSesionesPg, codigo, CONTRASENA, solicitudPara } from './apoyo-sesiones';

/** Entrar con PIN (#66) con las funciones de 0024 y los roles de producción. */
const s = armarSesionesPg();
afterAll(s.cerrarConexiones);
const f = apoyoSegundoFactor(s);
const reloj = { ahora: () => new Date() };
const comunes = { pines: s.repos.pines, hasheador: s.hasheador, reloj };
const entrar = new EntrarConPin({ ...comunes, firmador: s.firmador, secretos: s.secretos });
const mio = new GestionarMiPin(s.repos.pines, s.hasheador, s.repos.frenos, reloj);
const dispositivos = new GestionarDispositivos(s.repos.dispositivos, s.secretos);
const PIN = '482915';

const sql = async <T extends Record<string, unknown>>(consulta: string, valores: unknown[]) =>
  (await s.admin.pool.query<T>(consulta, valores)).rows;

type Hotel = Awaited<ReturnType<typeof f.duenaInscrita>>;
let hotel: Hotel;
let sesionDuena: string;
beforeAll(async () => {
  hotel = await f.duenaInscrita();
  sesionDuena = (await s.firmador?.verificar(hotel.activado.acceso.token))?.sesionId ?? '';
});
const ctxDuena = () => ({
  cuentaId: hotel.cuentaId,
  empresaId: hotel.empresaId,
  sedeId: hotel.sedeId,
  sesionId: sesionDuena,
});

async function compartido(nombre: string) {
  const r = await dispositivos.inscribir(ctxDuena(), nombre, null);
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
}

/** Alguien de recepción en la sede, con su PIN ya creado (salvo que se pida sin él). */
async function recepcionista(pin: string | null = PIN, rol = 'recepcion') {
  const persona = await s.registrarPersonal(hotel.empresaId);
  const [miembro] = await sql<{ id: string }>(
    `INSERT INTO public.roles_sede (empresa_id, sede_id, miembro_id, rol)
     SELECT m.empresa_id, $2, m.id, $3 FROM public.miembros m
      WHERE m.empresa_id = $1 AND m.cuenta_id = $4 RETURNING miembro_id AS id`,
    [hotel.empresaId, hotel.sedeId, rol, persona.cuentaId],
  );
  const ctx = {
    cuentaId: persona.cuentaId,
    empresaId: hotel.empresaId,
    sesionId: randomUUID(),
  };
  if (pin !== null) expect(codigo(await mio.definir(ctx, pin, CONTRASENA))).toBe('ok');
  return { ...persona, ctx, miembroId: miembro!.id };
}
type Persona = Awaited<ReturnType<typeof recepcionista>>;

const conPin = (
  dispositivo: string,
  p: Persona,
  pin = PIN,
  refreshAnterior: string | null = null,
) =>
  entrar.ejecutar({
    dispositivo,
    miembroId: p.miembroId,
    pin,
    refreshAnterior,
    ipAproximada: '203.0.113.0/24',
    agente: 'Prueba',
  });
async function abrir(dispositivo: string, p: Persona, anterior: string | null = null) {
  const r = await conPin(dispositivo, p, PIN, anterior);
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
}
const viva = (token: string) => s.autenticar.ejecutar(token);
const nombresEn = async (token: string) =>
  ((await entrar.personas(token))?.personas ?? []).map((p) => p.miembroId);
const eventos = async (tipo: string, cuentaId: string) =>
  sql<{ carga: unknown }>(
    `SELECT carga FROM public.auditoria WHERE empresa_id = $1 AND tipo = $2 AND usuario_id = $3`,
    [hotel.empresaId, tipo, cuentaId],
  );

describe('entrar con PIN', () => {
  it('abre una sesión de la sede del dispositivo, cierra la anterior y se puede renovar', async () => {
    const { token } = await compartido('Recepción');
    const [luis, rosa] = [await recepcionista(), await recepcionista()];
    const deLuis = await abrir(token, luis);
    expect(await viva(deLuis.acceso.token)).toMatchObject({
      cuentaId: luis.cuentaId,
      metodo: 'pin',
      dispositivo: 'Recepción',
      sedeDispositivo: hotel.sedeId,
    });
    const deRosa = await abrir(token, rosa, deLuis.refresh);
    expect(await viva(deLuis.acceso.token)).toBeNull();
    const renovada = await s.renovar.ejecutar(deRosa.refresh);
    expect(renovada.ok && (await viva(renovada.valor.acceso.token))?.metodo).toBe('pin');
  });

  it('guarda el PIN como Argon2id y deja quién lo creó en el registro', async () => {
    const p = await recepcionista();
    const [fila] = await sql<{ hash: string }>(
      'SELECT hash FROM plataforma.pines WHERE cuenta_id = $1',
      [p.cuentaId],
    );
    expect(fila?.hash).toMatch(/^\$argon2id\$/);
    expect(await eventos('identidad.pin-definido', p.cuentaId)).toEqual([{ carga: {} }]);
  });

  it('una ráfaga de PIN equivocados no pasa de cinco, y el aviso sale una vez con la sede', async () => {
    const { id, token } = await compartido('Ráfaga');
    const p = await recepcionista();
    // Cada uno ocupa un cupo de Argon2: van de a pocos, pero en paralelo.
    const codigos: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const tanda = await Promise.allSettled([1, 2, 3].map(() => conPin(token, p, '111222')));
      codigos.push(...tanda.map((r) => (r.status === 'fulfilled' ? codigo(r.value) : 'saturado')));
    }
    expect(codigos.filter((c) => c === 'pin.incorrecto').length).toBeLessThanOrEqual(5);
    expect(codigos.at(-1)).toBe('pin.bloqueado');
    expect(codigo(await conPin(token, p))).toBe('pin.bloqueado');
    expect(await eventos('identidad.pin-bloqueado', p.cuentaId)).toEqual([
      { carga: { dispositivoId: id, sedeId: hotel.sedeId, nombre: 'Ráfaga' } },
    ]);
  });

  it('se desbloquea entrando con contraseña ahí mismo; en otro dispositivo no estaba bloqueado', async () => {
    const [{ token }, otro] = [await compartido('Bloqueo'), await compartido('Bar')];
    const p = await recepcionista();
    for (let i = 0; i < 5; i += 1) await conPin(token, p, '111222');
    expect(codigo(await conPin(otro.token, p))).toBe('ok');
    await s.entrar({ ...solicitudPara(p.correo), dispositivo: otro.token });
    expect(codigo(await conPin(token, p))).toBe('pin.bloqueado');
    await s.entrar({ ...solicitudPara(p.correo), dispositivo: token });
    expect(codigo(await conPin(token, p))).toBe('ok');
  });

  it('a los 20 fallos el dispositivo no acepta PIN de nadie; pasadas 24 horas, otra vez', async () => {
    const { id, token } = await compartido('Agotado');
    const p = await recepcionista();
    await sql(
      'UPDATE plataforma.dispositivos SET fallos = 20, fallos_desde = now() WHERE id = $1',
      [id],
    );
    expect(codigo(await conPin(token, p))).toBe('pin.dispositivo_bloqueado');
    await sql(
      `UPDATE plataforma.dispositivos SET fallos_desde = now() - interval '25 hours' WHERE id = $1`,
      [id],
    );
    expect(codigo(await conPin(token, p))).toBe('ok');
  });

  it('entrar bien muchas veces nunca bloquea', async () => {
    const { token } = await compartido('Turnos');
    const p = await recepcionista();
    for (let i = 0; i < 7; i += 1) expect(codigo(await conPin(token, p))).toBe('ok');
  });
});

describe('quién puede', () => {
  it('nadie de administración, de otra sede, sin PIN o dado de baja; y la baja cierra su sesión', async () => {
    const { token } = await compartido('Lista');
    const luis = await recepcionista();
    const sinPin = await recepcionista(null);
    const admin = await recepcionista(null, 'administrador');
    expect(codigo(await mio.definir(admin.ctx, PIN, CONTRASENA))).toBe('pin.no_disponible');
    expect(codigo(await mio.definir(ctxDuena(), PIN, CONTRASENA))).toBe('pin.no_disponible');
    const lista = await nombresEn(token);
    expect(lista).toContain(luis.miembroId);
    expect(lista).not.toContain(sinPin.miembroId);
    expect(lista).not.toContain(admin.miembroId);
    expect(codigo(await conPin(token, sinPin))).toBe('pin.incorrecto');
    const abierta = await abrir(token, luis);
    await sql(`UPDATE public.miembros SET estado = 'inactivo' WHERE id = $1`, [luis.miembroId]);
    expect(await viva(abierta.acceso.token)).toBeNull();
    expect(await nombresEn(token)).not.toContain(luis.miembroId);
    expect(codigo(await conPin(token, luis))).toBe('pin.incorrecto');
    expect(
      await sql('SELECT 1 FROM plataforma.pines WHERE cuenta_id = $1', [luis.cuentaId]),
    ).toEqual([]);
  });

  it('quien sube a administrador deja de entrar con PIN aunque lo tuviera', async () => {
    const { token } = await compartido('Ascenso');
    const p = await recepcionista();
    await sql(`UPDATE public.roles_sede SET rol = 'administrador' WHERE miembro_id = $1`, [
      p.miembroId,
    ]);
    expect(await nombresEn(token)).not.toContain(p.miembroId);
    expect(codigo(await conPin(token, p))).toBe('pin.incorrecto');
  });

  it('una cookie falsa, o la de un dispositivo quitado o vencido, no sirve ni para ver nombres', async () => {
    const { id, token } = await compartido('Quitado');
    const p = await recepcionista();
    const abierta = await abrir(token, p);
    await dispositivos.quitar(ctxDuena(), id);
    expect(await viva(abierta.acceso.token)).toBeNull();
    const vencido = await compartido('Vencido');
    await sql(
      `UPDATE plataforma.dispositivos SET creado_en = now() - interval '91 days', vence_en = now() - interval '1 day' WHERE id = $1`,
      [vencido.id],
    );
    for (const cookie of [token, vencido.token, s.secretos.refresh()]) {
      expect(await entrar.personas(cookie)).toBeNull();
      expect(codigo(await conPin(cookie, p))).toBe('pin.sin_dispositivo');
    }
  });

  it('un dispositivo de otro hotel no abre a nadie de este', async () => {
    const ajeno = await f.duenaInscrita();
    const sesionId = (await s.firmador?.verificar(ajeno.activado.acceso.token))?.sesionId ?? '';
    const r = await dispositivos.inscribir({ ...ajeno, sesionId }, 'Ajeno', null);
    if (!r.ok) throw new Error(r.error.codigo);
    const p = await recepcionista();
    expect(await nombresEn(r.valor.token)).toEqual([]);
    expect(codigo(await conPin(r.valor.token, p))).toBe('pin.incorrecto');
  });
});

describe('mi PIN', () => {
  it('cambiarlo o quitarlo cierra las sesiones abiertas con el anterior y desbloquea', async () => {
    const { token } = await compartido('Cambio');
    const p = await recepcionista();
    const abierta = await abrir(token, p);
    for (let i = 0; i < 5; i += 1) await conPin(token, p, '111222');
    expect(codigo(await mio.definir(p.ctx, '590318', CONTRASENA))).toBe('ok');
    expect(await viva(abierta.acceso.token)).toBeNull();
    expect(codigo(await conPin(token, p))).toBe('pin.incorrecto');
    expect(codigo(await conPin(token, p, '590318'))).toBe('ok');
    await mio.quitar(p.ctx);
    expect(await mio.estado(p.ctx)).toEqual({ activo: false, disponible: true });
    expect(codigo(await conPin(token, p, '590318'))).toBe('pin.incorrecto');
    expect(await eventos('identidad.pin-quitado', p.cuentaId)).toHaveLength(1);
  });

  it('con la contraseña equivocada no se crea', async () => {
    const p = await recepcionista(null);
    expect(codigo(await mio.definir(p.ctx, PIN, 'otra frase'))).toBe('pin.contrasena_invalida');
    expect(await mio.estado(p.ctx)).toEqual({ activo: false, disponible: true });
  });
});
