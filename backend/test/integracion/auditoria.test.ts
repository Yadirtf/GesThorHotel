import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ejecutarConContexto } from '../../src/compartido/infraestructura/observabilidad/contexto-peticion';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { registrarEventos } from '../../src/compartido/infraestructura/eventos/registrar-eventos';
import { leerPeriodo } from '../../src/modulos/auditoria/dominio/periodo';
import type { ConsultaHechos } from '../../src/modulos/auditoria/aplicacion/puertos/registro-actividad';
import { RegistroActividadPg } from '../../src/modulos/auditoria/infraestructura/registro-actividad-pg';
import { type Hotel, hotelNuevo, s, tipoNuevo, tipos } from './apoyo-habitaciones';

/** El registro de actividad sobre la base real (#67, ADR-0016). */
const registro = new RegistroActividadPg({
  ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(s.app, ctx, trabajo),
});
const dias = (desde: string, hasta: string) => {
  const periodo = leerPeriodo({ desde, hasta });
  if (!periodo.ok) throw new Error(periodo.error.codigo);
  return periodo.valor;
};
const TODO: ConsultaHechos = {
  periodo: { inicio: new Date('2020-01-01'), fin: new Date('2100-01-01') },
  usuarioId: null,
  tipos: null,
  despuesDe: null,
  cuantos: 100,
};
const leer = (h: Hotel, consulta: Partial<ConsultaHechos> = {}) =>
  registro.leer(contextoDe(h.centro), { ...TODO, ...consulta });
const anotar = (h: Hotel, instantes: readonly string[]) =>
  ejecutarEnEmpresa(s.app, contextoDe(h.centro), (tx) =>
    registrarEventos(
      tx,
      instantes.map((i) => ({
        tipo: 'tarifas.base-cambiada',
        ocurridoEn: new Date(i),
        carga: { i },
      })),
    ),
  );
const filas = async <T extends object>(consulta: string, valores: unknown[]) =>
  (await s.admin.pool.query<T>(consulta, valores)).rows;

describe('cada cambio deja su registro', () => {
  it('con quién, dónde y desde qué equipo; sin petición, el equipo queda sin decir', async () => {
    const h = await hotelNuevo();
    const nuevo = tipoNuevo();
    await ejecutarConContexto({ idPeticion: 'p', dispositivo: 'celular' }, () =>
      tipos.crear(h.centro, nuevo),
    );
    await tipos.eliminar(h.centro, nuevo.tipoId);
    const [borrado, creado] = await leer(h);
    expect(creado).toMatchObject({
      tipo: 'habitaciones.tipo-creado',
      usuarioId: h.centro.cuentaId,
      sedeId: h.centro.acceso.sedeActivaId,
      dispositivo: 'celular',
      carga: { tipoId: nuevo.tipoId },
    });
    expect(borrado).toMatchObject({ tipo: 'habitaciones.tipo-eliminado', dispositivo: null });
  });

  it('si el cambio se deshace, no queda; y repetir lo mismo no anota nada', async () => {
    const h = await hotelNuevo();
    const antes = (await leer(h)).length;
    const deshecho = ejecutarEnEmpresa(s.app, contextoDe(h.centro), async (tx) => {
      await registrarEventos(tx, [
        { tipo: 'empresas.sede-creada', ocurridoEn: new Date(), carga: {} },
      ]);
      throw new Error('se deshace');
    });
    await expect(deshecho).rejects.toThrow('se deshace');
    expect(await leer(h)).toHaveLength(antes);
    const nuevo = tipoNuevo();
    await tipos.crear(h.centro, nuevo);
    await tipos.crear(h.centro, nuevo);
    expect(await leer(h)).toHaveLength(antes + 1);
  });

  it('entrar, salir y un token robado quedan; renovar no', async () => {
    const h = await s.registrarCuenta();
    const deSesion = () =>
      filas<{ tipo: string; sede_id: string | null; usuario_id: string }>(
        `SELECT tipo, sede_id, usuario_id FROM auditoria
          WHERE empresa_id = $1 AND tipo LIKE 'identidad.sesion%' ORDER BY ocurrido_en, tipo`,
        [h.empresaId],
      );
    const [abierta] = await filas<{ id: string }>(
      `INSERT INTO plataforma.sesiones (cuenta_id, empresa_id, hash_refresh, metodo, vence_en)
       VALUES ($1, $2, sha256($3::bytea), 'pwd', now() + interval '1 day') RETURNING id`,
      [h.cuentaId, h.empresaId, randomUUID()],
    );
    await filas('UPDATE plataforma.sesiones SET usada_en = now() WHERE id = $1', [abierta!.id]);
    expect(await deSesion()).toEqual([
      { tipo: 'identidad.sesion-abierta', sede_id: null, usuario_id: h.cuentaId },
    ]);
    const cerrar = (motivo: string, cual: string) =>
      filas(
        'UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = $1 WHERE id = $2',
        [motivo, cual],
      );
    await cerrar('cierre', abierta!.id);
    expect((await deSesion()).map((f) => f.tipo)).toEqual([
      'identidad.sesion-abierta',
      'identidad.sesion-cerrada',
    ]);
    for (const motivo of ['reuso', 'baja']) {
      const [otra] = await filas<{ id: string }>(
        `INSERT INTO plataforma.sesiones (cuenta_id, empresa_id, hash_refresh, metodo, vence_en)
         VALUES ($1, $2, sha256($3::bytea), 'pwd', now() + interval '1 day') RETURNING id`,
        [h.cuentaId, h.empresaId, randomUUID()],
      );
      await cerrar(motivo, otra!.id);
    }
    const cuantas = (await deSesion()).map((f) => f.tipo.replace('identidad.sesion-', ''));
    expect(cuantas.sort()).toEqual(['abierta', 'abierta', 'abierta', 'cerrada', 'reusada']);
  });
});

describe('consultar', () => {
  it('los días van enteros en la hora de Colombia', async () => {
    const h = await hotelNuevo();
    await anotar(h, [
      '2026-03-10T04:59:59.999Z', // 9 de marzo, 23:59:59.999
      '2026-03-10T05:00:00.000Z', // 10 de marzo, 00:00
      '2026-03-11T04:59:59.999Z', // 10 de marzo, 23:59:59.999
      '2026-03-11T05:00:00.000Z', // 11 de marzo, 00:00
    ]);
    const dia = await leer(h, { periodo: dias('2026-03-10', '2026-03-10') });
    expect(dia.map((m) => m.ocurridoEn.toISOString())).toEqual([
      '2026-03-11T04:59:59.999Z',
      '2026-03-10T05:00:00.000Z',
    ]);
  });

  it('pagina sin repetir ni saltar, aunque varios caigan en el mismo milisegundo', async () => {
    const h = await hotelNuevo();
    await anotar(h, Array<string>(7).fill('2026-03-10T15:00:00.123Z'));
    const consulta = { periodo: dias('2026-03-10', '2026-03-10'), cuantos: 3 };
    const vistos: string[] = [];
    let despuesDe: ConsultaHechos['despuesDe'] = null;
    for (;;) {
      const pagina = await leer(h, { ...consulta, despuesDe });
      vistos.push(...pagina.map((m) => m.id));
      if (pagina.length < 3) break;
      despuesDe = pagina.at(-1)!;
    }
    expect(vistos).toHaveLength(7);
    expect(new Set(vistos).size).toBe(7);
  });

  it('filtra por persona y por tipo', async () => {
    const h = await hotelNuevo();
    await tipos.crear(h.centro, tipoNuevo());
    expect(await leer(h, { usuarioId: randomUUID() })).toEqual([]);
    const soloTipos = await leer(h, {
      usuarioId: h.centro.cuentaId,
      tipos: ['habitaciones.tipo-creado', 'habitaciones.creadas'],
    });
    expect(soloTipos.map((m) => m.tipo)).toEqual(['habitaciones.tipo-creado']);
  });
});

describe('la migración', () => {
  it('trae lo que ya había en la outbox, una sola vez', async () => {
    const h = await hotelNuevo();
    await tipos.crear(h.centro, tipoNuevo());
    const antes = await leer(h);
    const archivo = join(__dirname, '../../migraciones/0022_auditoria.sql');
    const pasos = readFileSync(archivo, 'utf8').split('--> statement-breakpoint');
    const cliente = await s.admin.pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query('DROP TABLE public.auditoria CASCADE');
      for (let vez = 0; vez < 2; vez++) for (const paso of pasos) await cliente.query(paso);
      const { rows } = await cliente.query<{ id: string }>(
        'SELECT id FROM auditoria WHERE empresa_id = $1 ORDER BY ocurrido_en DESC, id DESC',
        [h.empresaId],
      );
      expect(rows.map((f) => f.id)).toEqual(antes.map((m) => m.id));
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
    }
  });
});
