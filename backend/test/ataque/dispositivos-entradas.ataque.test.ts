import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { AUDITORIA, conHoy, movimientosDe } from './apoyo-auditoria';
import {
  con,
  deDispositivo,
  DISPOSITIVOS,
  entrarCon,
  FUGA_DISPOSITIVOS,
  limpiarDispositivos,
  marcado,
  marcar,
  nombreNuevo,
  type Sesion,
  vigentesDe,
  yo,
} from './apoyo-dispositivos';
import { consultar, limpio, registroDesde } from './apoyo-habitaciones';
import { restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Dispositivos compartidos (#203): nombres raros y por dónde se puede escapar el secreto de la cookie. */
const { hotelA } = inject('entorno');
let dueno: Sesion;

usarIpsDesde(185);
beforeAll(async () => {
  await restaurarHoteles();
  dueno = await entrarCon(hotelA);
});
beforeEach(limpiarDispositivos);
afterAll(limpiarDispositivos);

const marcarCon = (nombre: string) => marcar({ token: dueno.token, cuerpo: { nombre } });

describe('dispositivos: nombres', () => {
  it('invisibles, de control, volteados, en blanco o de otro largo: 400 con el campo', async () => {
    const malos = [
      '',
      ' ',
      ' a ',
      'x'.repeat(41),
      'Caja\u0000',
      'Caja\u0007',
      'Caja\u200b',
      'Ca\u202eja',
      '\ud800Caja',
      '\u3164\u3164\u3164',
      '\u2800\u2800',
      '---',
      '🏨🏨',
      `Caj${'a\u0301\u0302\u0303\u0304\u0305'}`,
    ];
    for (const nombre of malos) {
      const r = await marcarCon(nombre);
      limpio(r, 400, JSON.stringify(nombre));
      expect(r.json?.codigo, JSON.stringify(nombre)).toBe('dispositivo.nombre_invalido');
    }
    expect(await vigentesDe(hotelA.sedeId)).toEqual([]);
    // Los saltos de línea no se rechazan: se guardan como un espacio y no parten la fila de la lista.
    limpio(await marcarCon('Caja\u2028uno\r\ndos\tpiso'), 201, 'saltos');
    expect(await vigentesDe(hotelA.sedeId)).toMatchObject([{ nombre: 'Caja uno dos piso' }]);
  });

  it('HTML, SQL y letras fuera del plano básico se guardan tal cual, como texto', async () => {
    const raros = [
      '<img src=x onerror=alert(1)>',
      "'); DROP TABLE sedes; --",
      '$1 ${7*7} {{7*7}} %s \\u0000',
      String.fromCodePoint(0x1d400).repeat(40),
    ];
    for (const nombre of raros) limpio(await marcarCon(nombre), 201, nombre);
    const lista = await con(dueno.token, 'GET', DISPOSITIVOS);
    expect(lista.cabeceras['content-type']).toMatch(/application\/json/);
    expect(lista.cabeceras['x-content-type-options']).toBe('nosniff');
    const nombres = (lista.json?.dispositivos as { nombre: string }[]).map((d) => d.nombre);
    expect(nombres.sort()).toEqual([...raros].sort());
  });

  it('el mismo nombre con la tilde descompuesta choca, como en el resto de la app', async () => {
    limpio(await marcarCon('Recepción'), 201, 'NFC');
    // Con otra sesión: la misma repitiendo el nombre es un reintento y lo reemplaza.
    const otra = await entrarCon(hotelA);
    const r = await marcar({
      token: otra.token,
      cuerpo: { nombre: 'Recepción'.normalize('NFD') },
    });
    expect([r.estado, r.json?.codigo]).toEqual([409, 'dispositivo.nombre_repetido']);
  });
});

describe('dispositivos: fugas del secreto', () => {
  it('ni en respuestas, ni en la auditoría, ni en la outbox, ni en claro en la base, ni en el registro', async () => {
    const marca = registroDesde().length;
    const d = await marcado(dueno.token);
    const cookie = deDispositivo(d.cookie);
    const recepcion = await entrarCon(hotelA.recepcion, cookie);
    const respuestas = [
      await yo(recepcion.token),
      await con(dueno.token, 'GET', DISPOSITIVOS, undefined, cookie),
      await con(recepcion.token, 'GET', DISPOSITIVOS, undefined, cookie),
      await marcar({ token: dueno.token, cookie, cuerpo: { nombre: '-' } }),
      await con(dueno.token, 'GET', `${DISPOSITIVOS}/${d.cookie}`, undefined, cookie),
      await con(dueno.token, 'POST', `${DISPOSITIVOS}/${d.id}/revocar`, undefined, cookie),
      await con(dueno.token, 'GET', conHoy()),
    ];
    const [fila] = await consultar<{ hex: string }>(
      "SELECT encode(hash_token, 'hex') AS hex FROM plataforma.dispositivos WHERE id = $1",
      [d.id],
    );
    for (const r of respuestas) {
      expect(r.estado).toBeLessThan(500);
      expect(r.texto).not.toMatch(FUGA_DISPOSITIVOS);
      expect(r.texto).not.toContain(fila?.hex);
    }
    // La ruta inexistente repite lo que se le pidió: ahí el secreto lo puso el atacante, no la API.
    for (const r of respuestas.filter((_, i) => i !== 4)) expect(r.texto).not.toContain(d.cookie);
    const guardado = await consultar<{ t: string }>(
      `SELECT to_jsonb(a)::text AS t FROM auditoria a UNION ALL SELECT to_jsonb(o)::text FROM plataforma.outbox o
        UNION ALL SELECT to_jsonb(x)::text FROM plataforma.dispositivos x
        UNION ALL SELECT to_jsonb(s)::text FROM plataforma.sesiones s`,
      [],
    );
    const todo = guardado.map((g) => g.t).join('\n');
    expect(todo).toContain(d.id);
    expect(todo).not.toContain(d.cookie);
    expect(todo).not.toContain(Buffer.from(d.cookie).toString('hex'));
    const registro = registroDesde(marca);
    expect(registro).not.toContain(fila?.hex);
    expect(registro).not.toMatch(new RegExp(`${deDispositivo('')}[\\w-]{43}`));
  });

  it('un error de la base no lleva al registro ni a la respuesta el nombre o la cookie', async () => {
    const marca = registroDesde().length;
    const nombre = nombreNuevo();
    await consultar('REVOKE INSERT ON plataforma.dispositivos FROM gesthor_identidad', []);
    let r;
    try {
      r = await marcarCon(nombre);
    } finally {
      await consultar('GRANT INSERT ON plataforma.dispositivos TO gesthor_identidad', []);
    }
    expect(r.estado).toBeGreaterThanOrEqual(500);
    expect(r.texto).not.toMatch(FUGA_DISPOSITIVOS);
    expect(r.cabeceras['set-cookie']).toBeUndefined();
    await expect.poll(() => registroDesde(marca).length, { timeout: 5_000 }).toBeGreaterThan(0);
    expect(registroDesde(marca)).not.toContain(nombre);
    expect(registroDesde(marca)).not.toMatch(/params:/i);
  });

  it('la dueña ve en Actividad marcar y quitar con su nombre; recepción no ve Actividad', async () => {
    const d = await marcado(dueno.token);
    await con(dueno.token, 'POST', `${DISPOSITIVOS}/${d.id}/revocar`);
    const r = await con(dueno.token, 'GET', conHoy());
    const mios = movimientosDe(r).filter((m) => m.detalle.referencia === d.nombre);
    expect(mios.map((m) => m.tipo).sort()).toEqual([
      'identidad.dispositivo-inscrito',
      'identidad.dispositivo-revocado',
    ]);
    const recepcion = await entrarCon(hotelA.recepcion);
    limpio(await con(recepcion.token, 'GET', AUDITORIA), 403, 'recepción');
  });
});
