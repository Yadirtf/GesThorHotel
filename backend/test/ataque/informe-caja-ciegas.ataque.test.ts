import { afterAll, beforeAll, expect, it } from 'vitest';
import { administradoras, anular } from './apoyo-anular';
import { cursor } from './apoyo-auditoria';
import { cerrada, cerrar, conCaja, conteo } from './apoyo-caja';
import { noche } from './apoyo-cierre';
import { desdeHoy, pagarSinAbrir as pagar, pago, sinFuga as bien } from './apoyo-folios';
import {
  cajaCerrada,
  cuadra,
  de,
  detalle,
  type Detalle,
  idsDe,
  lista,
  LISTA,
  type Lista,
  niega,
  resumen,
  type Resumen,
  RUTAS,
  SEMANA,
  sinFuga,
  unaCaja,
} from './apoyo-informe-caja';
import { contador } from './apoyo-informes';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Sacarle al informe cuánto tiene una caja que nadie ha contado (#110, ADR-0030 punto 3), también mientras se cierra. */
const DELATA = /73000|123000|41000/;
const NADA = '0 0 0 0 0 0 0';
const BIEN = conteo({ efectivo: '123000.00', nequi: '41000.00' });
let personal: Empleado[];
let jefa: Empleado;
let tipoId: string;

usarIpsDesde(56064);
beforeAll(async () => {
  await limpiarTraslados();
  ({ tipoId } = await enVenta(await como('dueno'), 10));
  personal = await recepcionistas(6);
  jefa = (await administradoras(1))[0]!;
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

/** Con $ 73.000 en efectivo y $ 41.000 por Nequi sobre una base de $ 50.000. */
async function cobrada({ llamar }: Empleado) {
  const id = await conCaja(llamar);
  const reserva = await desdeHoy(llamar, tipoId);
  const efectivo = pago({ monto: '73000.00' });
  bien(await pagar(llamar, reserva, efectivo), 200, 'efectivo');
  const nequi = pago({ medio: 'nequi', monto: '41000.00', saldoVisto: '167000.00' });
  bien(await pagar(llamar, reserva, nequi), 200, 'nequi');
  return { id, reserva, efectivo };
}

it('abierta, solo se dice que hay una: ni con otras ya cerradas de la misma persona', async () => {
  const [bea] = personal as [Empleado];
  const vieja = await cajaCerrada(bea.llamar);
  const { id, reserva, efectivo } = await cobrada(bea);
  const ana = await contador();
  const mirar = async () => {
    for (const llamar of [ana.llamar, jefa.llamar, await como('dueno')]) {
      const [total, cajas] = [await resumen(llamar), await lista(llamar)];
      expect(total.abiertas.cuantas).toBe(1);
      expect(total.personas).toMatchObject([{ turnos: 1 }]);
      expect(idsDe(cajas)).toEqual([vieja]);
      for (const medios of [total.medios, total.personas[0]!.medios])
        for (const m of medios) expect(de(medios, m.medio)).toBe(NADA);
      niega(await llamar('GET', unaCaja(id)), 404, 'abierta');
      expect(JSON.stringify([total, cajas])).not.toMatch(DELATA);
      expect(JSON.stringify(cajas)).not.toContain(id);
    }
  };
  await mirar();
  // Un conteo fallido, una anulación o un cursor que la señala tampoco la destapan.
  bien(await cerrar(bea.llamar, id), 200, 'no cuadra');
  bien(await anular(jefa.llamar, reserva, 'pagos', efectivo.movimientoId), 200, 'anular');
  await mirar();
  for (const i of [id, 'ffffffff-ffff-4fff-bfff-ffffffffffff']) {
    const c = cursor({ e: `${noche(3)}T00:00:00.000Z`, i });
    expect(idsDe(await lista(ana.llamar, `${LISTA}${SEMANA}&cursor=${c}`))).toEqual([vieja]);
  }
  const sinEfectivo = conteo({ nequi: '41000.00' });
  expect(cerrada(await cerrar(bea.llamar, id, sinEfectivo))).toBe(true);
  expect(de((await detalle(ana.llamar, id)).medios, 'nequi')).toBe('41000 0 0 0 41000 0 0');
});

/** O todavía no está, o está completa: nunca a medias. */
function entera(i: number, r: Respuesta, id: string, muestra: string): 'antes' | 'después' {
  if (i === 2 && r.estado === 404) return (niega(r, 404, muestra), 'antes');
  sinFuga(r, 200, muestra);
  if (i === 0) {
    const mia = (r.json as unknown as Resumen).personas.filter((p) =>
      p.medios.some((m) => m.neto === '73000.00'),
    );
    if (mia.length === 0) return (expect(r.texto, muestra).not.toMatch(DELATA), 'antes');
    expect(de(mia[0]!.medios, 'nequi'), muestra).toBe('41000 0 0 0 41000 0 0');
    return 'después';
  }
  if (i === 1) {
    const fila = (r.json as unknown as Lista).turnos.find((t) => t.turno.id === id);
    if (!fila) return (expect(r.texto, muestra).not.toMatch(DELATA), 'antes');
    expect(fila.turno.cierre?.arqueo.map((a) => [a.esperado, a.anuladoDespues])).toEqual([
      ...[['123000.00', '0.00'] as const, ['0.00', '0.00'] as const],
      ...[['41000.00', '0.00'] as const, ['0.00', '0.00'] as const],
    ]);
    return 'después';
  }
  cuadra(r.json as unknown as Detalle);
  return 'después';
}

it('preguntando sin parar mientras se cierra: o no está, o está completa', async () => {
  const vistas = new Set<string>();
  for (const quien of personal.slice(1, 4)) {
    // Sin las de antes: aquí solo cuenta la que se está cerrando.
    await limpiarTraslados();
    ({ tipoId } = await enVenta(await como('dueno'), 2));
    [jefa] = (await administradoras(1)) as [Empleado];
    const { id } = await cobrada(quien);
    const mira = await contador();
    const rutas = [RUTAS[0]!, RUTAS[1]!, unaCaja(id)];
    let cerro = false;
    const preguntas = rutas.map(async (ruta, i) => {
      const rs: Respuesta[] = [];
      for (let n = 0; n < 28 && (n < 6 || !cerro); n += 1) rs.push(await mira.llamar('GET', ruta));
      return rs.map((r) => entera(i, r, id, ruta));
    });
    const r = await cerrar(quien.llamar, id, BIEN);
    expect(cerrada(r)).toBe(true);
    cerro = true;
    for (const orden of await Promise.all(preguntas)) {
      orden.forEach((o) => vistas.add(o));
      // Una vez cerrada no se desaparece.
      expect(orden.join(' ')).toMatch(/^(antes ?)*(después ?)*$/);
    }
    for (const [i, ruta] of rutas.entries())
      expect(entera(i, await mira.llamar('GET', ruta), id, ruta)).toBe('después');
  }
  expect([...vistas]).toContain('antes');
});

it('anulando pagos mientras se mira: cada respuesta cuadra consigo misma', async () => {
  const quien = personal[4]!;
  const id = await conCaja(quien.llamar);
  const pagos: [string, string][] = [];
  const reserva = await desdeHoy(quien.llamar, tipoId);
  for (let i = 0; i < 8; i += 1) {
    const p = pago({ monto: '10000.00', saldoVisto: `${240_000 - i * 10_000}.00` });
    bien(await pagar(quien.llamar, reserva, p), 200, 'pagar');
    pagos.push([reserva, p.movimientoId]);
  }
  const contado = conteo({ efectivo: '130000.00' });
  expect(cerrada(await cerrar(quien.llamar, id, contado))).toBe(true);
  const mira = await contador();
  const [vistas] = await Promise.all([
    Promise.all(Array.from({ length: 24 }, () => detalle(mira.llamar, id))),
    ...pagos.map(([r, p]) => anular(jefa.llamar, r, 'pagos', p)),
  ]);
  vistas.forEach(cuadra);
  const final = await detalle(mira.llamar, id);
  cuadra(final);
  expect(de(final.medios, 'efectivo')).toBe('80000 0 0 -80000 0 0 0');
  expect(final.anulaciones).toHaveLength(8);
});
