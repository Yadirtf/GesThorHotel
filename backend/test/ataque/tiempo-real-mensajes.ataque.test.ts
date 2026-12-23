import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { alDecir, conectar, crudo, saludo, suscrita, trama, vivoHttp } from './apoyo-tiempo-real';
import { usarIpsDesde } from './cliente';

/** Mensajes hostiles por el WebSocket (#85): solo vale uno, de texto, pequeño y con la forma exacta. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let ana: Empleado;
let bueno: { token: string; sedeId: string };

usarIpsDesde(215);
beforeAll(async () => {
  [ana] = (await recepcionistas(1)) as [Empleado];
  bueno = { token: ana.token, sedeId: hotelA.sedeId };
});
afterAll(despedir);

/** El código de cierre que mandó la API en su última trama, leído de los bytes. */
const cierreEn = (bytes: Buffer): number => {
  const tramas = bytes.subarray(bytes.indexOf('\r\n\r\n') + 4);
  const i = tramas.indexOf(0x88);
  return i < 0 ? 0 : tramas.readUInt16BE(i + 2);
};

describe('el primer mensaje', () => {
  it('con otra forma, tipos cambiados o campos de más: 4400', async () => {
    const texto = JSON.stringify(bueno);
    for (const malo of [
      '',
      'null',
      '[]',
      '"hola"',
      '1e999',
      '{"token":',
      `[${texto}]`,
      `${texto}${texto}`,
      '['.repeat(2_000),
      { ...bueno, temas: ['limpieza'] },
      { ...bueno, empresaId: hotelA.empresaId },
      { ...bueno, rol: 'dueno' },
      { ...bueno, sedeId: [hotelA.sedeId] },
      { ...bueno, sedeId: '*' },
      { ...bueno, sedeId: `${hotelA.sedeId}' OR '1'='1` },
      { ...bueno, sedeId: null },
      { ...bueno, token: [ana.token] },
      { ...bueno, token: `${ana.token}\n` },
      { ...bueno, token: ` ${ana.token}` },
      { ...bueno, token: `a.b.${'c'.repeat(2_100)}` },
      `{"__proto__":{"admin":true},${texto.slice(1)}`,
      `{"constructor":{"prototype":{}},${texto.slice(1)}`,
    ])
      expect(await alDecir(malo), JSON.stringify(malo).slice(0, 60)).toBe(4400);
    expect(await alDecir({ ...bueno, sedeId: hotelA.sedeId.toUpperCase() })).toBe('lista');
  });

  it('binario: 4400 aunque diga lo correcto; gigante: 1009', async () => {
    expect(await alDecir(Buffer.from(JSON.stringify(bueno)))).toBe(4400);
    expect(await alDecir({ ...bueno, relleno: 'x'.repeat(5_000) })).toBe(1009);
    expect(await alDecir('x'.repeat(2_000_000))).toBe(1009);
  });

  it('el segundo mensaje cierra, antes o después de quedar suscrita', async () => {
    const cliente = await suscrita(ana.token, hotelA.sedeId);
    await cliente.decir(bueno);
    expect(await cliente.cierre).toBe(4400);
    const apurada = conectar();
    await Promise.all([apurada.decir(bueno), apurada.decir(bueno), apurada.decir(bueno)]);
    expect(await apurada.cierre).toBe(4400);
  });
});

describe('tramas a mano', () => {
  it('en fragmentos llega igual, pero la suma no pasa del máximo', async () => {
    const texto = Buffer.from(JSON.stringify(bueno));
    const partes = [
      trama(0x01, texto.subarray(0, 40)),
      trama(0x89),
      trama(0x80, texto.subarray(40)),
    ];
    const bien = await crudo([saludo(), ...partes], 800);
    expect(bien.texto).toContain('{"tipo":"lista"}');
    const pedazo = Buffer.alloc(1_000, 0x20);
    const largas = [trama(0x01, pedazo), ...Array.from({ length: 5 }, () => trama(0x00, pedazo))];
    const mal = await crudo([saludo(), Buffer.concat(largas)]);
    expect(cierreEn(mal.bytes)).toBe(1009);
    const vacias = Array.from({ length: 60_000 }, () => trama(0x00));
    const muchas = await crudo([saludo(), Buffer.concat([trama(0x01), ...vacias])]);
    expect(cierreEn(muchas.bytes)).toBe(1008);
  });

  it('sin máscara, comprimida, reservada, UTF-8 roto o un cierre inválido: se corta con 1002 o 1007', async () => {
    const texto = Buffer.from(JSON.stringify(bueno));
    for (const [muestra, bytes, codigo] of [
      ['sin máscara', trama(0x81, texto, 0), 1002],
      ['comprimida', trama(0xc1, texto), 1002],
      ['opcode 3', trama(0x83, texto), 1002],
      ['ping de 200 bytes', trama(0x89, Buffer.alloc(200)), 1002],
      ['continuación sin inicio', trama(0x80, texto), 1002],
      ['UTF-8 roto', trama(0x81, Buffer.from([0xff, 0xfe])), 1007],
      ['cierre 1005', trama(0x88, Buffer.from([0x03, 0xed])), 1002],
      ['largo de 2^63', Buffer.from([0x81, 0xff, ...Array<number>(8).fill(0xff), 0, 0, 0, 0]), 0],
    ] as const) {
      const r = await crudo([saludo(), bytes]);
      if (codigo) expect(cierreEn(r.bytes), muestra).toBe(codigo);
      else expect([1002, 1009], muestra).toContain(cierreEn(r.bytes));
      expect(r.texto, muestra).not.toContain('lista');
    }
  });

  it('una ráfaga de pings sin leer las respuestas no se guarda en la memoria: se corta', async () => {
    const cliente = await suscrita(ana.token, hotelA.sedeId);
    cliente.socket.pause();
    const carga = Buffer.alloc(125, 1);
    for (let i = 0; i < 160_000 && cliente.socket.readyState === cliente.socket.OPEN; i += 1) {
      cliente.socket.ping(carga);
      if (i % 2_000 === 0) await esperar(1);
    }
    await esperar(500);
    cliente.socket.resume();
    expect(await Promise.race([cliente.cierre, esperar(3_000)])).toBe(1006);
  });
});

describe('quien no se va', () => {
  it('callada: 4401 a los 5 s', async () => {
    const r = await crudo([saludo()], 9_000);
    expect(cierreEn(r.bytes)).toBe(4401);
  });

  it('no contestar el cierre no guarda el lugar: la API corta en segundos', async () => {
    // La red solo puede tener 20 en espera y la instancia 500: cada segundo de más es un lugar que otro no tiene.
    const r = await crudo([saludo(), trama(0x81, Buffer.from('hola'))], 10_000);
    expect(cierreEn(r.bytes)).toBe(4400);
    expect(r.cortada, `seguía abierta a los ${r.ms} ms`).toBe(true);
  });
});

it('la API sigue en pie, sin fallos ni nada de lo enviado en el registro', async () => {
  expect(await vivoHttp()).toBe(200);
  const registro = registroDesde(marca);
  expect(registro).not.toContain(ana.token.slice(-40));
  expect(registro).not.toMatch(/No se pudo autorizar|Unhandled|uncaught|WS_ERR/i);
});
