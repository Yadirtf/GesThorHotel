import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  type Marcado,
  deDispositivo,
  entrarCon,
  marcado,
  marcar,
  cookiePuesta,
  type Sesion,
  yo,
} from './apoyo-dispositivos';
import { consultar, eventosDe } from './apoyo-habitaciones';
import {
  abrirConPin,
  conPin,
  contadores,
  definirPin,
  limpiarPines,
  type Persona,
  personaConPin,
  pinNuevo,
} from './apoyo-pin';
import { restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Adivinar el PIN o la contraseña (#66): ráfagas, muchas personas, cabeceras, cookies y otros dispositivos. */
const { hotelA } = inject('entorno');
let dueno: Sesion;
let personas: (Persona & { sesion: Sesion })[];

usarIpsDesde(200);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  dueno = await entrarCon(hotelA);
  personas = [];
  for (let i = 0; i < 6; i += 1) personas.push(await personaConPin());
});
afterAll(limpiarPines);

const codigos = (rs: readonly Respuesta[]) =>
  rs.reduce<Record<string, number>>((n, r) => {
    const c = r.estado === 200 ? 'ok' : String(r.json?.codigo);
    return { ...n, [c]: (n[c] ?? 0) + 1 };
  }, {});
const enParalelo = (n: number, uno: (i: number) => Promise<Respuesta>) =>
  Promise.all(Array.from({ length: n }, (_, i) => uno(i)));
const nuevo = (): Promise<Marcado> => marcado(dueno.token);
const malo = (p: Persona) => pinNuevo(p.pin);

describe('adivinar el PIN', () => {
  it('30 a la vez desde 30 IP: se comprueban 5 como mucho, y ya ni el bueno sirve', async () => {
    const d = await nuevo();
    const p = personas[0]!;
    const rs = await enParalelo(30, () => conPin(d.cookie, p.miembroId, malo(p)));
    const n = codigos(rs);
    expect(n['pin.incorrecto'] ?? 0).toBeLessThanOrEqual(5);
    expect(
      Object.keys(n).filter(
        (c) => !['pin.incorrecto', 'pin.bloqueado', 'servicio.saturado'].includes(c),
      ),
    ).toEqual([]);
    expect((await conPin(d.cookie, p.miembroId, p.pin)).json?.codigo).toBe('pin.bloqueado');
    expect((await contadores(d.id)).personas).toEqual([
      { cuenta_id: p.cuentaId, fallos: 5, bloqueado: true },
    ]);
    const eventos = await consultar(
      `SELECT 1 FROM plataforma.outbox WHERE tipo = 'identidad.pin-bloqueado' AND carga ->> 'dispositivoId' = $1`,
      [d.id],
    );
    expect(eventos).toHaveLength(1);
  });

  it('el bueno metido en la ráfaga después de cinco fallos no entra', async () => {
    const d = await nuevo();
    const p = personas[1]!;
    for (let i = 0; i < 5; i += 1) await conPin(d.cookie, p.miembroId, malo(p));
    const rs = await enParalelo(10, () => conPin(d.cookie, p.miembroId, p.pin));
    expect(codigos(rs)).toEqual({ 'pin.bloqueado': 10 });
  });

  it('repartido entre personas, reales o inventadas: 20 por dispositivo y se cierra para todos', async () => {
    const d = await nuevo();
    let comprobados = 0;
    for (let i = 0; i < 30; i += 1) {
      const p = personas[i % 6]!;
      const inventada = i % 5 === 4;
      const r = await conPin(d.cookie, inventada ? randomUUID() : p.miembroId, malo(p));
      if (r.json?.codigo === 'pin.incorrecto' || r.json?.codigo === 'pin.bloqueado')
        comprobados += 1;
    }
    expect(comprobados).toBeLessThanOrEqual(20);
    expect((await contadores(d.id)).dispositivo).toBe(20);
    const r = await conPin(d.cookie, personas[5]!.miembroId, personas[5]!.pin);
    expect(r.json?.codigo).toBe('pin.dispositivo_bloqueado');
    expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(80_000);
  });

  it('en paralelo contra seis personas a la vez tampoco se pasa de 20', async () => {
    const d = await nuevo();
    for (let tanda = 0; tanda < 3; tanda += 1)
      await enParalelo(15, (i) =>
        conPin(d.cookie, personas[i % 6]!.miembroId, malo(personas[i % 6]!)),
      );
    const c = await contadores(d.id);
    expect(c.dispositivo).toBeLessThanOrEqual(20);
    for (const p of c.personas) expect(p.fallos).toBeLessThanOrEqual(5);
  });

  it('entrar bien con el PIN propio, o con la contraseña propia, no le abre el freno a otra persona', async () => {
    const d = await nuevo();
    const [victima, atacante] = [personas[2]!, personas[3]!];
    for (let i = 0; i < 4; i += 1) {
      await conPin(d.cookie, victima.miembroId, malo(victima));
      await abrirConPin(d.cookie, atacante);
      await entrarCon(atacante, deDispositivo(d.cookie));
    }
    const c = await contadores(d.id);
    expect(c.dispositivo).toBe(4);
    expect(c.personas.find((p) => p.cuenta_id === victima.cuentaId)?.fallos).toBe(4);
    await definirPin(atacante.sesion.token, atacante.pin, atacante.contrasena);
    await conPin(d.cookie, victima.miembroId, malo(victima));
    expect((await conPin(d.cookie, victima.miembroId, victima.pin)).json?.codigo).toBe(
      'pin.bloqueado',
    );
  });

  it('cabeceras de IP, cookies repetidas o mayúsculas en el id no dan intentos nuevos', async () => {
    const d = await nuevo();
    const p = personas[4]!;
    const trucos: Parameters<typeof conPin>[3][] = [
      { cabeceras: { 'X-Forwarded-For': '10.0.0.1', 'CF-Connecting-IP': '10.0.0.2' } },
      { cookie: deDispositivo('A'.repeat(43)) },
      { cookie: '__Host-gesthor_sesion=' + 'B'.repeat(43) },
      { cabeceras: { Forwarded: 'for=10.9.9.9', 'X-Real-IP': '10.1.1.1' } },
    ];
    for (const extra of trucos) await conPin(d.cookie, p.miembroId, malo(p), extra);
    await conPin(d.cookie, p.miembroId.toUpperCase(), malo(p));
    expect((await conPin(d.cookie, p.miembroId.toUpperCase(), p.pin)).json?.codigo).toBe(
      'pin.bloqueado',
    );
  });

  it('con la cookie falsa no se cuenta, no se comprueba y nunca satura Argon2', async () => {
    const rs = await enParalelo(120, () => conPin('A'.repeat(43), randomUUID(), '590318'));
    expect(codigos(rs)).toEqual({ 'pin.sin_dispositivo': 120 });
  });
});

describe('adivinar la contraseña con «Tu PIN»', () => {
  it('en ráfaga: cinco comprobadas, luego espera, y durante la espera ni la buena sirve', async () => {
    const p = personas[5]!;
    const rs = await enParalelo(24, (i) => definirPin(p.sesion.token, '590318', `mala-${i}`));
    const n = codigos(rs);
    expect(n['pin.contrasena_invalida'] ?? 0).toBeLessThanOrEqual(5);
    const r = await definirPin(p.sesion.token, '590318', p.contrasena);
    expect(r.json?.codigo).toBe('pin.espera');
    expect(Number(r.cabeceras['retry-after'])).toBeGreaterThan(0);
    // No deja fuera a la dueña de la cuenta: iniciar sesión tiene otro freno.
    expect((await yo((await entrarCon(p)).token)).estado).toBe(200);
  });
});

describe('volver a marcar el dispositivo', () => {
  /** Empieza de cero porque el tope es por dispositivo (ADR-0012); que quede escrito es lo que lo frena. */
  it('solo lo hace quien administra, y cada vuelta y cada bloqueo quedan en la auditoría', async () => {
    let d = await nuevo();
    const p = personas[0]!;
    expect((await marcar({ token: p.sesion.token, cookie: deDispositivo(d.cookie) })).estado).toBe(
      403,
    );
    const vistos: string[] = [];
    for (let vuelta = 0; vuelta < 2; vuelta += 1) {
      for (let i = 0; i < 5; i += 1) await conPin(d.cookie, p.miembroId, malo(p));
      vistos.push(d.id);
      const r = await marcar({
        token: dueno.token,
        cookie: deDispositivo(d.cookie),
        cuerpo: { nombre: d.nombre },
      });
      expect(r.estado, r.texto).toBe(201);
      d = {
        ...d,
        id: r.json?.id as string,
        cookie: cookiePuesta(r)!.split(';')[0]!.split('=')[1]!,
      };
    }
    for (const id of vistos)
      expect((await eventosDe(hotelA.empresaId, id)).sort()).toEqual([
        'identidad.dispositivo-inscrito',
        'identidad.dispositivo-revocado',
        'identidad.pin-bloqueado',
      ]);
  });
});
