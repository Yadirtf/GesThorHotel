import { describe, expect, inject, it } from 'vitest';
import { entrarComo, ipNueva, pedir } from './cliente';

/** Ataques a la autorización por rol y sede y al equipo (#61, ADR-0013). */
const { hotelA, hotelB } = inject('entorno');
const como = async (
  quien: 'dueno' | 'administrador' | 'recepcion',
  hotel: 'hotelA' | 'hotelB' = 'hotelA',
) => {
  const { token } = await entrarComo(hotel, ipNueva(), quien);
  return (metodo: string, ruta: string, sede?: string, cuerpo?: unknown) =>
    pedir(metodo, ruta, {
      cuerpo,
      cabeceras: {
        Authorization: `Bearer ${token}`,
        ...(sede ? { 'X-Gesthor-Sede': sede } : {}),
      },
    });
};
const codigo = (r: { json: Record<string, unknown> | null }) => r.json?.codigo;

describe('autorización por rol y sede', () => {
  it('recepción no ve el equipo; el administrador sí, pero solo en su sede', async () => {
    const recepcion = await como('recepcion');
    expect((await recepcion('GET', '/api/v1/equipo', hotelA.sedeId)).estado).toBe(403);
    const admin = await como('administrador');
    expect((await admin('GET', '/api/v1/equipo', hotelA.sedeId)).estado).toBe(200);
    expect((await admin('GET', '/api/v1/equipo', hotelA.sedeSinRol)).estado).toBe(403);
  });

  it('la sede de otro hotel en la cabecera: 403, sin delatar si existe', async () => {
    const dueno = await como('dueno');
    const ajena = await dueno('GET', '/api/v1/equipo', hotelB.sedeId);
    const inventada = await dueno('GET', '/api/v1/equipo', '00000000-0000-4000-8000-000000000000');
    expect([ajena.estado, inventada.estado]).toEqual([403, 403]);
    expect(ajena.json).toEqual(inventada.json);
  });

  it('IDOR: no se cambian roles, estado ni dueños de un miembro de otro hotel', async () => {
    const dueno = await como('dueno');
    const ajeno = hotelB.recepcion.miembroId;
    const intentos = [
      await dueno('PUT', `/api/v1/equipo/${ajeno}/roles`, hotelA.sedeId, { roles: [] }),
      await dueno('POST', `/api/v1/equipo/${ajeno}/desactivar`, hotelA.sedeId),
      await dueno('PUT', `/api/v1/equipo/${ajeno}/dueno`, hotelA.sedeId, { esDueno: true }),
    ];
    expect(intentos.map((r) => r.estado)).toEqual([404, 404, 404]);
    const deB = await como('recepcion', 'hotelB');
    expect((await deB('GET', '/api/v1/mi-acceso')).json).toMatchObject({
      miembroId: hotelB.recepcion.miembroId,
      sedes: [{ sedeId: hotelB.sedeId, rol: 'recepcion' }],
    });
  });

  it('el administrador no se escala: ni dueño, ni administrador, ni contador, ni a sí mismo', async () => {
    const admin = await como('administrador');
    const rec = hotelA.recepcion.miembroId;
    const mio = hotelA.administrador.miembroId;
    const sede = hotelA.sedeId;
    const casos = [
      await admin('PUT', `/api/v1/equipo/${rec}/roles`, sede, {
        roles: [{ sedeId: sede, rol: 'administrador' }],
      }),
      await admin('PUT', `/api/v1/equipo/${rec}/roles`, sede, {
        roles: [{ sedeId: sede, rol: 'contador' }],
      }),
      await admin('PUT', `/api/v1/equipo/${rec}/dueno`, sede, { esDueno: true }),
      await admin('PUT', `/api/v1/equipo/${mio}/roles`, sede, {
        roles: [{ sedeId: hotelA.sedeSinRol, rol: 'administrador' }],
      }),
      await admin('PUT', `/api/v1/equipo/${mio}/dueno`, sede, { esDueno: true }),
      await admin('POST', `/api/v1/equipo/${hotelA.miembroId}/desactivar`, sede),
    ];
    expect(casos.map((r) => r.estado)).toEqual([403, 403, 403, 403, 403, 403]);
  });

  it('asignación masiva y entradas hostiles en el cuerpo: 400, nunca 500', async () => {
    const dueno = await como('dueno');
    const rec = hotelA.recepcion.miembroId;
    const cuerpos = [
      { roles: [], empresaId: hotelB.empresaId },
      { roles: [{ sedeId: hotelA.sedeId, rol: 'recepcion', empresaId: hotelB.empresaId }] },
      { roles: [{ sedeId: "' OR 1=1 --", rol: 'recepcion' }] },
      { roles: Array.from({ length: 51 }, () => ({ sedeId: hotelA.sedeId, rol: 'recepcion' })) },
      { roles: 'todos' },
    ];
    for (const cuerpo of cuerpos) {
      const r = await dueno('PUT', `/api/v1/equipo/${rec}/roles`, hotelA.sedeId, cuerpo);
      expect(r.estado, JSON.stringify(cuerpo).slice(0, 80)).toBe(400);
    }
    const sedeAjena = await dueno('PUT', `/api/v1/equipo/${rec}/roles`, hotelA.sedeId, {
      roles: [{ sedeId: hotelB.sedeId, rol: 'recepcion' }],
    });
    expect([sedeAjena.estado, codigo(sedeAjena)]).toEqual([400, 'equipo.sede_invalida']);
  });

  it('dar de baja vale al instante: su token deja de servir y no vuelve al reactivarlo', async () => {
    const recepcion = await como('recepcion');
    expect((await recepcion('GET', '/api/v1/mi-acceso')).estado).toBe(200);
    const dueno = await como('dueno');
    const rec = hotelA.recepcion.miembroId;
    expect((await dueno('POST', `/api/v1/equipo/${rec}/desactivar`, hotelA.sedeId)).estado).toBe(
      204,
    );
    expect((await recepcion('GET', '/api/v1/mi-acceso')).estado).toBe(401);
    expect((await dueno('POST', `/api/v1/equipo/${rec}/reactivar`, hotelA.sedeId)).estado).toBe(
      204,
    );
    expect((await recepcion('GET', '/api/v1/mi-acceso')).estado).toBe(401);
  });

  it('el último dueño no se quita a sí mismo ni se da de baja', async () => {
    const dueno = await como('dueno');
    const yo = hotelA.miembroId;
    const r1 = await dueno('PUT', `/api/v1/equipo/${yo}/dueno`, hotelA.sedeId, { esDueno: false });
    const r2 = await dueno('POST', `/api/v1/equipo/${yo}/desactivar`, hotelA.sedeId);
    expect([codigo(r1), codigo(r2)]).toEqual(['equipo.a_si_mismo', 'equipo.a_si_mismo']);
  });
  it('un administrador no deshace la baja que dio un dueño', async () => {
    const dueno = await como('dueno');
    const admin = await como('administrador');
    const rec = hotelA.recepcion.miembroId;
    const ruta = (accion: string) => `/api/v1/equipo/${rec}/${accion}`;
    expect((await dueno('POST', ruta('desactivar'), hotelA.sedeId)).estado).toBe(204);
    const revive = await admin('POST', ruta('reactivar'), hotelA.sedeId);
    expect([revive.estado, codigo(revive)]).toEqual([403, 'equipo.reactivar_solo_dueno']);
    expect((await dueno('POST', ruta('reactivar'), hotelA.sedeId)).estado).toBe(204);
  });

  it('el administrador ve a los dueños sin su correo y no ve a gente de otras sedes', async () => {
    const admin = await como('administrador');
    const r = await admin('GET', '/api/v1/equipo', hotelA.sedeId);
    const miembros = (r.json?.miembros ?? []) as { esDueno: boolean; correo: string | null }[];
    expect(miembros.length).toBeGreaterThan(0);
    expect(miembros.filter((m) => m.esDueno).every((m) => m.correo === null)).toBe(true);
    expect(JSON.stringify(r.json)).not.toContain(hotelA.sedeSinRol);
  });
});
