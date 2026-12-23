import { connect } from 'node:net';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  conBloqueo,
  contar,
  FUGA_CONVERSION,
  leer,
  PASOS,
  redNueva,
  usarRedesDesde,
  vaciar,
  veces,
} from './apoyo-conversion';
import { entrarCon, type Sesion } from './apoyo-dispositivos';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import { operador, quitarOperadores, sedeA } from './apoyo-oferta';
import { pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Muchos contando a la vez desde redes distintas (#83): nunca le quitan la base a un hotel. */
const { hotelA } = inject('entorno');
const HOY = `(now() AT TIME ZONE 'America/Bogota')::date`;
/** Lo más que puede tardar un hotel mientras tanto. Sin tope de turnos tarda unos 3 segundos. */
const A_TIEMPO_MS = 1_500;
const DURA_MS = 3_000;
let hotel: Sesion;
let op: Sesion;

usarIpsDesde(157);
usarRedesDesde(92);
beforeAll(async () => {
  await quitarOperadores();
  hotel = await entrarCon(hotelA.recepcion);
  op = await operador(hotelA.administrador);
});
beforeEach(vaciar);
afterAll(async () => {
  await quitarOperadores();
  await vaciar();
});

/** Tandas de 150 desde 150 redes, hasta que se acabe el tiempo. */
async function rafaga(): Promise<Respuesta[]> {
  const todas: Respuesta[] = [];
  for (const fin = Date.now() + DURA_MS; Date.now() < fin; await esperar(50))
    todas.push(...(await Promise.all(Array.from({ length: 150 }, () => contar()))));
  return todas;
}
/** Un hotel trabajando mientras dura la ráfaga: lo que tardó cada respuesta. */
async function hotelTrabajando(): Promise<number[]> {
  const tiempos: number[] = [];
  for (const fin = Date.now() + DURA_MS; Date.now() < fin; await esperar(100)) {
    const inicio = Date.now();
    const rs = await Promise.all(
      ['mi-acceso', 'politicas', 'sesion/yo'].map((ruta) =>
        pedir('GET', `/api/v1/${ruta}`, {
          cabeceras: { Authorization: `Bearer ${hotel.token}`, ...sedeA() },
          desde: redNueva(),
        }),
      ),
    );
    tiempos.push(Date.now() - inicio);
    expect(estados(rs)).toEqual({ 200: 3 });
  }
  return tiempos;
}
/** Manda un paso entero y cuelga sin esperar la respuesta. */
function cortar(): Promise<void> {
  const { hostname, port } = new URL(inject('entorno').api);
  return new Promise((resolver, rechazar) => {
    const red = redNueva();
    const enchufe = connect({
      host: hostname,
      port: Number(port),
      localAddress: `127.0.${red >> 8}.${red & 255}`,
    });
    enchufe.once('error', rechazar);
    enchufe.once('close', () => resolver());
    enchufe.write(
      `POST ${PASOS} HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 26\r\n\r\n{"paso":"armador-abierto"}`,
      () => setTimeout(() => enchufe.destroy(), 20),
    );
  });
}
async function bajoAtaque(): Promise<number> {
  const marca = registroDesde().length;
  const [rs, tiempos] = await Promise.all([rafaga(), hotelTrabajando()]);
  expect(estados(rs)).toEqual({ 204: rs.length });
  expect(rs.length).toBeGreaterThan(100);
  expect(Math.max(...tiempos)).toBeLessThan(A_TIEMPO_MS);
  expect(tiempos.length).toBeGreaterThan(1);
  const registro = registroDesde(marca);
  expect(registro).not.toMatch(FUGA_CONVERSION);
  // Descartar no llena el registro: un aviso por minuto.
  expect(registro.match(/Pasos sin contar/g)?.length ?? 0).toBeLessThanOrEqual(1);
  return rs.length;
}

describe('ráfaga pública con la base ocupada', () => {
  it('con la fila del día bloqueada, el hotel responde a tiempo y al soltarla se vuelve a contar', async () => {
    expect((await contar()).estado).toBe(204);
    await conBloqueo('SELECT 1 FROM plataforma.conversion_diaria FOR UPDATE', bajoAtaque);
    expect(await veces('armador-abierto')).toBe(1);
    await contar();
    expect(await veces('armador-abierto')).toBe(2);
  });

  it('con la primera fila del día a medio crear por otro', async () => {
    await conBloqueo(
      `INSERT INTO plataforma.conversion_diaria VALUES (${HOY}, 'armador-abierto', 1)`,
      bajoAtaque,
    );
    await contar();
    expect(await veces('armador-abierto')).toBe(1);
  });

  it('con la tabla entera bloqueada, también para quien la lee', async () => {
    await conBloqueo(
      'LOCK TABLE plataforma.conversion_diaria IN ACCESS EXCLUSIVE MODE',
      bajoAtaque,
    );
    expect((await leer(op.token)).estado).toBe(200);
  });

  it('una fila bloqueada no frena los otros pasos', async () => {
    await contar();
    await conBloqueo('SELECT 1 FROM plataforma.conversion_diaria FOR UPDATE', async () => {
      const inicio = Date.now();
      expect((await contar({ paso: 'armador-precio' })).estado).toBe(204);
      expect(Date.now() - inicio).toBeLessThan(A_TIEMPO_MS);
    });
    expect(await veces('armador-precio')).toBe(1);
  });
});

describe('ráfaga pública con la base libre', () => {
  it('no cuenta de más, no da errores y no deja turnos perdidos', async () => {
    const enviados = await bajoAtaque();
    const contados = await veces('armador-abierto');
    expect(contados).toBeGreaterThan(0);
    expect(contados).toBeLessThanOrEqual(enviados);
    // Los dos turnos quedaron libres: de uno en uno, ninguno se pierde.
    for (let i = 0; i < 10; i += 1) await contar();
    expect(await veces('armador-abierto')).toBe(contados + 10);
  });

  it('quien corta la conexión a mitad no se queda con el turno', async () => {
    await contar();
    await conBloqueo('SELECT 1 FROM plataforma.conversion_diaria FOR UPDATE', async () => {
      for (let i = 0; i < 40; i += 1) await cortar();
      // El último todavía puede estar esperando la fila (200 ms).
      await esperar(500);
    });
    await contar();
    await contar();
    expect(await veces('armador-abierto')).toBe(3);
  });

  it('no deja transacciones abiertas en la base', async () => {
    const abiertas = await consultar(
      `SELECT query FROM pg_stat_activity WHERE datname = current_database()
          AND usename = 'gesthor_app' AND state LIKE 'idle in transaction%'`,
      [],
    );
    expect(abiertas).toEqual([]);
  });
});
