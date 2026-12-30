import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { armarSesionesPg, codigo, solicitudPara } from './apoyo-sesiones';

/** La respuesta que trae la cookie nueva se pierde por mala señal (#282, ADR-0040). */
const s = armarSesionesPg();
const { admin, firmador, renovar, cerrar, autenticar } = s;
afterAll(s.cerrarConexiones);

let correo = '';
beforeAll(async () => {
  ({ correo } = await s.registrarPersonal());
});

const sesionDe = async (token: string) => (await firmador?.verificar(token))?.sesionId ?? '';
const entrar = async () => {
  const inicio = await s.entrar(solicitudPara(correo));
  return { ...inicio, sid: await sesionDe(inicio.acceso.token) };
};
/** Como si hubieran pasado estos minutos desde todo lo que hizo la sesión. */
const pasan = async (sid: string, minutos: number) => {
  for (const consulta of [
    `UPDATE plataforma.refresh_usados SET usado_en = usado_en - make_interval(mins => $2) WHERE sesion_id = $1`,
    `UPDATE plataforma.sesiones SET usada_en = usada_en - make_interval(mins => $2) WHERE id = $1`,
  ])
    await admin.pool.query(consulta, [sid, minutos]);
};
const renovada = async (refresh: string) => {
  const r = await renovar.ejecutar(refresh);
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
};
const motivo = async (sid: string) => {
  const { rows } = await admin.pool.query<{ motivo_revocacion: string | null }>(
    'SELECT motivo_revocacion FROM plataforma.sesiones WHERE id = $1',
    [sid],
  );
  return rows[0]?.motivo_revocacion;
};

describe('respuesta perdida al renovar', () => {
  it('la cookie anterior recupera la sesión, y después todo sigue normal', async () => {
    const { refresh, sid } = await entrar();
    await renovada(refresh); // Esta respuesta no llegó.
    expect(codigo(await renovar.ejecutar(refresh))).toBe('sesion.reintentar');
    await pasan(sid, 1);
    const recuperada = await renovada(refresh);
    expect(await autenticar.ejecutar(recuperada.acceso.token)).toMatchObject({ sesionId: sid });
    await pasan(sid, 10);
    expect(codigo(await renovar.ejecutar(recuperada.refresh))).toBe('ok');
  });

  it('aguanta varias respuestas perdidas seguidas', async () => {
    const { refresh, sid } = await entrar();
    for (let n = 0; n < 4; n += 1) {
      await renovada(refresh);
      expect(codigo(await renovar.ejecutar(refresh))).toBe('sesion.reintentar');
      await pasan(sid, 1);
    }
    const buena = await renovada(refresh);
    expect(await autenticar.ejecutar(buena.acceso.token)).not.toBeNull();
  });

  it('en paralelo solo una recupera; las demás esperan y la sesión sigue abierta', async () => {
    const { refresh, sid } = await entrar();
    await renovada(refresh);
    await pasan(sid, 1);
    const todas = await Promise.all(Array.from({ length: 6 }, () => renovar.ejecutar(refresh)));
    const codigos = todas.map(codigo).sort();
    expect(codigos).toEqual(['ok', ...Array<string>(5).fill('sesion.reintentar')]);
    expect(await motivo(sid)).toBeNull();
  });

  it('otra pestaña que llega tarde, con la recuperada ya en uso, solo reintenta', async () => {
    const { refresh, sid } = await entrar();
    await renovada(refresh);
    await pasan(sid, 1);
    const recuperada = await renovada(refresh);
    // Varias a la vez con el token nuevo: todas entran.
    const entradas = await Promise.all(
      Array.from({ length: 5 }, () => autenticar.ejecutar(recuperada.acceso.token)),
    );
    expect(entradas.every((e) => e !== null)).toBe(true);
    expect(codigo(await renovar.ejecutar(refresh))).toBe('sesion.reintentar');
    expect(await motivo(sid)).toBeNull();
  });

  it('salir a la vez que otra pestaña renueva siempre cierra la sesión', async () => {
    for (let n = 0; n < 8; n += 1) {
      const { refresh, sid } = await entrar();
      await Promise.all([renovar.ejecutar(refresh), cerrar.ejecutar(refresh)]);
      expect(await motivo(sid)).toBe('cierre');
    }
  });

  it('pasada una hora ya no sirve', async () => {
    const { refresh, sid } = await entrar();
    await renovada(refresh);
    await pasan(sid, 61);
    expect(codigo(await renovar.ejecutar(refresh))).toBe('sesion.invalida');
    expect(await motivo(sid)).toBe('reuso');
  });

  it('salir con la cookie anterior también cierra la sesión', async () => {
    const { refresh, sid } = await entrar();
    await renovada(refresh);
    await pasan(sid, 5);
    await cerrar.ejecutar(refresh);
    expect(await motivo(sid)).toBe('cierre');
  });
});

describe('una cookie robada', () => {
  it('si la nueva ya se usó, la anterior cierra la sesión', async () => {
    const { refresh, sid } = await entrar();
    const nueva = await renovada(refresh);
    await autenticar.ejecutar(nueva.acceso.token);
    await pasan(sid, 1);
    expect(codigo(await renovar.ejecutar(refresh))).toBe('sesion.invalida');
    expect(await motivo(sid)).toBe('reuso');
    expect(await autenticar.ejecutar(nueva.acceso.token)).toBeNull();
  });

  it('si la usan antes que la persona, la siguiente petición de ella cierra la sesión de los dos', async () => {
    const { refresh, sid } = await entrar();
    const deElla = await renovada(refresh);
    await pasan(sid, 1);
    const delLadron = await renovada(refresh);
    expect(await autenticar.ejecutar(delLadron.acceso.token)).not.toBeNull();
    expect(await autenticar.ejecutar(deElla.acceso.token)).toBeNull();
    expect(await autenticar.ejecutar(delLadron.acceso.token)).toBeNull();
    expect(await motivo(sid)).toBe('reuso');
  });

  it('aunque renueven varias veces, el token de ella los delata; el de antes de la pérdida sigue sirviendo', async () => {
    const inicio = await entrar();
    const deElla = await renovada(inicio.refresh);
    await pasan(inicio.sid, 1);
    const robada = await renovada(inicio.refresh);
    await renovada((await renovada(robada.refresh)).refresh);
    // Otra pestaña con el token anterior a la pérdida no delata a nadie.
    expect(await autenticar.ejecutar(inicio.acceso.token)).not.toBeNull();
    expect(await autenticar.ejecutar(deElla.acceso.token)).toBeNull();
    expect(await motivo(inicio.sid)).toBe('reuso');
  });

  it('la cookie que se dio por perdida cierra la sesión si aparece', async () => {
    const { refresh, sid } = await entrar();
    const perdida = await renovada(refresh);
    await pasan(sid, 1);
    await renovada(refresh);
    await pasan(sid, 1);
    expect(codigo(await renovar.ejecutar(perdida.refresh))).toBe('sesion.invalida');
    expect(await motivo(sid)).toBe('reuso');
  });

  it('una cookie de dos renovaciones atrás nunca sirve', async () => {
    const { refresh, sid } = await entrar();
    const segunda = await renovada(refresh);
    await pasan(sid, 1);
    await renovada(segunda.refresh);
    await pasan(sid, 1);
    expect(codigo(await renovar.ejecutar(refresh))).toBe('sesion.invalida');
    expect(await motivo(sid)).toBe('reuso');
  });

  it('no revive una sesión cerrada', async () => {
    const { refresh, sid } = await entrar();
    const nueva = await renovada(refresh);
    await cerrar.ejecutar(nueva.refresh);
    await pasan(sid, 1);
    expect(codigo(await renovar.ejecutar(refresh))).toBe('sesion.invalida');
    expect(await motivo(sid)).toBe('cierre');
  });

  it('con el token de otra persona no se confirma ni se cierra la sesión', async () => {
    const { refresh, sid } = await entrar();
    await renovada(refresh);
    const otra = await s.registrarPersonal();
    for (const rotacion of [1, 0])
      await s.repos.sesiones.enCurso({
        cuentaId: otra.cuentaId,
        empresaId: otra.empresaId,
        sesionId: sid,
        metodo: 'pwd',
        rotacion,
      });
    await pasan(sid, 1);
    expect(codigo(await renovar.ejecutar(refresh))).toBe('ok');
  });
});
