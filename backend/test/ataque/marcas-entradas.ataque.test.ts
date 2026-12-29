import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { dia, tipoCon } from './apoyo-disponibilidad';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import { limpias } from './apoyo-llegadas';
import { enBase, encargar, enviar, guardada, niega, OTRO_DIA } from './apoyo-marcas';
import { AYER, espera, FUGA_REPARTO, HOY, persona, rutaTarea, sinRepartir } from './apoyo-reparto';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos torcidos contra la marca sin señal (#104): 400 u «otro día», sin 500, sin pistas y sin guardar nada. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let rosa: Empleado;
let id: string;
let sobre: string;

usarIpsDesde(51456);
beforeAll(async () => {
  await restaurarHoteles();
  id = (await tipoCon(await como('dueno'), 1)).ids[0]!;
  await limpias([id], 'sucia');
  sobre = (await enBase(id))!.cambio;
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});
/** Otra cuenta con la habitación: marcar admite 60 por minuto. */
const nueva = async (): Promise<Empleado> => {
  rosa = await persona('camarera');
  await encargar(rosa, [id]);
  return rosa;
};
const todos400 = async (cuerpos: readonly unknown[]) => {
  const { llamar } = await nueva();
  await sinRepartir(async () => {
    for (const cuerpo of cuerpos) {
      const muestra = JSON.stringify(cuerpo).slice(0, 120);
      const r = await enviar(llamar, id, cuerpo);
      espera(r, 400, undefined, muestra);
      expect(r.texto, muestra).not.toContain(sobre);
    }
  });
};

it('el día: solo el de hoy; ayer, mañana y los extremos no se aplican', async () => {
  const { llamar } = await nueva();
  await sinRepartir(async () => {
    for (const fecha of [AYER, dia(1), dia(-365), '0001-01-01', '9999-12-31', '2024-02-29'])
      niega(await enviar(llamar, id, guardada(sobre, { fecha })), OTRO_DIA, fecha);
    // Lo mismo para una que no es suya o no existe.
    niega(await enviar(llamar, randomUUID(), guardada(null, { fecha: AYER })), OTRO_DIA);
  });
});

it('el día, mal escrito: 400', async () => {
  const fechas: unknown[] = ['', 'hoy', '2026-02-30', '2025-02-29', '+275760-09-13', `${HOY} `];
  fechas.push(`${HOY}T00:00:00Z`, `${HOY}'--`, `${HOY}\u0000`, `-${HOY}`, '９９９９-12-31');
  fechas.push([HOY], { fecha: HOY }, 0, 1e308, true, null, '1'.repeat(50_000));
  await todos400(fechas.map((fecha) => guardada(sobre, { fecha })));
});

it('los ids: ni arreglos, ni nulos, ni inyección, ni unicode', async () => {
  const malos: unknown[] = ['', 'null', 0, true, {}, [], [sobre], [[sobre]], `{${sobre}}`];
  malos.push(`${sobre} `, `${sobre}\u0000`, `${sobre}'::uuid;--`, sobre.replaceAll('-', ''));
  malos.push(`urn:uuid:${sobre}`, sobre.replace(/^./, 'ｆ'), 'a'.repeat(50_000));
  await todos400([
    ...malos.map((x) => guardada(x)),
    ...[...malos, null].map((operacionId) => guardada(sobre, { operacionId })),
  ]);
});

it('mezclar las dos formas, campos de más o de menos y otros estados', async () => {
  const bien = guardada(sobre);
  const vieja = { estado: 'limpia', estadoVisto: 'sucia' };
  const sin = (campo: string) =>
    Object.fromEntries(Object.entries(bien).filter(([c]) => c !== campo));
  await todos400([
    { ...bien, ...vieja },
    { ...vieja, operacionId: bien.operacionId },
    { ...vieja, sobre },
    { ...vieja, fecha: HOY },
    ...['estado', 'operacionId', 'sobre', 'fecha'].map(sin),
    ...['fuera-de-servicio', 'inspeccionada', 'LIMPIA', '', null, ['limpia'], 1].map((estado) => ({
      ...bien,
      estado,
    })),
    { ...bien, sedeId: hotelA.sedeSinRol },
    { ...bien, empresaId: hotelB.empresaId },
    { ...bien, miembroId: rosa.miembroId },
    { ...bien, cambioId: sobre },
    { ...bien, cambio_id: sobre },
    { ...bien, marcadaEn: '2020-01-01T00:00:00Z' },
    { ...bien, habitacionId: id },
    { ...bien, constructor: { prototype: {} } },
    [bien],
    [bien, bien],
    { marcas: [bien] },
    null,
    'limpia',
  ]);
});

describe('crudo', () => {
  it('prototipos, claves repetidas, JSON roto y enorme', async () => {
    const { token } = await nueva();
    const cabeceras = { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId };
    const mandar = (crudo: string) =>
      pedir('PUT', rutaTarea(id), { crudo, cabeceras, desde: ipNueva() });
    const bien = JSON.stringify(guardada(sobre)).slice(0, -1);
    const visto = '{"estado":"limpia","estadoVisto":"limpia"';
    await sinRepartir(async () => {
      for (const crudo of [
        bien,
        `${bien},"__proto__":{"estadoVisto":"sucia"}}`,
        `{"__proto__":${bien}}}`,
        `${visto},"__proto__":{"operacionId":"${randomUUID()}"}}`,
        `${bien},"fecha":"nada"}`,
        `${bien},"sobre":"x"}`,
        `${bien},}`,
        `${bien},"fecha":NaN}`,
        '['.repeat(20_000),
      ])
        espera(await mandar(crudo), 400, undefined, crudo.slice(0, 80));
      espera(await mandar(`${bien},"x":"${'x'.repeat(2_000_000)}"}`), 413, undefined, 'enorme');
    });
  });

  it('sin token, con el de otro hotel o en otra sede: nada', async () => {
    await nueva();
    const deB = await persona('camarera', 'hotelB');
    await sinRepartir(async () => {
      for (const [llamar, estado] of [
        [conToken('', hotelA.sedeId), 401],
        [conToken(`${rosa.token}x`, hotelA.sedeId), 401],
        [conToken(rosa.token, hotelA.sedeSinRol), 403],
        [conToken(rosa.token, hotelB.sedeId), 403],
        [conToken(deB.token, hotelA.sedeId), 403],
        [conToken(deB.token, hotelB.sedeId), 404],
      ] as const)
        espera(await enviar(llamar, id, guardada(sobre)), estado, undefined, String(estado));
    });
  });
});

it('después de todo, la marca buena sí vale y el registro no tiene SQL ni ids', async () => {
  const { llamar } = await nueva();
  espera(await enviar(llamar, id, guardada(sobre)), 204);
  const registro = registroDesde(marca);
  for (const no of [FUGA, FUGA_REPARTO, /"level":(50|60)/, new RegExp(sobre), /cambio_?id/i])
    expect(registro).not.toMatch(no);
});
