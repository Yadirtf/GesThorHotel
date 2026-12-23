import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import {
  con,
  DISPOSITIVOS,
  entrarCon,
  envejecer,
  type Marcado,
  marcado,
  sidDe,
  type Sesion,
} from './apoyo-dispositivos';
import { TABLERO } from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import {
  cambio,
  dar,
  darRol,
  espera,
  MIAS,
  marcarTarea,
  misTareas,
  persona,
  REPARTO,
  repartir,
  sinRepartir,
} from './apoyo-reparto';
import { conToken, despedir } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { conCookie, usarIpsDesde } from './cliente';

/** Las tareas en una tableta que comparten varias camareras (#89, ADR-0012): cada una lo suyo, y mirar no la deja abierta. */
const { hotelA } = inject('entorno');
const personas: Persona[] = [];
let tableta: Marcado;
let duena: Sesion;
let llaves: Llamar;
let rosa: Persona;
let luz: Persona;
let tipo: TipoSembrado;

usarIpsDesde(82);
beforeAll(async () => {
  await limpiarPines();
  await restaurarHoteles();
  duena = await entrarCon(hotelA);
  tableta = await marcado(duena.token);
  for (let i = 0; i < 2; i += 1) {
    const p = await personaConPin();
    await darRol(p.miembroId, 'camarera');
    personas.push(p);
  }
  [rosa, luz] = personas as [Persona, Persona];
  tipo = await tipoCon(await como('dueno'), 3);
  llaves = (await persona('ama-de-llaves')).llamar;
  await dar(llaves, tipo.ids[0]!, rosa.miembroId);
  await dar(llaves, tipo.ids[1]!, luz.miembroId);
});
afterAll(async () => {
  await limpiarPines();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = ANY($1)', [
    personas.map((p) => p.miembroId),
  ]);
  await despedir();
  await restaurarHoteles();
});
const enSede = (s: Sesion, sede = hotelA.sedeId) => conToken(s.token, sede);
const galleta = (s: Sesion) => conCookie(s.refresh).Cookie!;

describe('dos camareras en una tableta', () => {
  it('cada una ve y marca solo lo suyo, y el relevo mata la sesión anterior', async () => {
    const primera = await abrirConPin(tableta.cookie, rosa);
    expect(await misTareas(enSede(primera))).toEqual([tipo.ids[0]]);
    espera(await marcarTarea(enSede(primera), tipo.ids[1]!), 404, 'limpieza.tarea_no_encontrada');
    const segunda = await abrirConPin(tableta.cookie, luz, galleta(primera));
    expect(await misTareas(enSede(segunda))).toEqual([tipo.ids[1]]);
    await sinRepartir(async () => {
      espera(await marcarTarea(enSede(primera), tipo.ids[0]!), 401);
      espera(await enSede(primera)('GET', MIAS), 401);
      espera(await marcarTarea(enSede(segunda), tipo.ids[0]!), 404, 'limpieza.tarea_no_encontrada');
    });
  });

  it('la etiqueta de la respuesta de una no sirve para ver la de la otra', async () => {
    const a = await abrirConPin(tableta.cookie, rosa);
    const deRosa = await con(a.token, 'GET', MIAS);
    const b = await abrirConPin(tableta.cookie, luz, galleta(a));
    const deLuz = await con(b.token, 'GET', MIAS);
    expect(deRosa.cabeceras.etag).toBeDefined();
    expect(deLuz.cabeceras.etag).not.toBe(deRosa.cabeceras.etag);
  });

  it('con PIN sigue sin abrir el tablero, el reparto ni reservas, ni otra sede', async () => {
    const s = await abrirConPin(tableta.cookie, rosa);
    for (const ruta of [
      TABLERO,
      REPARTO,
      '/api/v1/calendario',
      '/api/v1/reservas',
      '/api/v1/equipo',
    ])
      expect((await enSede(s)('GET', ruta)).estado, ruta).toBe(403);
    expect((await repartir(enSede(s), [cambio(tipo.ids[2], rosa.miembroId)])).estado).toBe(403);
    expect((await enSede(s, hotelA.sedeSinRol)('GET', MIAS)).estado).toBe(403);
  });
});

describe('la sesión de la tableta', () => {
  const haceCuanto = async (s: Sesion): Promise<number> =>
    (
      await consultar<{ hace: number }>(
        'SELECT extract(epoch FROM now() - activa_en)::int AS hace FROM plataforma.sesiones WHERE id = $1',
        [sidDe(s.token)],
      )
    )[0]!.hace;

  it('mirar no la alarga (tampoco el reparto); marcar sí; vencida no marca', async () => {
    const s = await abrirConPin(tableta.cookie, rosa);
    await envejecer(s.token, 14);
    for (let i = 0; i < 5; i += 1) await misTareas(enSede(s));
    await enSede(s)('GET', REPARTO);
    expect(await haceCuanto(s)).toBeGreaterThanOrEqual(14 * 60);
    espera(await marcarTarea(enSede(s), tipo.ids[0]!), 204);
    expect(await haceCuanto(s)).toBeLessThan(30);
    await envejecer(s.token, 16.1);
    await sinRepartir(async () => {
      espera(await marcarTarea(enSede(s), tipo.ids[0]!, 'sucia', 'limpia'), 401);
      espera(await enSede(s)('GET', MIAS), 401);
    });
  });

  it('quitar el rol, dar de baja o quitar la tableta corta en el siguiente toque', async () => {
    const s = await abrirConPin(tableta.cookie, luz);
    expect(await misTareas(enSede(s))).toEqual([tipo.ids[1]]);
    await darRol(luz.miembroId, 'mantenimiento');
    expect([401, 403]).toContain((await marcarTarea(enSede(s), tipo.ids[1]!)).estado);
    await darRol(luz.miembroId, 'camarera');
    const otra = await abrirConPin(tableta.cookie, luz);
    const duenaLlama = await como('dueno');
    const baja = await duenaLlama('POST', `/api/v1/equipo/${luz.miembroId}/desactivar`);
    expect(baja.estado).toBeLessThan(300);
    expect([401, 403]).toContain((await marcarTarea(enSede(otra), tipo.ids[1]!)).estado);
    const deRosa = await abrirConPin(tableta.cookie, rosa);
    const quitar = `${DISPOSITIVOS}/${tableta.id}/revocar`;
    expect((await con(duena.token, 'POST', quitar)).estado).toBe(204);
    espera(await enSede(deRosa)('GET', MIAS), 401);
    espera(await marcarTarea(enSede(deRosa), tipo.ids[0]!, 'sucia', 'limpia'), 401);
  });
});
