import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cursor } from './apoyo-auditoria';
import { noche } from './apoyo-cierre';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import {
  cajaCerrada,
  fechas,
  FUGA_CAJAS,
  idsDe,
  lista,
  LISTA,
  niega,
  RESUMEN,
  resumen,
  RUTAS,
  SEMANA,
  sembrarMes,
} from './apoyo-informe-caja';
import { contador } from './apoyo-informes';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, enVenta } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Fechas y cursores hostiles, y el tope del informe de caja (#110). */
const { hotelA, origen } = inject('entorno');
const BUENA = '2026-01-05';
const UUID = '11111111-1111-4111-8111-111111111111';
let personal: Empleado[];
let turno = 0;
/** Rota las cuentas: cada una tiene 30 por minuto en cada ruta. */
const uno = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;

usarIpsDesde(56448);
beforeAll(async () => {
  await limpiarTraslados();
  await enVenta(await como('dueno'), 1);
  personal = [];
  for (let i = 0; i < 7; i += 1) personal.push(await contador());
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

describe('fechas', () => {
  it('imposibles, enormes o con trampa: 400 en las dos, nunca 500', async () => {
    const marca = registroDesde().length;
    for (const mala of [
      ...['2026-02-30', '2025-02-29', '2026-13-01', '0000-00-00', '2026-1-5', '-2026-01-05'],
      ...['infinity', 'today', 'epoch', 'null', 'NaN', '0', '1e9', '20260105', '2026/01/05'],
      ...['2026-01-05T00:00:00Z', '99999-12-31', '275760-09-13', '2101-01-01', '2019-12-31'],
      ...['%00', '2026-01%00-05', '2026-01-05%0A', '%EF%BC%92026-01-05', '%D9%A2026-01-05'],
      ...['%FF%FE', "'%20OR%201=1--", "2026-01-05'", '$1', 'x'.repeat(4000)],
    ])
      for (const ruta of [RESUMEN, LISTA])
        for (const par of [fechas(mala, BUENA), fechas(BUENA, mala)]) {
          const r = await uno()('GET', ruta + par);
          niega(r, 400, mala.slice(0, 40));
          expect(r.texto.length, mala.slice(0, 40)).toBeLessThan(600);
        }
    expect(registroDesde(marca)).not.toMatch(FUGA_CAJAS);
  });

  it('repetidas, en arreglo, en objeto, sin una o contaminando el prototipo: 400', async () => {
    for (const consulta of [
      ...['', `desde=${BUENA}`, `desde=&hasta=${BUENA}`],
      ...[`desde=${BUENA}&desde=${BUENA}&hasta=${BUENA}`, `desde[]=${BUENA}&hasta=${BUENA}`],
      ...[`desde[$gt]=${BUENA}&hasta=${BUENA}`, `DESDE=${BUENA}&hasta=${BUENA}`],
      ...['__proto__[x]=1', 'constructor=1', 'limite=9999', 'abiertas=1', 'estado=abiertas'].map(
        (extra) => `desde=${BUENA}&hasta=${BUENA}&${extra}`,
      ),
    ])
      for (const ruta of [RESUMEN, LISTA])
        niega(await uno()('GET', `${ruta}?${consulta}`), 400, consulta);
    // El resumen no se pagina: el cursor ahí también sobra.
    const c = cursor({ e: `${BUENA}T00:00:00.000Z`, i: UUID });
    niega(await uno()('GET', `${RESUMEN}${SEMANA}&cursor=${c}`), 400, 'cursor en el resumen');
  });

  it('31 días sí y 32 no; al revés o fuera de los límites tampoco', async () => {
    for (const [desde, hasta, codigo] of [
      ['2026-01-01', '2026-01-31', null],
      ['2020-01-01', '2020-01-01', null],
      ['2100-12-01', '2100-12-31', null],
      ['2028-02-01', '2028-03-02', null],
      ['2026-01-01', '2026-02-01', 'informes.periodo_largo'],
      ['2020-01-01', '2100-12-31', 'informes.periodo_largo'],
      ['2026-01-06', '2026-01-05', 'informes.fechas_invalidas'],
      ['2100-12-31', '2101-01-01', 'informes.fechas_invalidas'],
    ] as const) {
      const par = fechas(desde, hasta);
      if (codigo === null) {
        expect(await resumen(uno(), RESUMEN + par)).toMatchObject({ personas: [] });
        expect(await lista(uno(), LISTA + par)).toEqual({ turnos: [], siguiente: null });
      } else
        for (const ruta of [RESUMEN, LISTA]) {
          const r = await uno()('GET', ruta + par);
          niega(r, 400, par);
          expect(r.json?.codigo).toBe(codigo);
        }
    }
  });
});

describe('el cursor', () => {
  it('roto, con claves de más, con SQL, sin fecha real o enorme: 400', async () => {
    const e = `${BUENA}T00:00:00.000Z`;
    for (const c of [
      ...['', 'x', '%00', 'null', '..%2F', cursor('null'), cursor('[]'), cursor('{'), cursor('1')],
      ...[{ e }, { i: UUID }, { e, i: 'x' }, { e, i: `${UUID}'--` }, { e, i: [UUID] }].map(cursor),
      ...[
        { e, i: UUID, sede: hotelA.sedeSinRol },
        { e, i: UUID, empresa_id: 1 },
      ].map(cursor),
      ...["2026-01-05' OR 1=1--", '2026-02-30T00:00:00.000Z', '2026-01-05', 'infinity'].map((x) =>
        cursor({ e: x, i: UUID }),
      ),
      ...['0000-01-01T00:00:00.000Z', '9999-12-31T23:59:59.999Z', '2026-01-05T00:00:00Z'].map((x) =>
        cursor({ e: x, i: UUID }),
      ),
      ...[cursor({ e: 1e18, i: UUID }), cursor(`{"__proto__":{},"e":"${e}","i":"${UUID}"}`)],
      cursor({ e, i: 'a'.repeat(5000) }),
    ])
      niega(await uno()('GET', `${LISTA}${SEMANA}&cursor=${c}`), 400, c.slice(0, 60));
    const repetido = cursor({ e, i: UUID });
    const doble = `${LISTA}${SEMANA}&cursor=${repetido}&cursor=${repetido}`;
    niega(await uno()('GET', doble), 400, 'dos cursores');
  });

  it('de otra sede o inventado: sigue en la suya y dentro de las fechas, sin saltar ni repetir', async () => {
    const enPlaya = await como('dueno', 'hotelA', hotelA.sedeSinRol);
    const ajena = await cajaCerrada(enPlaya);
    await sembrarMes(hotelA.sedeId, 20, 4);
    await consultar('ANALYZE movimientos_folio, turnos_caja, arqueos_caja', []);
    const rango = fechas(noche(-2), noche(-1));
    const vistas: string[] = [];
    let siguiente: string | null = null;
    do {
      const pagina = await lista(
        uno(),
        `${LISTA}${rango}${siguiente ? `&cursor=${siguiente}` : ''}`,
      );
      vistas.push(...idsDe(pagina));
      siguiente = pagina.siguiente;
    } while (siguiente && vistas.length < 200);
    expect([vistas.length, new Set(vistas).size]).toEqual([40, 40]);
    for (const e of ['2199-12-31T23:59:59.999Z', '2025-01-01T00:00:00.000Z'])
      for (const i of [ajena, UUID, vistas[0]!.toUpperCase()]) {
        const pagina = await lista(uno(), `${LISTA}${rango}&cursor=${cursor({ e, i })}`);
        expect(idsDe(pagina)).toEqual(e.startsWith('2199') ? vistas.slice(0, 30) : []);
      }
  });
});

it('otro origen no puede leerlo', async () => {
  for (const [Origin, permitido] of [
    ...[['https://malo.test', undefined] as const, ['null', undefined] as const],
    [origen, origen],
  ] as const) {
    const cabeceras = {
      ...{ Origin, Authorization: `Bearer ${personal[1]!.token}` },
      'X-Gesthor-Sede': hotelA.sedeId,
    };
    for (const ruta of RUTAS) {
      const r = await pedir('GET', ruta, { cabeceras });
      expect(r.cabeceras['access-control-allow-origin'], ruta).toBe(permitido);
      expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
    }
  }
});

it('30 por minuto y por cuenta en cada ruta, desde cualquier red; a otra persona no la frena', async () => {
  const [ana, luz] = [await contador(), await contador()];
  const redes = Array.from({ length: 12 }, () => conToken(ana.token, hotelA.sedeId));
  let n = 0;
  for (const ruta of RUTAS) {
    const vistas: Respuesta[] = await Promise.all(
      Array.from({ length: 40 }, () => redes[(n += 1) % redes.length]!('GET', ruta)),
    );
    const { 200: buenas = 0, 404: nada = 0, 429: frenadas } = estados(vistas);
    expect([buenas + nada, frenadas], ruta).toEqual([30, 10]);
    for (const r of vistas.filter((x) => x.estado === 429)) {
      niega(r, 429, ruta);
      expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
    }
  }
  await resumen(luz.llamar);
});
