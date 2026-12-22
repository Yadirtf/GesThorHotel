import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  buscar,
  dia,
  DISPONIBILIDAD,
  enDias,
  fotoReservas,
  FUGA_RESERVAS,
  sinFuga,
  tipoCon,
} from './apoyo-disponibilidad';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Consultas hostiles a la disponibilidad (#73): siempre 400 limpio, sin eco de lo enviado y nunca un 500. */
const { hotelA, hotelB } = inject('entorno');
const letra = (...puntos: number[]) => String.fromCodePoint(...puntos);
const marca = registroDesde().length;

usarIpsDesde(107);
beforeAll(async () => {
  await restaurarHoteles();
  await tipoCon(await como('administrador'), 1);
  personal = await recepcionistas(12);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** Consultar tiene tope por cuenta (#80): cada tanda la hace otra persona, desde otra IP. */
let personal: readonly Empleado[];
let turno = 0;
const deTurno = (): Llamar =>
  conToken(personal[(turno += 1) % personal.length]!.token, hotelA.sedeId);

/** Todas dan 400 limpio en tandas de diez, cambiando de IP para no chocar con el limitador. */
async function rechazadas(rutas: readonly string[], codigos: readonly string[]): Promise<void> {
  for (let i = 0; i < rutas.length; i += 10) {
    const llamar = deTurno();
    const tanda = rutas.slice(i, i + 10);
    const rs = await Promise.all(tanda.map((ruta) => llamar('GET', ruta)));
    rs.forEach((r, j) => {
      const muestra = tanda[j]!.slice(0, 200);
      sinFuga(r, 400, muestra);
      expect(codigos, muestra).toContain(codigo(r));
      expect(r.json?.tipos).toBeUndefined();
    });
  }
}
const FECHAS = ['solicitud.invalida', 'disponibilidad.fechas_invalidas'];

describe('disponibilidad: fechas', () => {
  it('infinitas, imposibles, de cinco dígitos, con hora, unicode o con SQL: 400', async () => {
    const malas = [
      ...['', ' ', 'infinity', '-infinity', 'epoch', 'today', 'now', 'tomorrow', 'null', 'NaN'],
      ...['2027-02-30', '2027-02-29', '2027-13-01', '2027-00-10', '2027-01-00', '0000-00-00'],
      ...['12027-01-1', '12027-01-01', '+012027-01-01', '-002027-01', '2027-1-1', '27-01-01'],
      ...['01/02/2027', '20270101', '2027-W01-1', '2027-001', '2027-01-01T00:00:00Z', '1.8e12'],
      ...["2027-01-0'", "2027-01-01'--", "' OR 1=1--", "2027-01-01'; DROP TABLE estadias;--"],
      ...['(SELECT now())', "2027-01-01'::date", '$1', '{}', '[]', '__proto__', '%00', '..%2f'],
      ...[' 2027-01-01', '2027-01-01 ', '2027-01-01\n', '2027-01-0\n', '\t2027-01-01'],
      ...[`2027-01-01${letra(0)}`, `2027-01-0${letra(0)}`, `2027-01-0${letra(0xff11)}`],
      ...[`2027${letra(0x2010)}01${letra(0x2010)}01`, `${letra(0x202e)}2027-01-0`],
      ...[letra(0x662, 0x660, 0x662, 0x667) + '-01-01', letra(0x1f384).repeat(5), 'a'.repeat(3000)],
    ];
    await rechazadas(
      malas.flatMap((f) => [buscar(f, dia(12)), buscar(dia(10), f), buscar(f, f)]),
      FECHAS,
    );
  });

  it('al revés, cero noches, más de 366, pasadas o a más de dos años: 400 con su código', async () => {
    const casos: Record<string, string[]> = {
      'disponibilidad.fechas_invalidas': [
        enDias(12, 10),
        enDias(10, 10),
        enDias(10, 377),
        buscar('0000-01-01', '9999-12-31'),
        buscar('9999-12-31', '0000-01-01'),
      ],
      'disponibilidad.entrada_pasada': [
        enDias(-2, 1),
        enDias(-366, 0),
        buscar('0000-01-01', '0000-01-02'),
        buscar('0001-01-01', '0001-01-02'),
        buscar('1970-01-01', '1970-01-02'),
      ],
      'disponibilidad.muy_lejana': [enDias(731, 732), buscar('9999-12-30', '9999-12-31')],
    };
    for (const [esperado, rutas] of Object.entries(casos)) await rechazadas(rutas, [esperado]);
  });

  it('los límites exactos sí responden: ayer, 366 noches y dos años', async () => {
    const llamar = deTurno();
    for (const ruta of [enDias(-1, 0), enDias(-1, 365), enDias(730, 731), enDias(730, 1096)]) {
      sinFuga(await llamar('GET', ruta), 200, ruta);
    }
  });
});

describe('disponibilidad: forma de la consulta', () => {
  const bien = enDias();
  // Con las personas puestas: así cada una falla por lo que prueba y no porque falten.
  const [e, s] = [`entrada=${dia(10)}`, `salida=${dia(12)}&personas=1`];

  it('repetidos, anidados, de prototipo, de más o ausentes: 400', async () => {
    const consultas = [
      ...['', e, s, `${e}&personas=1`, `${e}&salida=${dia(12)}`, `${e}&${s}&personas=2`],
      ...[`${e}&${e}&${s}`, `${e}&entrada=&${s}`, `${e}&${s}&${s}`, 'entrada&salida'],
      `entrada[]=${dia(10)}&${s}`,
      `entrada[0]=${dia(10)}&${s}`,
      `entrada[$gt]=${dia(10)}&${s}`,
      `entrada[toString]=x&${s}`,
      `entrada[__proto__][x]=1&${s}`,
      `Entrada=${dia(10)}&${s}`,
      `entrada%00=${dia(10)}&${s}`,
      `${e};${s}`,
      ...[
        'constructor[prototype][entrada]=x',
        'constructor=x',
        'toString=x',
        'hasOwnProperty=1',
        `sedeId=${hotelB.sedeId}`,
        `empresaId=${hotelB.empresaId}`,
        'sede_id=x',
        'tipoId=x',
        'habitacionId=x',
        'limit=1',
        'entrada[a]=1',
        '%F0%9F%8E%84=1',
        `${'a'.repeat(4000)}=1`,
        "x'%20OR%201=1--=1",
      ].map((extra) => `${e}&${s}&${extra}`),
    ];
    await rechazadas(
      consultas.map((c) => `${DISPONIBILIDAD}?${c}`),
      FECHAS,
    );
    await rechazadas([DISPONIBILIDAD, `${DISPONIBILIDAD}?${'&'.repeat(500)}`], FECHAS);
  });

  it('__proto__ en la consulta no contamina: 400 o se ignora, y lo siguiente responde igual', async () => {
    const llamar = deTurno();
    const antes = await llamar('GET', bien);
    for (const extra of ['__proto__[entrada]=x', '__proto__=x', '__proto__.salida=x']) {
      for (const base of [`${e}&${s}`, s, '']) {
        const r = await llamar('GET', `${DISPONIBILIDAD}?${base}&${extra}`);
        expect(base === `${e}&${s}` ? [200, 400] : [400], `${base} ${extra}`).toContain(r.estado);
        expect(r.texto).not.toMatch(FUGA);
        if (r.estado === 200) expect(r.json).toEqual(antes.json);
      }
    }
    expect((await llamar('GET', bien)).json).toEqual(antes.json);
  });

  it('miles de parámetros o porcentajes rotos: 4xx sin fuga', async () => {
    const llamar = deTurno();
    const muchos = Array.from({ length: 1500 }, (_, i) => `p${i}=1`).join('&');
    for (const cola of [muchos, '%', '%ZZ=1', 'entrada=%E0%A4%A', '%C0%AE=1']) {
      const r = await llamar('GET', `${bien}&${cola}`);
      expect([400, 414, 431], `${cola.slice(0, 40)} → ${r.estado}`).toContain(r.estado);
      expect(r.texto).not.toMatch(FUGA);
    }
  });

  it('una consulta de 60 KB se rechaza y la API sigue en pie', async () => {
    const llamar = deTurno();
    // Node responde 431 y corta sin leer el resto: a veces el corte llega antes que la respuesta.
    const rechazo = await llamar('GET', `${bien}&${'a'.repeat(60_000)}`).then(
      (r) => r.estado,
      (causa: NodeJS.ErrnoException) => causa.code,
    );
    expect([431, 'ECONNRESET']).toContain(rechazo);
    expect((await llamar('GET', bien)).estado).toBe(200);
  });

  it('un 400 no repite lo que se envió ni ejecuta HTML', async () => {
    const llamar = deTurno();
    for (const ruta of [
      buscar('<script>', '<img src=x>'),
      `${bien}&${encodeURIComponent('<script>alert(1)</script>')}=1`,
    ]) {
      const r = await llamar('GET', ruta);
      sinFuga(r, 400, ruta);
      expect(r.texto).not.toMatch(/script|img/);
      expect(r.cabeceras['content-type']).toMatch(/^application\/json/);
      expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
    }
  });

  it('nada cambió en la base y el registro queda limpio', async () => {
    expect((await fotoReservas()).length).toBe(1);
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(FUGA_RESERVAS);
    expect(registro).not.toMatch(/"level":(50|60)/);
  });
});
