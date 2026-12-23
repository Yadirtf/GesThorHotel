import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { tipoCon, type TipoSembrado, vender } from './apoyo-disponibilidad';
import { cambiosDe, dejar, guardado } from './apoyo-estados';
import { consultar, HABITACIONES } from './apoyo-habitaciones';
import {
  asignarEnBase,
  AYER,
  cambio,
  dar,
  darRol,
  espera,
  HOY,
  hechosDe,
  inventado,
  marcarTarea,
  misTareas,
  numeroDe,
  persona,
  repartir,
  reparto,
  sinRepartir,
} from './apoyo-reparto';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** De quién es cada habitación (#89): marcar lo que no toca y repartir a quien no se puede. */
const { hotelA, hotelB } = inject('entorno');
const NO_ESTA = 'limpieza.tarea_no_encontrada';
const NADIE = 'limpieza.persona_no_disponible';
let rosa: Empleado;
let luz: Empleado;
let enPlaya: Empleado;
let enB: Empleado;
let llaves: Llamar;
let dueno: Llamar;
let playa: TipoSembrado;
let ajeno: TipoSembrado;
let id: string;

usarIpsDesde(182);
beforeAll(async () => {
  await restaurarHoteles();
  rosa = await persona('camarera');
  luz = await persona('camarera');
  enPlaya = await persona('camarera', 'hotelA', hotelA.sedeSinRol);
  enB = await persona('camarera', 'hotelB');
  llaves = (await persona('ama-de-llaves')).llamar;
  dueno = await como('dueno');
  playa = await tipoCon(await como('dueno', 'hotelA', hotelA.sedeSinRol), 1);
  ajeno = await tipoCon(await como('dueno', 'hotelB'), 1);
});
beforeEach(async () => {
  id = (await tipoCon(dueno, 1)).ids[0]!;
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('marcar lo que no es de una', () => {
  it('ajena, sin asignar, de otra sede, de otro hotel, inventada o de ayer: el mismo 404', async () => {
    const [deLuz, deAyer] = (await tipoCon(dueno, 2)).ids as [string, string];
    await dar(llaves, deLuz, luz.miembroId);
    await asignarEnBase(deAyer, rosa.miembroId, AYER);
    await asignarEnBase(playa.ids[0]!, enPlaya.miembroId);
    await asignarEnBase(ajeno.ids[0]!, enB.miembroId);
    const textos = new Set<string>();
    await sinRepartir(async () => {
      for (const otra of [deLuz, id, deAyer, playa.ids[0]!, ajeno.ids[0]!, inventado(), 'x']) {
        const r = await marcarTarea(rosa.llamar, otra);
        espera(r, 404, NO_ESTA, otra);
        textos.add(r.texto);
      }
    });
    expect(textos.size).toBe(1);
    expect(await misTareas(rosa.llamar)).toEqual([]);
    expect(await misTareas(enPlaya.llamar)).toEqual([playa.ids[0]]);
    expect(await misTareas(enB.llamar)).toEqual([ajeno.ids[0]]);
  });

  it('reasignada, quitada o desactivada deja de ser suya al instante', async () => {
    await dar(llaves, id, rosa.miembroId);
    await dar(llaves, id, luz.miembroId, rosa.miembroId);
    espera(await marcarTarea(rosa.llamar, id), 404, NO_ESTA);
    espera(await marcarTarea(luz.llamar, id.toUpperCase()), 204);
    await dar(llaves, id, null, luz.miembroId);
    espera(await marcarTarea(luz.llamar, id, 'sucia', 'limpia'), 404, NO_ESTA);
    await dar(llaves, id, luz.miembroId);
    espera(await dueno('POST', `${HABITACIONES}/${id}/desactivar`), 204);
    expect(await misTareas(luz.llamar)).not.toContain(id);
    espera(await marcarTarea(luz.llamar, id), 404, NO_ESTA);
  });

  it('no inspecciona, no saca de servicio ni pisa lo que otra persona decidió', async () => {
    await dar(llaves, id, rosa.miembroId);
    for (const [estado, visto] of [
      ['inspeccionada', 'sucia'],
      ['fuera-de-servicio', 'sucia'],
      ['limpia', 'fuera-de-servicio'],
      ['sucia', 'inspeccionada'],
    ] as const)
      espera(await marcarTarea(rosa.llamar, id, estado, visto), 400, undefined, estado);
    for (const puesto of ['inspeccionada', 'fuera-de-servicio'] as const) {
      await dejar(llaves, id, puesto, await guardado(id));
      for (const [estado, visto] of [
        ['sucia', 'limpia'],
        ['limpia', 'sucia'],
        ['limpia', 'limpia'],
      ] as const)
        espera(await marcarTarea(rosa.llamar, id, estado, visto), 409, 'limpieza.estado_cambio');
      expect(await guardado(id)).toBe(puesto);
    }
  });

  it('repetir no duplica el hecho', async () => {
    await dar(llaves, id, rosa.miembroId);
    for (let i = 0; i < 3; i += 1) espera(await marcarTarea(rosa.llamar, id), 204);
    expect(await cambiosDe(id)).toEqual([{ anterior: 'sucia', nuevo: 'limpia' }]);
  });
});

describe('a quién y qué se puede repartir', () => {
  it('dueño, inactiva, recepción, otra sede, otro hotel o inventada: no, y no se guarda nada', async () => {
    const inactiva = await persona('camarera');
    await consultar("UPDATE miembros SET estado = 'inactivo' WHERE id = $1", [inactiva.miembroId]);
    const recepcion = await persona('recepcion');
    const otra = (await tipoCon(dueno, 1)).ids[0]!;
    const visibles = JSON.stringify((await llaves('GET', '/api/v1/limpieza/reparto')).json);
    await sinRepartir(async () => {
      for (const a of [
        hotelA.miembroId,
        hotelA.administrador.miembroId,
        inactiva.miembroId,
        recepcion.miembroId,
        enPlaya.miembroId,
        enB.miembroId,
        hotelB.miembroId,
        rosa.cuentaId,
        inventado(),
      ]) {
        expect(visibles, a).not.toContain(a);
        // La primera es buena: todo o nada.
        const cambios = [cambio(otra, rosa.miembroId), cambio(id, a)];
        espera(await repartir(llaves, cambios), 409, NADIE, a);
      }
    });
  });

  it('una habitación de otra sede, de otro hotel, inactiva, inventada o fuera de servicio: no', async () => {
    const [apagada, rota] = (await tipoCon(dueno, 2)).ids as [string, string];
    espera(await dueno('POST', `${HABITACIONES}/${apagada}/desactivar`), 204);
    await dejar(llaves, rota, 'fuera-de-servicio');
    await sinRepartir(async () => {
      for (const mala of [playa.ids[0], ajeno.ids[0], apagada, inventado(), rota]) {
        const cambios = [cambio(id, rosa.miembroId), cambio(mala, rosa.miembroId)];
        espera(await repartir(llaves, cambios), 409, 'limpieza.habitacion_no_disponible', mala);
      }
    });
  });

  it('otro día o lo visto distinto: 409 sin decir quién la tiene; repetir igual no hace nada', async () => {
    await dar(llaves, id, rosa.miembroId);
    await sinRepartir(async () => {
      const ayer = await repartir(llaves, [cambio(id, luz.miembroId, rosa.miembroId)], AYER);
      espera(ayer, 409, 'limpieza.otro_dia');
      for (const visto of [null, luz.miembroId, enB.miembroId, inventado()]) {
        const r = await repartir(llaves, [cambio(id, null, visto)]);
        espera(r, 409, 'limpieza.reparto_cambio');
        expect(r.texto).not.toContain(rosa.miembroId);
      }
      espera(await repartir(llaves, [cambio(id, rosa.miembroId, luz.miembroId)]), 204);
    });
    expect(await hechosDe(await numeroDe(id))).toHaveLength(1);
  });
  it('quien pasó a otro rol se lee como nadie y pierde la tarea; donde durmió alguien se ensucia una vez', async () => {
    await vender(hotelA, id, -1, 1);
    await dejar(llaves, id, 'limpia');
    await consultar('ALTER TABLE estados_habitacion DISABLE TRIGGER anotar_cuando_se_marco', []);
    await consultar(
      "UPDATE estados_habitacion SET marcada_en = now() - interval '1 day' WHERE habitacion_id = $1",
      [id],
    );
    await consultar('ALTER TABLE estados_habitacion ENABLE TRIGGER anotar_cuando_se_marco', []);
    const temporal = await persona('camarera');
    await dar(llaves, id, temporal.miembroId);
    expect(await guardado(id)).toBe('sucia');
    espera(await marcarTarea(temporal.llamar, id), 204);
    await darRol(temporal.miembroId, 'recepcion');
    expect((await reparto(llaves))[id]).toMatchObject({ asignadaA: null, situacion: 'sigue' });
    expect((await marcarTarea(temporal.llamar, id, 'sucia', 'limpia')).estado).toBe(403);
    await dar(llaves, id, rosa.miembroId);
    expect(await guardado(id)).toBe('limpia');
    const [primero] = await hechosDe(await numeroDe(id));
    expect(primero).toMatchObject({ fecha: HOY, ensuciadas: [await numeroDe(id)] });
  });
});
