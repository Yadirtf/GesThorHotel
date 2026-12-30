import { beforeAll, describe, expect, inject, it } from 'vitest';
import { entrarCon, renovar, type Sesion, sidDe } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import { restaurarHoteles } from './apoyo-sedes';
import { abierta, estadoYo, filaDe, motivo, pasan, renovada, rotDe } from './apoyo-sesion-perdida';
import { usarIpsDesde } from './cliente';

/** La sesión sobrevive a una respuesta perdida (#282, ADR-0040), sin abrirle la puerta a una cookie robada. */
const { hotelA } = inject('entorno');

usarIpsDesde(61_000);
beforeAll(restaurarHoteles);

const entrar = () => entrarCon(hotelA.recepcion);
const rafaga = (cookies: string[]) => Promise.all(cookies.map((c) => renovar(c)));
const varias = (n: number, cookie: string) => Array.from({ length: n }, () => cookie);
/** Nadie vuelve a entrar: ni con esas cookies ni con esos tokens. */
const muerta = async (...sesiones: Sesion[]) => {
  for (const s of sesiones) {
    expect((await renovar(s.refresh)).estado).toBe(401);
    expect(await estadoYo(s.token)).toBe(401);
  }
};

describe('la respuesta perdida', () => {
  it('se recupera, el par nuevo sirve y sigue renovando', async () => {
    const s = await entrar();
    await renovada(s.refresh);
    expect((await renovar(s.refresh)).estado).toBe(409);
    await pasan(s.token, 1);
    const buena = await renovada(s.refresh);
    expect([rotDe(s.token), rotDe(buena.token)]).toEqual([undefined, 2]);
    expect(await estadoYo(buena.token)).toBe(200);
    await pasan(s.token, 9);
    expect(await estadoYo((await renovada(buena.refresh)).token)).toBe(200);
  });

  it('no se encadena más de una hora con la misma cookie', async () => {
    const s = await entrar();
    await renovada(s.refresh);
    for (let n = 0; n < 5; n += 1) {
      await pasan(s.token, 11);
      await renovada(s.refresh);
    }
    await pasan(s.token, 6);
    expect((await renovar(s.refresh)).estado).toBe(401);
    expect(await motivo(s.token)).toBe('reuso');
  });
});

describe('la cookie robada', () => {
  it('con la nueva ya usada, cierra la sesión de los dos', async () => {
    const s = await entrar();
    const suya = await renovada(s.refresh);
    expect(await estadoYo(suya.token)).toBe(200);
    await pasan(s.token, 1);
    const r = await renovar(s.refresh);
    expect([r.estado, r.refresh]).toEqual([401, null]);
    expect(await motivo(s.token)).toBe('reuso');
    await muerta(s, suya);
  });

  it('usada antes que la dueña: su siguiente petición, o su cookie, cierra todo', async () => {
    for (const conToken of [true, false]) {
      const s = await entrar();
      const suya = await renovada(s.refresh);
      await pasan(s.token, 1);
      const ladron = await renovada(s.refresh);
      expect(await estadoYo(ladron.token)).toBe(200);
      await pasan(s.token, 1);
      if (conToken) expect(await estadoYo(suya.token)).toBe(401);
      else expect((await renovar(suya.refresh)).estado).toBe(401);
      expect(await motivo(s.token)).toBe('reuso');
      await muerta(ladron);
    }
  });

  it('si el ladrón renueva otra vez, la siguiente petición de la dueña también cierra', async () => {
    const s = await entrar();
    const suya = await renovada(s.refresh);
    await pasan(s.token, 1);
    const ladron = await renovada((await renovada(s.refresh)).refresh);
    expect(await estadoYo(ladron.token)).toBe(200);
    // ADR-0040: «la robada sirve hasta que ella haga la siguiente; ahí se cierra para los dos».
    expect(await estadoYo(suya.token)).toBe(401);
    expect(await motivo(s.token)).toBe('reuso');
  });

  it('aunque el ladrón renueve dos veces, la cookie de la dueña sí cierra', async () => {
    const s = await entrar();
    const suya = await renovada(s.refresh);
    await pasan(s.token, 1);
    const ladron = await renovada((await renovada(s.refresh)).refresh);
    await pasan(s.token, 1);
    expect((await renovar(suya.refresh)).estado).toBe(401);
    await muerta(ladron);
  });
});

describe('en paralelo', () => {
  it('veinte con la cookie vieja: una sola recupera y nadie la cierra', async () => {
    const s = await entrar();
    await renovada(s.refresh);
    await pasan(s.token, 1);
    const rs = await rafaga(varias(20, s.refresh));
    expect(rs.map((r) => r.estado).sort()).toEqual([200, ...Array<number>(19).fill(409)]);
    const buena = abierta(rs.find((r) => r.estado === 200)!);
    expect(await estadoYo(buena.token)).toBe(200);
  });

  it('mezcladas con la nueva: nunca quedan dos cookies vivas ni hay un 500', async () => {
    for (let vuelta = 0; vuelta < 4; vuelta += 1) {
      const s = await entrar();
      const suya = await renovada(s.refresh);
      await pasan(s.token, 1);
      const rs = await rafaga([...varias(8, s.refresh), ...varias(8, suya.refresh)]);
      expect(rs.filter((r) => ![200, 401, 409].includes(r.estado))).toEqual([]);
      const pares = rs.filter((r) => r.estado === 200).map(abierta);
      const { rotacion } = await filaDe(s.token);
      expect(rotacion).toBe(1 + pares.length);
      const vivas = await consultar(
        `SELECT 1 FROM plataforma.sesiones WHERE id = $1 AND revocada_en IS NULL
            AND hash_refresh = ANY(SELECT sha256(convert_to(c, 'UTF8')) FROM unnest($2::text[]) c)`,
        [sidDe(s.token), pares.map((p) => p.refresh)],
      );
      expect(vivas.length).toBeLessThanOrEqual(1);
    }
  });

  it('la petición de la dueña a la vez que el robo: no quedan los dos dentro', async () => {
    for (let vuelta = 0; vuelta < 6; vuelta += 1) {
      const s = await entrar();
      const suya = await renovada(s.refresh);
      await pasan(s.token, 1);
      const [ella, robo] = await Promise.all([estadoYo(suya.token), renovar(s.refresh)]);
      expect([200, 401]).toContain(ella);
      if (robo.estado === 200) await estadoYo(suya.token);
      expect(await motivo(s.token)).toBe('reuso');
    }
  });
});
