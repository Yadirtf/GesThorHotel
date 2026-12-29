import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { estadosParaLimpiezaPg } from '../../src/modulos/habitaciones/infraestructura/estados-para-limpieza-pg';
import { ConsultarMisTareas } from '../../src/modulos/limpieza/aplicacion/consultar-mis-tareas';
import { MarcarTarea } from '../../src/modulos/limpieza/aplicacion/marcar-tarea';
import type { MarcaGuardada } from '../../src/modulos/limpieza/dominio/decidir-marca';
import { RepositorioRepartoPg } from '../../src/modulos/limpieza/infraestructura/repositorio-reparto-pg';
import { ocupacionDelDiaPg } from '../../src/modulos/reservas/infraestructura/ocupacion-del-dia-pg';
import { adentro, pasar } from './apoyo-cambio-habitacion';
import { codigo, habitaciones } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { dia, hotel, otroEjecutor, tipoCon } from './apoyo-reservas';
import { estadoDe, pagada, salir } from './apoyo-salidas';
import { sembrarMiembro } from './rls/semillas';

/** Marcar sin señal (#104, ADR-0038) sobre la base real: qué vale cuando por fin llega. */
const reloj = { ahora: () => new Date() };
const reparto = () =>
  new RepositorioRepartoPg(otroEjecutor(), estadosParaLimpiezaPg, ocupacionDelDiaPg);
const [uno, dos] = [new MarcarTarea(reparto(), reloj), new MarcarTarea(reparto(), reloj)];
const mias = new ConsultarMisTareas(reparto(), reloj);

/** Alguien que hoy tiene esa habitación. */
async function encargada(habitacionId: string): Promise<Solicitante> {
  const cuenta = await sembrarMiembro(hotel.empresaId);
  const [m] = await filas<{ id: string }>('SELECT id FROM miembros WHERE cuenta_id = $1', [cuenta]);
  const { sedeActivaId } = hotel.centro.acceso;
  await filas(
    `INSERT INTO asignaciones_limpieza (empresa_id, sede_id, fecha, habitacion_id, miembro_id)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT ON CONSTRAINT asignaciones_limpieza_pkey DO UPDATE SET miembro_id = excluded.miembro_id`,
    [hotel.empresaId, sedeActivaId, dia(0), habitacionId, m!.id],
  );
  return { ...hotel.centro, acceso: { ...hotel.centro.acceso, miembroId: m!.id } };
}
/** Lo que ve antes de quedarse sin señal, ya convertido en su marca. */
async function verYMarcar(quien: Solicitante, id: string): Promise<MarcaGuardada> {
  const { fecha, tareas } = await mias.ejecutar(quien);
  const sobre = tareas.find((t) => t.habitacionId === id)!.cambioId;
  return { estado: 'limpia', operacionId: randomUUID(), sobre, fecha };
}
const enviar = async (quien: Solicitante, id: string, marca: MarcaGuardada, desde = uno) =>
  codigo(await desde.ejecutar(quien, id, marca));
const ensuciarla = (id: string) =>
  filas(
    `INSERT INTO estados_habitacion (empresa_id, sede_id, habitacion_id, estado) VALUES ($1, $2, $3, 'sucia')
     ON CONFLICT ON CONSTRAINT estados_habitacion_pkey DO UPDATE SET estado = 'sucia'`,
    [hotel.empresaId, hotel.centro.acceso.sedeActivaId, id],
  );
const cambioDe = async (id: string) =>
  (
    await filas<{ c: string }>(
      'SELECT cambio_id AS c FROM estados_habitacion WHERE habitacion_id = $1',
      [id],
    )
  )[0]?.c;

describe('una marca que llega tarde', () => {
  it('se aplica una sola vez, aunque llegue diez veces y por dos procesos', async () => {
    const { ids } = await tipoCon(1);
    const id = ids[0]!;
    const rosa = await encargada(id);
    const marca = await verYMarcar(rosa, id);
    expect(marca.sobre).toBeNull();
    const r = await Promise.all(
      Array.from({ length: 10 }, (_, i) => enviar(rosa, id, marca, i % 2 ? uno : dos)),
    );
    expect(new Set(r)).toEqual(new Set(['ok']));
    expect(await cambioDe(id)).toBe(marca.operacionId);
    const hechos = await filas(
      `SELECT 1 FROM plataforma.outbox WHERE tipo = 'habitaciones.estado-cambiado' AND carga ->> 'habitacionId' = $1`,
      [id],
    );
    expect(hechos).toHaveLength(1);
    // Deshacer se apoya en la primera, sin volver a leer.
    const deshacer = { ...marca, estado: 'sucia', operacionId: randomUUID() } as const;
    expect(await enviar(rosa, id, { ...deshacer, sobre: marca.operacionId })).toBe('ok');
    expect(await enviar(rosa, id, marca)).toBe('limpieza.estado_cambio');
    expect(await estadoDe(id)).toBe('sucia');
  });

  it('el check-out de una que ya estaba sucia la deja sin valor', async () => {
    const { id: reservaId, habitacionId } = await pagada();
    await ensuciarla(habitacionId);
    const rosa = await encargada(habitacionId);
    const marca = await verYMarcar(rosa, habitacionId);
    expect(await salir(reservaId)).toBe('ok');
    expect(await enviar(rosa, habitacionId, marca)).toBe('limpieza.estado_cambio');
    expect(await estadoDe(habitacionId)).toBe('sucia');
    // La vuelve a mirar y ahí sí.
    expect(await enviar(rosa, habitacionId, await verYMarcar(rosa, habitacionId))).toBe('ok');
  });

  it('pasar al huésped a otra también, si la que deja ya estaba sucia', async () => {
    const { id: reservaId, a, b } = await adentro();
    await ensuciarla(a);
    const rosa = await encargada(a);
    const marca = await verYMarcar(rosa, a);
    expect(await pasar(reservaId, b)).toBe('ok');
    expect(await enviar(rosa, a, marca)).toBe('limpieza.estado_cambio');
    expect(await estadoDe(a)).toBe('sucia');
  });

  it('al salir a la vez que llega la marca, la habitación nunca queda limpia', async () => {
    for (let i = 0; i < 4; i++) {
      const { id: reservaId, habitacionId } = await pagada();
      await ensuciarla(habitacionId);
      const rosa = await encargada(habitacionId);
      const marca = await verYMarcar(rosa, habitacionId);
      const [salida] = await Promise.all([
        salir(reservaId),
        enviar(rosa, habitacionId, marca, dos),
      ]);
      expect(salida).toBe('ok');
      expect(await estadoDe(habitacionId)).toBe('sucia');
    }
  });

  it('ni otra persona ni la de otro día la aplican, y fuera de servicio no se toca', async () => {
    const { ids } = await tipoCon(1);
    const id = ids[0]!;
    await ensuciarla(id);
    const rosa = await encargada(id);
    const marca = await verYMarcar(rosa, id);
    expect(await enviar(rosa, id, { ...marca, fecha: dia(-1) })).toBe('limpieza.tarea_de_otro_dia');
    await filas(
      "UPDATE estados_habitacion SET estado = 'fuera-de-servicio' WHERE habitacion_id = $1",
      [id],
    );
    expect(await enviar(rosa, id, await verYMarcar(rosa, id))).toBe('limpieza.estado_cambio');
    const luz = await encargada(id);
    expect(await enviar(rosa, id, marca)).toBe('limpieza.tarea_no_encontrada');
    expect(await enviar(luz, id, marca)).toBe('limpieza.estado_cambio');
    expect(await estadoDe(id)).toBe('fuera-de-servicio');
  });
});

it('volver al inventario deja sin valor lo que se marcó antes, con marca previa o sin ella', async () => {
  const { ids } = await tipoCon(2);
  await ensuciarla(ids[0]!);
  for (const id of ids) {
    const rosa = await encargada(id);
    const marca = await verYMarcar(rosa, id);
    await habitaciones.cambiarEstado(hotel.centro, id, 'inactiva');
    await habitaciones.cambiarEstado(hotel.centro, id, 'activa');
    expect(await enviar(rosa, id, marca)).toBe('limpieza.estado_cambio');
    expect(await estadoDe(id)).toBe('sucia');
  }
});

it('repetir la que sí se aplicó sale bien, aunque ya sea otro día o la tenga otra persona', async () => {
  const { ids } = await tipoCon(1);
  const id = ids[0]!;
  const rosa = await encargada(id);
  const marca = await verYMarcar(rosa, id);
  expect(await enviar(rosa, id, marca)).toBe('ok');
  await encargada(id);
  expect(await enviar(rosa, id, marca)).toBe('ok');
  const manana = new MarcarTarea(reparto(), { ahora: () => new Date(Date.now() + 86_400_000) });
  expect(await enviar(rosa, id, marca, manana)).toBe('ok');
  expect(await enviar(rosa, id, { ...marca, operacionId: randomUUID() }, manana)).toBe(
    'limpieza.tarea_de_otro_dia',
  );
});

it('todo cambio estrena id, también el de la API anterior, que no lo manda', async () => {
  const { ids } = await tipoCon(1);
  const vistos = new Set<string | undefined>();
  for (let i = 0; i < 3; i++) {
    await ensuciarla(ids[0]!);
    vistos.add(await cambioDe(ids[0]!));
  }
  expect(vistos.size).toBe(3);
});
