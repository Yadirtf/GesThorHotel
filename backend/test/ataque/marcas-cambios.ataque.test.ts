import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { tipoCon } from './apoyo-disponibilidad';
import { cambiosDe } from './apoyo-estados';
import { limpias } from './apoyo-llegadas';
import {
  CAMBIO,
  enBase,
  encargar,
  enviar,
  guardada,
  niega,
  pendiente,
  quedo,
  ver,
} from './apoyo-marcas';
import { espera, persona, sinRepartir } from './apoyo-reparto';
import { despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Qué cambio dice ver y con qué id llega (#104): ids reales de otras habitaciones, viejos, repetidos y el vigente. */
const { hotelA } = inject('entorno');
let rosa: Empleado;
let ids: readonly string[];
let usadas = 0;
const otra = (): string => ids[(usadas += 1) - 1]!;

usarIpsDesde(51200);
beforeAll(async () => {
  await restaurarHoteles();
  ids = (await tipoCon(await como('dueno'), 25)).ids;
  rosa = await persona('camarera');
  await encargar(rosa, ids);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('estados que quien limpia no decide', () => {
  it('con el cambio real de una fuera de servicio o inspeccionada tampoco la mueve', async () => {
    for (const [estado, pide] of [
      ['fuera-de-servicio', 'limpia'],
      ['fuera-de-servicio', 'sucia'],
      ['inspeccionada', 'sucia'],
    ] as const) {
      const id = otra();
      await limpias([id], estado);
      const { cambioId } = await ver(rosa.llamar, id);
      expect(cambioId).toBe((await enBase(id))?.cambio);
      await sinRepartir(async () => {
        const m = guardada(cambioId, { estado: pide });
        niega(await enviar(rosa.llamar, id, m), CAMBIO, `${estado} → ${pide}`);
      });
    }
  });

  it('limpia sobre inspeccionada se da por hecha, sin bajarla ni dejar otro cambio', async () => {
    const id = otra();
    await limpias([id], 'inspeccionada');
    await sinRepartir(async () => {
      for (const sobre of [(await ver(rosa.llamar, id)).cambioId, null, randomUUID()])
        espera(await enviar(rosa.llamar, id, guardada(sobre)), 204);
    });
  });

  it('pasar por fuera de servicio y volver a sucia mata la marca de antes', async () => {
    const id = otra();
    await limpias([id], 'sucia');
    const m = await pendiente(rosa.llamar, id);
    await limpias([id], 'fuera-de-servicio');
    await limpias([id], 'sucia');
    niega(await enviar(rosa.llamar, id, m), CAMBIO);
  });
});

describe('sobre', () => {
  it('el de otra habitación, otra sede u otro hotel, uno inventado o ninguno: no vale', async () => {
    const [id, vecina] = [otra(), otra()];
    const playa = (await tipoCon(await como('dueno', 'hotelA', hotelA.sedeSinRol), 1)).ids[0]!;
    const ajena = (await tipoCon(await como('dueno', 'hotelB'), 1)).ids[0]!;
    await limpias([id, vecina, playa, ajena], 'sucia');
    const reales = await Promise.all([vecina, playa, ajena].map(async (x) => enBase(x)));
    await sinRepartir(async () => {
      const respuestas = new Set<string>();
      for (const sobre of [...reales.map((f) => f!.cambio), randomUUID(), id, null]) {
        const r = await enviar(rosa.llamar, id, guardada(sobre));
        niega(r, CAMBIO, String(sobre));
        respuestas.add(r.texto);
      }
      // Existir en otra parte no se nota.
      expect(respuestas.size).toBe(1);
    });
  });

  it('nunca marcada: solo vale null, y solo la primera vez', async () => {
    const id = otra();
    expect(await ver(rosa.llamar, id)).toMatchObject({ estado: 'sucia', cambioId: null });
    niega(await enviar(rosa.llamar, id, guardada(randomUUID())), CAMBIO);
    expect(await enBase(id)).toBeUndefined();
    const m = guardada(null);
    espera(await enviar(rosa.llamar, id, m), 204);
    await limpias([id], 'sucia');
    niega(await enviar(rosa.llamar, id, m), CAMBIO);
    niega(await enviar(rosa.llamar, id, guardada(null)), CAMBIO);
  });

  it('en mayúsculas es el mismo, y el repetido también', async () => {
    const id = otra();
    await limpias([id], 'sucia');
    const m = await pendiente(rosa.llamar, id);
    const alta = { ...m, operacionId: m.operacionId.toUpperCase(), sobre: m.sobre!.toUpperCase() };
    for (const x of [alta, m, alta]) espera(await enviar(rosa.llamar, id, x), 204);
    expect((await enBase(id))?.cambio).toBe(m.operacionId);
    expect(await cambiosDe(id)).toHaveLength(1);
  });
});

describe('operacionId', () => {
  it('el mismo en otra habitación, u otro que ya existe, no salta el cambio visto ni toca la primera', async () => {
    const [a, b] = [otra(), otra()];
    await limpias([a, b], 'sucia');
    const m = await pendiente(rosa.llamar, a);
    espera(await enviar(rosa.llamar, a, m), 204);
    const deA = await enBase(a);
    niega(await enviar(rosa.llamar, b, m), CAMBIO);
    await quedo(b, 'sucia');
    espera(await enviar(rosa.llamar, b, { ...m, sobre: (await enBase(b))!.cambio }), 204);
    await quedo(b, 'limpia');
    expect(await enBase(a)).toEqual(deA);
  });

  it('la que ya se aplicó no revive después de otro cambio', async () => {
    const id = otra();
    await limpias([id], 'sucia');
    const m = await pendiente(rosa.llamar, id);
    espera(await enviar(rosa.llamar, id, m), 204);
    await limpias([id], 'sucia');
    for (const x of [m, guardada(m.operacionId), guardada(m.sobre)])
      niega(await enviar(rosa.llamar, id, x), CAMBIO);
    await quedo(id, 'sucia');
  });

  it('igual al cambio vigente: nunca dice que quedó como no quedó', async () => {
    for (const estado of ['sucia', 'fuera-de-servicio']) {
      const id = otra();
      await limpias([id], estado);
      const vigente = (await ver(rosa.llamar, id)).cambioId;
      for (const sobre of [randomUUID(), vigente]) {
        const m = guardada(sobre, { operacionId: vigente });
        const r = await enviar(rosa.llamar, id, m);
        if (r.estado === 204) await quedo(id, 'limpia', `${estado}: 204 sin aplicar`);
        else niega(r, CAMBIO);
      }
    }
  });

  it('el mismo id con otro estado (cambió de idea y el primer envío sí llegó): no lo da por hecho', async () => {
    const id = otra();
    await limpias([id], 'sucia');
    const m = await pendiente(rosa.llamar, id);
    espera(await enviar(rosa.llamar, id, m), 204);
    const r = await enviar(rosa.llamar, id, { ...m, estado: 'sucia' });
    if (r.estado === 204) await quedo(id, 'sucia', '204 y sigue limpia');
    else niega(r, CAMBIO);
  });
});
