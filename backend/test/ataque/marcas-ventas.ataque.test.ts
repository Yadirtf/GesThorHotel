import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { limpiasDe, type Limpias, paso } from './apoyo-cambio-habitacion';
import { registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { deshacer, limpias, sinFuga } from './apoyo-llegadas';
import { CAMBIO, enBase, encargar, enviar, niega, pendiente, quedo } from './apoyo-marcas';
import { espera, persona } from './apoyo-reparto';
import { despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { quienesSalen, type QuienesSalen, salio, volver } from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** La marca que llega después de que un huésped la usó (#104): nunca deja limpia una habitación usada. */
const marca = registroDesde().length;
let recibe: Llamar;
let rosa: Empleado;
let salen: QuienesSalen;
let h: Limpias;

usarIpsDesde(51968);
beforeAll(async () => {
  await limpiarTraslados();
  const dueno = await como('dueno');
  salen = await quienesSalen(dueno, 12);
  h = await limpiasDe(dueno, 20);
  recibe = (await recepcionistas(1))[0]!.llamar;
  rosa = await persona('camarera');
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});
/** La ve sucia y la marca sin señal. */
const vieja = async (id: string) => {
  await limpias([id], 'sucia');
  await encargar(rosa, [id]);
  return pendiente(rosa.llamar, id);
};
const rechaza = async (id: string, m: unknown) => {
  niega(await enviar(rosa.llamar, id, m), CAMBIO);
  await quedo(id, 'sucia');
};
const alMirarSi = async (id: string) => {
  espera(await enviar(rosa.llamar, id, await pendiente(rosa.llamar, id)), 204);
  await quedo(id, 'limpia');
};

describe('check-out', () => {
  it('de una ya sucia: la vieja no vale; al mirar otra vez, sí', async () => {
    const { id, habitacionId } = await salen.pagada(recibe);
    const m = await vieja(habitacionId);
    await salio(recibe, id);
    await rechaza(habitacionId, m);
    await alMirarSi(habitacionId);
  });

  it('de una limpia: la que la dejó limpia no se repite encima del huésped que salió', async () => {
    const { id, habitacionId } = await salen.pagada(recibe);
    const m = await vieja(habitacionId);
    espera(await enviar(rosa.llamar, habitacionId, m), 204);
    await salio(recibe, id);
    await rechaza(habitacionId, m);
  });

  it('de una nunca marcada: null deja de valer', async () => {
    const { id, habitacionId } = await salen.pagada(recibe);
    const m = { ...(await vieja(habitacionId)), sobre: null };
    await salio(recibe, id);
    await rechaza(habitacionId, m);
  });

  it('se deshace y vuelve a salir: ni la de antes ni la del medio valen', async () => {
    const { id, habitacionId } = await salen.pagada(recibe);
    const antes = await vieja(habitacionId);
    const primera = await salio(recibe, id);
    const enMedio = await pendiente(rosa.llamar, habitacionId);
    sinFuga(await volver(recibe, id, primera), 200, 'deshacer salida');
    await salio(recibe, id);
    await rechaza(habitacionId, antes);
    await rechaza(habitacionId, enMedio);
  });

  it('de una fuera de servicio: sigue así y la marca de antes tampoco vale al reabrirla', async () => {
    const { id, habitacionId } = await salen.pagada(recibe);
    const m = await vieja(habitacionId);
    await limpias([habitacionId], 'fuera-de-servicio');
    const cerrada = await pendiente(rosa.llamar, habitacionId);
    await salio(recibe, id);
    niega(await enviar(rosa.llamar, habitacionId, cerrada), CAMBIO);
    await quedo(habitacionId, 'fuera-de-servicio');
    await limpias([habitacionId], 'sucia');
    await rechaza(habitacionId, m);
    await rechaza(habitacionId, cerrada);
  });
});

describe('deshacer la llegada', () => {
  it('porque no se quedó, estando ya sucia: la vieja no vale', async () => {
    const { id, a, llegadaId } = await h.adentro(recibe, 0, 2);
    const m = await vieja(a);
    sinFuga(await deshacer(recibe, id, llegadaId, 'no-se-quedo'), 200, 'deshacer');
    await rechaza(a, m);
    await alMirarSi(a);
  });

  it('después de aplicada la nueva y otra vez sucia: ninguna anterior vale', async () => {
    const { id, a, llegadaId } = await h.adentro(recibe, 0, 2);
    const m = await vieja(a);
    sinFuga(await deshacer(recibe, id, llegadaId, 'no-se-quedo'), 200, 'deshacer');
    const segunda = await pendiente(rosa.llamar, a);
    espera(await enviar(rosa.llamar, a, segunda), 204);
    await limpias([a], 'sucia');
    await rechaza(a, segunda);
    await rechaza(a, m);
  });
});

describe('cambio de habitación', () => {
  it('la que deja, ya sucia: la vieja no vale; la nueva no cambia', async () => {
    const { id, a } = await h.adentro(recibe);
    const b = h.libre();
    const m = await vieja(a);
    const deB = await enBase(b);
    await paso(recibe, id, b);
    await rechaza(a, m);
    expect(await enBase(b)).toEqual(deB);
    await alMirarSi(a);
  });

  it('ir y volver: cada una que deja estrena cambio', async () => {
    const { id, a } = await h.adentro(recibe, 0, 2);
    const b = h.libre();
    const mA = await vieja(a);
    await paso(recibe, id, b);
    await rechaza(a, mA);
    await alMirarSi(a);
    const mB = await vieja(b);
    await paso(recibe, id, a, { versionVista: 3 });
    await rechaza(b, mB);
  });
});

it('sin 500 ni errores en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|"estado":500/);
});
