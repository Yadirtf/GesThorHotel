import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { AUDITORIA, hoy } from './apoyo-auditoria';
import { renovar } from './apoyo-dispositivos';
import { consultar, FUGA, registroDesde } from './apoyo-habitaciones';
import { enviar, operador, quitarOperadores } from './apoyo-oferta';
import { limpiasEnVenta } from './apoyo-llegadas';
import { vendida } from './apoyo-reservas';
import { pasan } from './apoyo-sesion-perdida';
import { como, restaurarHoteles } from './apoyo-sedes';
import {
  abrir,
  cerrar,
  conTokenEn,
  limpiarSoporte,
  type Operador,
  persona,
  registroDe,
  SOPORTE,
  visita,
} from './apoyo-soporte';
import { alDecir, cambio, LISTA, suscrita } from './apoyo-tiempo-real';
import { usarIpsDesde } from './cliente';
import { codigoVigente } from './segundo-factor-sembrado';

/** Lo que queda después: conexiones, cookies viejas, el motivo que lee el hotel y los registros (#118). */
const { hotelA, hotelB } = inject('entorno');
const RUTA = '/api/v1/habitaciones';
const personas: Operador[] = [];
let op: Operador;

usarIpsDesde(64_500);
beforeAll(async () => {
  op = await nueva();
});
afterAll(async () => {
  await limpiarSoporte(personas);
  await quitarOperadores();
  await restaurarHoteles();
});
async function nueva(): Promise<Operador> {
  const p = await persona();
  personas.push(p);
  return p;
}

describe('los cambios en vivo', () => {
  it('avisan sin datos y solo de ese hotel; cerrado el acceso, no se abre otra conexión', async () => {
    const quien = await nueva();
    const { token } = await visita(quien, hotelA);
    const viva = await suscrita(token, hotelA.sedeId);
    // Una venta de verdad, para que llegue algún aviso además del saludo.
    const { tipoId } = await limpiasEnVenta(await como('dueno'), 1);
    await vendida(await como('dueno'), tipoId);
    await viva.hasta(2);
    for (const sedeId of [hotelB.sedeId, quien.hotel.sedeId])
      expect(await alDecir({ token, sedeId })).toBe(4403);
    expect((await cerrar(quien.token)).estado).toBe(204);
    expect(await alDecir({ token, sedeId: hotelA.sedeId })).toBe(4401);
    const permitidos = [LISTA, cambio('calendario'), cambio('limpieza')].map((m) =>
      JSON.stringify(m),
    );
    for (const mensaje of viva.mensajes) expect(permitidos).toContain(JSON.stringify(mensaje));
    viva.socket.terminate();
  });
});

describe('la cuenta y la cookie del operador', () => {
  it('suspender la cuenta o repetir una cookie vieja corta el acceso en la siguiente petición', async () => {
    const quien = await nueva();
    const { llamar } = await visita(quien, hotelB);
    const poner = (estado: string) =>
      consultar('UPDATE plataforma.cuentas SET estado = $2 WHERE id = $1', [
        ...[quien.cuentaId, estado],
      ]);
    await poner('suspendida');
    expect((await llamar('GET', RUTA)).estado).toBe(401);
    expect((await cerrar(quien.token)).estado).toBe(401);
    await poner('activa');

    const { administrador } = hotelA;
    const suya = await operador(administrador);
    const entrar = await enviar(suya.token, 'POST', SOPORTE, {
      ...{ hotelId: hotelB.empresaId, motivo: 'Probar la cookie repetida' },
      contrasena: administrador.contrasena,
      codigo: await codigoVigente(administrador.miembroId, administrador.secretoTotp!),
    });
    const enB = conTokenEn(entrar.json?.tokenAcceso as string, hotelB.sedeId);
    // Renovar como siempre no lo corta; entrar no puso cookie alguna.
    expect(entrar.cabeceras['set-cookie']).toBeUndefined();
    const primera = await renovar(suya.refresh);
    expect(primera.estado).toBe(200);
    expect((await enB('GET', RUTA)).estado).toBe(200);
    expect((await renovar(primera.refresh!)).estado).toBe(200);
    // Pasados los segundos de gracia de una respuesta perdida (#282), la vieja es de otro.
    await pasan(suya.token, 60);
    expect((await renovar(suya.refresh)).estado).toBe(401);
    expect((await enB('GET', RUTA)).estado).toBe(401);
  });
});

describe('el motivo', () => {
  it('con HTML llega como texto, en JSON y sin decir quién entró', async () => {
    const motivo = `<img src=x onerror=alert(1)> "caja" '; DROP TABLE sedes; --`;
    await visita(op, hotelB).then(() => abrir(op, hotelB.empresaId, { motivo }));
    const dueno = await como('dueno', 'hotelB');
    const r = await dueno('GET', `${AUDITORIA}?desde=${hoy()}&hasta=${hoy()}`);
    expect(r.estado, r.texto).toBe(200);
    expect(r.cabeceras['content-type']).toMatch(/^application\/json/);
    expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
    expect(r.texto).toContain(JSON.stringify(motivo).slice(1, -1));
    expect(r.texto).not.toContain(op.cuentaId);
  });

  it('el que no se ve no sirve: el hotel leería un motivo en blanco que no se puede borrar', async () => {
    const quien = await nueva();
    // Letras para Unicode, pero no se dibujan: rellenos del coreano.
    for (const punto of [0x3164, 0x115f, 0x1160, 0xffa0]) {
      const r = await abrir(quien, hotelB.empresaId, {
        motivo: String.fromCodePoint(punto).repeat(12),
      });
      expect.soft(r.estado, punto.toString(16)).toBe(400);
    }
  });

  it('tampoco con saltos, guiones o marcas que cambian cómo se lee', async () => {
    const quien = await nueva();
    for (const punto of [0x0a, 0xad, 0x61c, 0x200b, 0x202e, 0x2066, 0xe0041, 0xfeff]) {
      const motivo = `La caja no cuadra${String.fromCodePoint(punto)}desde ayer`;
      const r = await abrir(quien, hotelB.empresaId, { motivo });
      expect(r.estado, punto.toString(16)).toBe(400);
    }
  });

  it('ni el motivo, ni la clave, ni el token quedan en los registros, tampoco si la base falla', async () => {
    const marca = registroDesde().length;
    const quien = await nueva();
    const motivo = 'Zqmotivounico para revisar la caja';
    const { token } = await visita(quien, hotelB);
    const admin = conectarBasePrueba();
    const cliente = await admin.pool.connect();
    let r;
    try {
      // Con la tabla tomada, abrir se queda esperando hasta que la base lo corta.
      await cliente.query('BEGIN');
      await cliente.query('LOCK TABLE plataforma.accesos_soporte IN ACCESS EXCLUSIVE MODE');
      r = await abrir(quien, hotelB.empresaId, { motivo });
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
      await admin.pool.end();
    }
    expect(r.estado, r.texto).toBeGreaterThanOrEqual(500);
    expect(r.texto).not.toMatch(FUGA);
    const registro = registroDesde(marca);
    expect(registro.length).toBeGreaterThan(0);
    for (const secreto of ['Zqmotivounico', quien.contrasena, token, 'argon2id'])
      expect(registro).not.toContain(secreto);
    // Falló entero: ni un acceso a medias ni un evento.
    const eventos = await registroDe(hotelB.empresaId);
    expect(eventos.filter((e) => e.carga.motivo === motivo)).toEqual([]);
  });
});
