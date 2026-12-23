import { expect, inject } from 'vitest';
import { consultar, limpio } from './apoyo-habitaciones';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a las políticas de la sede (#70): cuerpos legítimos y foto de la base. */
export const POLITICAS = '/api/v1/politicas';

/** Tabla, restricciones y evento: ni en una respuesta ni en el registro. */
export const FUGA_POLITICAS =
  /politicas_sede|politicas-definidas|dias_cancelacion|hora_(entrada|salida)|recibe_|advisory|app_sede|row-level|\b23505\b|\b23514\b|\b42501\b/;

export const DEFECTO = {
  horaEntrada: '15:00',
  horaSalida: '12:00',
  diasCancelacionGratis: null,
  recibeNinos: true,
  recibeMascotas: false,
  version: 0,
};
export const politica = (cambios: Record<string, unknown> = {}): Record<string, unknown> => ({
  ...DEFECTO,
  ...cambios,
});

/** Cuerpos válidos y distintos entre sí según `i` (hasta 240), ninguno igual a los de por defecto. */
export const distinta = (i: number, version = 0) =>
  politica({
    horaEntrada: `${14 + (i % 10)}:00`,
    horaSalida: `0${Math.floor(i / 10) % 8}:00`,
    diasCancelacionGratis: [1, 3, 7][Math.floor(i / 80) % 3],
    version,
  });

export interface Fila {
  readonly empresa_id: string;
  readonly sede_id: string;
  readonly numero: number;
}

/** Todas las versiones de los dos hoteles y cuántos eventos dejaron, como superusuario. */
export async function fotoPoliticas(): Promise<{ filas: Fila[]; eventos: number }> {
  const { hotelA, hotelB } = inject('entorno');
  const empresas = [[hotelA.empresaId, hotelB.empresaId]];
  const filas = await consultar<Fila>(
    'SELECT * FROM politicas_sede WHERE empresa_id = ANY($1) ORDER BY empresa_id, sede_id, numero',
    empresas,
  );
  const [n] = await consultar<{ n: number }>(
    `SELECT count(*)::int AS n FROM plataforma.outbox
      WHERE empresa_id = ANY($1) AND tipo = 'reservas.politicas-definidas'`,
    empresas,
  );
  return { filas, eventos: n!.n };
}

/** Los números guardados en una sede, en orden. */
export const numerosDe = async (sede: string): Promise<number[]> =>
  (await fotoPoliticas()).filas.filter((f) => f.sede_id === sede).map((f) => f.numero);

export function sinFuga(r: Respuesta, estado: number, muestra: string): void {
  limpio(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_POLITICAS);
}
