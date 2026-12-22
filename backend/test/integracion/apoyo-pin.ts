import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { EntrarConPin } from '../../src/modulos/identidad/aplicacion/entrar-con-pin';
import { GestionarMiPin } from '../../src/modulos/identidad/aplicacion/gestionar-mi-pin';
import { type armarSesionesPg, codigo, CONTRASENA } from './apoyo-sesiones';

export const PIN = '482915';

/** Personas con PIN y su entrada, sobre las funciones de 0024 y los roles de producción. */
export function apoyoPin(
  s: ReturnType<typeof armarSesionesPg>,
  hotelDe: () => { empresaId: string; sedeId: string },
) {
  const reloj = { ahora: () => new Date() };
  const comunes = { pines: s.repos.pines, hasheador: s.hasheador, reloj };
  const entrar = new EntrarConPin({ ...comunes, firmador: s.firmador, secretos: s.secretos });
  const mio = new GestionarMiPin(s.repos.pines, s.hasheador, s.repos.frenos, reloj);
  const sql = async <T extends Record<string, unknown>>(consulta: string, valores: unknown[]) =>
    (await s.admin.pool.query<T>(consulta, valores)).rows;

  /** Alguien de recepción en la sede, con su PIN ya creado (salvo que se pida sin él). */
  async function recepcionista(pin: string | null = PIN, rol = 'recepcion') {
    const hotel = hotelDe();
    const persona = await s.registrarPersonal(hotel.empresaId);
    const [miembro] = await sql<{ id: string }>(
      `INSERT INTO public.roles_sede (empresa_id, sede_id, miembro_id, rol)
     SELECT m.empresa_id, $2, m.id, $3 FROM public.miembros m
      WHERE m.empresa_id = $1 AND m.cuenta_id = $4 RETURNING miembro_id AS id`,
      [hotel.empresaId, hotel.sedeId, rol, persona.cuentaId],
    );
    const ctx = {
      cuentaId: persona.cuentaId,
      empresaId: hotel.empresaId,
      sesionId: randomUUID(),
    };
    if (pin !== null) expect(codigo(await mio.definir(ctx, pin, CONTRASENA))).toBe('ok');
    return { ...persona, ctx, miembroId: miembro!.id };
  }

  const conPin = (
    dispositivo: string,
    p: { miembroId: string },
    pin = PIN,
    refreshAnterior: string | null = null,
  ) =>
    entrar.ejecutar({
      dispositivo,
      miembroId: p.miembroId,
      pin,
      refreshAnterior,
      ipAproximada: '203.0.113.0/24',
      agente: 'Prueba',
    });
  async function abrir(
    dispositivo: string,
    p: { miembroId: string },
    anterior: string | null = null,
  ) {
    const r = await conPin(dispositivo, p, PIN, anterior);
    if (!r.ok) throw new Error(r.error.codigo);
    return r.valor;
  }

  return { entrar, mio, sql, recepcionista, conPin, abrir };
}
