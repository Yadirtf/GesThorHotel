import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conHoy, movimientosDe } from './apoyo-auditoria';
import { type CompaniaPedida, conCompania, muestra, vaciarCompanias } from './apoyo-companias';
import {
  conConvenio,
  cotizarPara,
  hechosDe,
  niega,
  poner,
  puesto,
  rutaDe,
  sinFuga,
  sinTocar,
} from './apoyo-convenios';
import { dia, DISPONIBILIDAD } from './apoyo-disponibilidad';
import { registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  conPlan,
  gerentes,
  plan,
  PLANES,
  type PlanPedido,
  porTurnos,
  rutaDe as rutaPlan,
  sinTocar as sinTocarPlanes,
} from './apoyo-planes';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { TARIFAS } from './apoyo-tarifas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Convenios (#92): cuerpos hostiles, lo que no se cambia después, reintentos y lo que queda en la actividad. */
const { hotelA, hotelB } = inject('entorno');
const { sedeId } = hotelA;
const marca = registroDesde().length;
let personal: Awaited<ReturnType<typeof gerentes>>;
let alguien: () => Llamar;
let ana: Llamar;
let mia: CompaniaPedida;
let suyo: PlanPedido;
let publico: PlanPedido;

usarIpsDesde(20480);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  personal = await gerentes(4);
  alguien = porTurnos(personal);
  ana = (await recepcionistas(1))[0]!.llamar;
  mia = await conCompania(alguien(), { razonSocial: 'Turismo Contado' });
  suyo = await conConvenio(alguien(), { nombre: 'Tarifa Contada' });
  publico = await conPlan(alguien());
});
afterAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  await despedir();
});
const casi = (id: string) => [`{${id}}`, `${id} `, `urn:uuid:${id}`, id.replaceAll('-', '')];

describe('poner', () => {
  it('ids mal escritos, de otro tipo o campos de más: 400 y nada cambia', () =>
    sinTocar(async () => {
      const ids = ['', 'x', 'null', '\u0000', "' OR 1=1 --", 0, true, false, [], {}, [suyo.planId]];
      for (const planId of [...ids, { planId: suyo.planId }, ...casi(suyo.planId), undefined])
        sinFuga(await poner(alguien(), mia.companiaId, planId), 400, muestra(planId));
      const { planId } = suyo;
      for (const extra of [
        ...[{ sedeId }, { empresaId: hotelB.empresaId }, { companiaId: randomUUID() }],
        ...[{ plan_id: planId }, { convenio: true }, { constructor: {} }],
      ]) {
        const r = await alguien()('PUT', rutaDe(mia.companiaId), { planId, ...extra });
        sinFuga(r, 400, muestra(extra));
      }
    }));

  it('JSON roto, enorme o con __proto__: 4xx sin trazas', () =>
    sinTocar(async () => {
      const crudo = (texto: string) =>
        pedir('PUT', rutaDe(mia.companiaId), {
          crudo: texto,
          cabeceras: { Authorization: `Bearer ${personal[0]!.token}`, 'X-Gesthor-Sede': sedeId },
          desde: ipNueva(),
        });
      const conProto = `{"planId":"${suyo.planId}","__proto__":{"x":1}}`;
      for (const texto of ['{', 'null', '[]', '"x"', '7', '['.repeat(9000), conProto])
        sinFuga(await crudo(texto), 400, texto.slice(0, 30));
      sinFuga(await crudo(`{"planId":"${'x'.repeat(2_000_000)}"}`), 413, 'enorme');
    }));

  it('en mayúsculas es la misma empresa y el mismo plan: un solo hecho', async () => {
    const { companiaId } = await conCompania(alguien());
    await puesto(alguien(), companiaId, suyo.planId);
    const r = await poner(alguien(), companiaId.toUpperCase(), suyo.planId.toUpperCase());
    sinFuga(r, 200, 'mayúsculas');
    expect(await hechosDe(companiaId)).toHaveLength(1);
  });
});

describe('convenio de un plan', () => {
  it('raro al crear, o cambiarlo después: 400; el público y el de convenio no se convierten', () =>
    sinTocarPlanes(async () => {
      for (const convenio of [0, 1, 'true', 'false', '', null, [], {}])
        sinFuga(await alguien()('POST', PLANES, plan({ convenio })), 400, muestra(convenio));
      for (const { planId, convenio } of [
        { planId: suyo.planId, convenio: false },
        { planId: publico.planId, convenio: true },
      ]) {
        for (const c of [convenio, !convenio, null])
          sinFuga(
            await alguien()('PATCH', rutaPlan(planId), { descuento: 5, convenio: c }),
            400,
            muestra(c),
          );
        // Repetir la creación con la otra clase, o sin decirla: no es el mismo pedido.
        const previo = planId === suyo.planId ? suyo : publico;
        niega(await alguien()('POST', PLANES, { ...previo, convenio }), 409, 'plan.id_en_uso');
      }
      const callado = { ...suyo, convenio: undefined };
      niega(await alguien()('POST', PLANES, callado), 409, 'plan.id_en_uso');
      sinFuga(await alguien()('POST', PLANES, suyo), 201, 'el mismo');
      const mismoNombre = plan({ nombre: suyo.nombre.toUpperCase() });
      niegaNombre(await alguien()('POST', PLANES, mismoNombre));
    }));
  const niegaNombre = (r: Awaited<ReturnType<Llamar>>) => {
    sinFuga(r, 409, 'nombre');
    expect(r.json?.codigo).toBe('plan.nombre_en_uso');
  };

  it('las tarifas dicen cuál es de convenio, sin decir de quién', async () => {
    const r = await alguien()('GET', TARIFAS);
    sinFuga(r, 200, 'tarifas');
    const planes = r.json!.planes as { planId: string; convenio: boolean }[];
    expect(planes.find((p) => p.planId === suyo.planId)?.convenio).toBe(true);
    expect(planes.find((p) => p.planId === publico.planId)?.convenio).toBe(false);
    expect(r.texto).not.toContain(mia.companiaId);
    sinFuga(await ana('GET', TARIFAS), 403, 'recepción');
  });
});

describe('cotizar con companiaId', () => {
  it('mal escrito, vacío, repetido o con otro nombre: 400, nunca se ignora', async () => {
    for (const id of ['', 'x', 'null', '%00', "' OR 1=1 --", ...casi(mia.companiaId)])
      sinFuga(await cotizarPara(ana, id), 400, id);
    const base = `${DISPONIBILIDAD}?entrada=${dia(10)}&salida=${dia(12)}&personas=2`;
    const { companiaId } = mia;
    for (const cola of [
      `companiaId=${companiaId}&companiaId=${companiaId}`,
      ...[`companiaId[]=${companiaId}`, `companiaId[x]=${companiaId}`],
      ...[`planId=${suyo.planId}`, 'convenio=true', `compania=${companiaId}`],
    ])
      sinFuga(await ana('GET', `${base}&${cola}`), 400, cola.slice(0, 20));
  });
});

describe('lo que queda dicho', () => {
  it('el hecho lleva la empresa por su id y los nombres del plan; solo lo lee la dueña de ese hotel', async () => {
    await puesto(alguien(), mia.companiaId, suyo.planId);
    await puesto(alguien(), mia.companiaId, null);
    const [primero, segundo, ...mas] = await hechosDe(mia.companiaId);
    expect(mas).toEqual([]);
    const { companiaId } = mia;
    const suyoEs = { empresa_id: hotelA.empresaId, sede_id: sedeId };
    expect(primero).toEqual({
      ...suyoEs,
      carga: {
        ...{ companiaId, planAnteriorId: null, planId: suyo.planId },
        ...{ anterior: null, nueva: suyo.nombre },
      },
    });
    expect(segundo).toEqual({
      ...suyoEs,
      carga: {
        ...{ companiaId, planAnteriorId: suyo.planId, planId: null },
        ...{ anterior: suyo.nombre, nueva: null },
      },
    });
    const r = await (await como('dueno'))('GET', conHoy('grupo=precios'));
    sinFuga(r, 200, 'actividad');
    const suyos = movimientosDe(r).filter((m) => m.detalle.referencia === 'Turismo Contado');
    expect(suyos.map((m) => m.tipo)).toEqual(Array(2).fill('tarifas.convenio-cambiado'));
    for (const dato of [mia.nit, mia.correo]) expect(r.texto).not.toContain(String(dato));
    const deB = await (await como('dueno', 'hotelB'))('GET', conHoy('grupo=precios'));
    expect(deB.texto).not.toMatch(/Contad[oa]/);
    expect(registroDesde(marca)).not.toMatch(/convenios_|plan_id|Turismo Contado|Tarifa Contada/);
  });
});
