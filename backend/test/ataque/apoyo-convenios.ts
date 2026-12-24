import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { sinFuga as sinFugaCompanias } from './apoyo-companias';
import { dia, DISPONIBILIDAD } from './apoyo-disponibilidad';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conPlan, sinFuga as sinFugaPlanes } from './apoyo-planes';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a las tarifas de convenio (#92, entrega 3b): ponerlas, cotizar con ellas y lo guardado. */
export const CONVENIOS = '/api/v1/convenios';
/** Lo que valen dos noches de $ 120.000 con el 10 % de `conConvenio`. */
export const CON_DESCUENTO = '216000.00';
const FUGA_CONVENIOS = /convenios_(pkey|sede|compania|plan|por_plan)|en_sede_activa|excluded\b/;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaCompanias(r, estado, muestra);
  sinFugaPlanes(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_CONVENIOS);
}

/** Rechazo con ese código, sin nada más que código y mensaje. */
export function niega(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
  expect(Object.keys(r.json!).sort(), muestra).toEqual(['codigo', 'estado', 'mensaje']);
}

export const rutaDe = (companiaId: string): string => `${CONVENIOS}/${companiaId}`;
/** Un plan que solo se ofrece por convenio, con 10 % de descuento. */
export const conConvenio = (llamar: Llamar, cambios: Record<string, unknown> = {}) =>
  conPlan(llamar, {
    ...{ nombre: `Convenio ${randomUUID().slice(0, 8)}`, suplemento: null, convenio: true },
    ...cambios,
  });
export const poner = (llamar: Llamar, companiaId: string, planId: unknown): Promise<Respuesta> =>
  llamar('PUT', rutaDe(companiaId), { planId });
/** Lo pone (falla la prueba si no da 200). */
export async function puesto(llamar: Llamar, companiaId: string, planId: string | null) {
  const r = await poner(llamar, companiaId, planId);
  sinFuga(r, 200, 'poner convenio');
  expect((r.json!.plan as { planId: string } | null)?.planId ?? null).toBe(planId);
}

export const cotizarPara = (llamar: Llamar, companiaId?: string): Promise<Respuesta> =>
  llamar(
    'GET',
    `${DISPONIBILIDAD}?${new URLSearchParams({
      ...{ entrada: dia(10), salida: dia(12), personas: '2' },
      ...(companiaId === undefined ? {} : { companiaId }),
    }).toString()}`,
  );
/** Los planes que ofrece la cotización (falla la prueba si no da 200). */
export async function ofrecidos(llamar: Llamar, companiaId?: string): Promise<string[]> {
  const r = await cotizarPara(llamar, companiaId);
  sinFuga(r, 200, 'cotizar');
  return (r.json!.planes as { planId: string }[]).map((p) => p.planId).sort();
}

const ambos = () => [inject('entorno').hotelA.empresaId, inject('entorno').hotelB.empresaId];
export const conveniosEnBase = () =>
  consultar<{ sede_id: string; compania_id: string; plan_id: string }>(
    `SELECT * FROM convenios WHERE empresa_id = ANY($1) ORDER BY empresa_id, sede_id, compania_id`,
    [ambos()],
  );
export const planDe = async (companiaId: string): Promise<string[]> =>
  (await conveniosEnBase()).filter((c) => c.compania_id === companiaId).map((c) => c.plan_id);
/** Los cambios de convenio de una empresa, en orden, con su carga. */
export const hechosDe = (companiaId: string) =>
  consultar<{ empresa_id: string; sede_id: string; carga: Record<string, unknown> }>(
    `SELECT empresa_id, sede_id, carga FROM plataforma.outbox
      WHERE tipo = 'tarifas.convenio-cambiado' AND carga->>'companiaId' = $1 ORDER BY ocurrido_en`,
    [companiaId],
  );

/** Nada de lo que intente `trabajo` puede cambiar un convenio ni dejar un hecho. */
export async function sinTocar(trabajo: () => Promise<void>): Promise<void> {
  const foto = async () => [
    await conveniosEnBase(),
    await consultar(
      "SELECT id FROM plataforma.outbox WHERE tipo = 'tarifas.convenio-cambiado'",
      [],
    ),
  ];
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}
