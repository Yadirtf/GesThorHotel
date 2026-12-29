import type { EscrituraDeLlegada } from './puertos/llegadas';

/** Alguien la usó: nadie la entrega a otro sin volver a mirarla. */
export async function dejarSucia(
  cambios: Pick<EscrituraDeLlegada, 'ensuciar' | 'registrar'>,
  habitacionId: string,
  ocurridoEn: Date,
): Promise<void> {
  const antes = await cambios.ensuciar(habitacionId);
  if (!antes) return;
  const { numero, anterior } = antes;
  await cambios.registrar({
    tipo: 'habitaciones.estado-cambiado',
    ocurridoEn,
    carga: { habitacionId, numero, anterior, nuevo: 'sucia' },
  });
}
