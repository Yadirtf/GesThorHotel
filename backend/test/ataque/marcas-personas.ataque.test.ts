import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { RolSede } from '../../src/compartido/dominio/permisos';
import { tipoCon } from './apoyo-disponibilidad';
import { TABLERO } from './apoyo-estados';
import { limpias } from './apoyo-llegadas';
import { enBase, encargar, enviar, guardada, niega, NO_ESTA, pendiente } from './apoyo-marcas';
import {
  asignarEnBase,
  AYER,
  dar,
  darRol,
  espera,
  HOY,
  MIAS,
  persona,
  REPARTO,
  sinRepartir,
} from './apoyo-reparto';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { consultar } from './apoyo-habitaciones';
import { usarIpsDesde } from './cliente';

/** Quién envía la marca que esperaba (#104): ya no es suya, ya no trabaja ahí o tiene otro rol. Y dónde se ve el cambio. */
const { hotelA } = inject('entorno');
let ids: readonly string[];
let usadas = 0;
let llaves: Empleado;
const otra = (): string => ids[(usadas += 1) - 1]!;

const AUDITORIA_HOY = `/api/v1/auditoria?desde=${HOY}&hasta=${HOY}`;

usarIpsDesde(51712);
beforeAll(async () => {
  await restaurarHoteles();
  ids = (await tipoCon(await como('dueno'), 20)).ids;
  await limpias(ids, 'sucia');
  llaves = await persona('ama-de-llaves');
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});
async function conMarca(rol: RolSede = 'camarera') {
  const quien = await persona(rol);
  const id = otra();
  await encargar(quien, [id]);
  return { quien, id, m: await pendiente(quien.llamar, id) };
}

describe('antes de enviarla', () => {
  it('se la dan a otra persona o se la quitan: 404, ni para saber si la nueva la aplicó', async () => {
    const { quien, id, m } = await conMarca();
    const luz = await persona('camarera');
    await dar(llaves.llamar, id, luz.miembroId, quien.miembroId);
    await sinRepartir(async () => {
      niega(await enviar(quien.llamar, id, m), NO_ESTA);
      niega(await enviar(llaves.llamar, id, m), NO_ESTA);
    });
    espera(await enviar(luz.llamar, id, guardada(m.sobre)), 204);
    niega(await enviar(quien.llamar, id, m), NO_ESTA, 'ni para saber si se aplicó');
    const b = await conMarca();
    await dar(llaves.llamar, b.id, null, b.quien.miembroId);
    await sinRepartir(async () => niega(await enviar(b.quien.llamar, b.id, b.m), NO_ESTA));
  });

  it('la que tuvo ayer no se marca hoy', async () => {
    const quien = await persona('camarera');
    const id = otra();
    await asignarEnBase(id, quien.miembroId, AYER);
    const m = guardada((await enBase(id))!.cambio);
    await sinRepartir(async () => niega(await enviar(quien.llamar, id, m), NO_ESTA));
  });

  it('cambia de rol, se queda sin él o la dan de baja: 401 o 403', async () => {
    const dueno = await como('dueno');
    for (const via of ['contador', 'mantenimiento', 'sin rol', 'baja'] as const) {
      const { quien, id, m } = await conMarca();
      if (via === 'sin rol')
        await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [quien.miembroId]);
      else if (via === 'baja') {
        const r = await dueno('POST', `/api/v1/equipo/${quien.miembroId}/desactivar`);
        expect(r.estado).toBeLessThan(300);
      } else await darRol(quien.miembroId, via);
      await sinRepartir(async () => {
        const r = await enviar(quien.llamar, id, m);
        espera(r, r.estado === 401 ? 401 : 403, undefined, via);
      });
    }
  });

  it('la pasan de sede: su marca no llega ni con la sede vieja ni con la nueva', async () => {
    const { quien, id, m } = await conMarca();
    await consultar('UPDATE roles_sede SET sede_id = $2 WHERE miembro_id = $1', [
      quien.miembroId,
      hotelA.sedeSinRol,
    ]);
    await sinRepartir(async () => {
      espera(await enviar(quien.llamar, id, m), 403);
      niega(await enviar(conToken(quien.token, hotelA.sedeSinRol), id, m), NO_ESTA);
    });
  });
});

describe('dónde se ve el cambio', () => {
  it('ni en el reparto, ni en el tablero, ni en el calendario, ni en la actividad, ni en los hechos', async () => {
    const { quien, id, m } = await conMarca();
    espera(await enviar(quien.llamar, id, m), 204);
    const dueno = await como('dueno');
    for (const ruta of [
      REPARTO,
      TABLERO,
      '/api/v1/habitaciones',
      `/api/v1/calendario?desde=${HOY}`,
      AUDITORIA_HOY,
    ]) {
      const { estado, texto } = await dueno('GET', ruta);
      expect(estado, `${ruta} ${texto.slice(0, 200)}`).toBe(200);
      for (const no of [m.operacionId, m.sobre!, 'cambioId', 'cambio_id', 'operacionId'])
        expect(texto, ruta).not.toContain(no);
    }
    const hechos = await consultar(
      'SELECT 1 FROM plataforma.outbox WHERE carga::text LIKE $1 OR carga::text LIKE $2',
      [`%${m.operacionId}%`, `%${m.sobre}%`],
    );
    expect(hechos).toEqual([]);
  });

  it('en mis tareas, solo el de las propias', async () => {
    const [a, b] = [await conMarca(), await conMarca()];
    const { texto } = await a.quien.llamar('GET', MIAS);
    expect(texto).toContain(a.m.sobre);
    expect(texto).not.toContain(b.m.sobre);
    expect(texto).not.toContain(b.id);
    // Quien reparte no tiene ninguna propia: tampoco ve cambios ahí.
    const deLlaves = await llaves.llamar('GET', MIAS);
    expect(deLlaves.json?.tareas).toEqual([]);
  });
});
