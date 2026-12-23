import { randomUUID } from 'node:crypto';
import { expect, inject } from 'vitest';
import { FUGA_RESERVAS } from './apoyo-disponibilidad';
import { administradoraConSesion } from './apoyo-gestion-segundo-factor';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, type Empleado } from './apoyo-reservas';
import { sinFuga as sinFugaTarifas } from './apoyo-tarifas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a los planes de precio (#79): cuerpos legítimos, personal que los define y foto de la base. */
export const PLANES = '/api/v1/planes';

/** Tabla, columnas y restricciones de 0028: ni en una respuesta ni en el registro. */
export const FUGA_PLANES =
  /planes_(pkey|nombre|de_sede|sede|suplemento|descuento|cambia)|no_reembolsable|plan_id|reservas_plan|archivar_una_vez|\b2350\d\b|\b23514\b|\b42501\b|22P0\d|\b22003\b|check constraint/;

export const plan = (cambios: Record<string, unknown> = {}) => ({
  planId: randomUUID() as string,
  nombre: `Plan ${randomUUID().slice(0, 8)}`,
  suplemento: '20000' as unknown,
  descuento: 10 as unknown,
  noReembolsable: false as unknown,
  ...cambios,
});
export type PlanPedido = ReturnType<typeof plan>;
export const rutaDe = (planId: string): string => `${PLANES}/${planId}`;
export const archivado = (planId: string): string => `${PLANES}/${planId}/archivar`;

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  sinFugaTarifas(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_PLANES);
  expect(r.texto, muestra).not.toMatch(FUGA_RESERVAS);
}

/** Administradoras nuevas de la primera sede: crear planes tiene tope por cuenta y las sembradas se comparten. */
export async function gerentes(n: number): Promise<Gerente[]> {
  const personal: Gerente[] = [];
  for (let i = 0; i < n; i += 1) {
    const { token } = (await administradoraConSesion()).sesion;
    personal.push({ token, llamar: conToken(token, inject('entorno').hotelA.sedeId) });
  }
  return personal;
}
type Gerente = Pick<Empleado, 'token' | 'llamar'>;

/** Reparte las llamadas entre las cuentas, para no tocar sus topes. */
export function porTurnos(personal: readonly Gerente[]): () => Llamar {
  let turno = 0;
  return () => personal[(turno += 1) % personal.length]!.llamar;
}

/** Crea el plan por la API (falla la prueba si no da 201) y devuelve lo que se pidió. */
export async function conPlan(llamar: Llamar, cambios: Record<string, unknown> = {}) {
  const p = plan(cambios);
  sinFuga(await llamar('POST', PLANES, p), 201, 'crear plan');
  return p;
}

interface Fila {
  readonly id: string;
  readonly sede_id: string;
  readonly nombre: string;
  readonly suplemento: string | null;
  readonly descuento: number | null;
  readonly no_reembolsable: boolean;
  readonly archivado: boolean;
}
/** Los planes de los dos hoteles, como superusuario. */
export const planesEnBase = (): Promise<Fila[]> => {
  const { hotelA, hotelB } = inject('entorno');
  return consultar<Fila>('SELECT * FROM planes WHERE empresa_id = ANY($1) ORDER BY id, sede_id', [
    [hotelA.empresaId, hotelB.empresaId],
  ]);
};
export const activosDe = async (sede: string): Promise<Fila[]> =>
  (await planesEnBase()).filter((p) => p.sede_id === sede && !p.archivado);

/** Los planes y sus eventos, para comparar antes y después. */
export const fotoPlanes = async (): Promise<unknown> => [
  await planesEnBase(),
  await consultar("SELECT id FROM plataforma.outbox WHERE tipo LIKE 'tarifas.plan-%'", []).then(
    (f) => f.length,
  ),
];
export async function sinTocar(trabajo: () => Promise<void>): Promise<void> {
  const antes = await fotoPlanes();
  await trabajo();
  expect(await fotoPlanes()).toEqual(antes);
}

export const vaciarPlanes = () => consultar('UPDATE planes SET archivado = true', []);
