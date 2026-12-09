import { sql } from 'drizzle-orm';
import { Dinero } from '@gesthor/dominio';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ejecutarEnEmpresa } from '../../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { registrarEventos } from '../../../src/compartido/infraestructura/eventos/registrar-eventos';
import { conectarBasePrueba } from '../base-datos-prueba';
import { conectarComoApp, contexto, IDS } from '../rls/conexion-como-app';
import { evento, leerOutbox, registrarComoEmpresa, vaciarOutbox } from './apoyo-eventos';

/** Lado de la API (gesthor_app): escribe eventos en su transacción y no puede hacer nada más. */
const admin = conectarBasePrueba();
const app = conectarComoApp();
afterAll(() => Promise.all([admin.pool.end(), app.pool.end()]));
beforeEach(() => vaciarOutbox(admin));

describe('outbox: registro de eventos desde la API', () => {
  it('guarda los eventos con empresa, sede y usuario del contexto de la transacción', async () => {
    await registrarComoEmpresa(app, IDS.empresaB, 2);
    const filas = await leerOutbox(admin);
    expect(filas).toHaveLength(2);
    for (const fila of filas) {
      expect(fila).toMatchObject({
        empresa_id: IDS.empresaB,
        sede_id: IDS.sedeB1,
        usuario_id: '99999999-9999-4999-8999-999999999999',
        version: 1,
        publicado_en: null,
        intentos_publicacion: 0,
      });
    }
  });

  it('serializa Dinero y bigint como texto exacto y guarda la versión de la carga', async () => {
    const carga = { monto: Dinero.deCentavos(12_500_050n), n: 2n ** 60n };
    await ejecutarEnEmpresa(app, contexto(IDS.empresaA, IDS.sedeA1), (tx) =>
      registrarEventos(tx, [{ ...evento('folios.cargo-registrado', carga), version: 2 }]),
    );
    expect((await leerOutbox(admin))[0]).toMatchObject({
      version: 2,
      carga: { monto: '125000.50', n: '1152921504606846976' },
    });
  });

  it('si la transacción del cambio se revierte, el evento tampoco queda', async () => {
    const revertir = ejecutarEnEmpresa(app, contexto(IDS.empresaA, IDS.sedeA1), async (tx) => {
      await registrarEventos(tx, [evento()]);
      throw new Error('el cambio de negocio falló');
    });
    await expect(revertir).rejects.toThrow('el cambio de negocio falló');
    expect(await leerOutbox(admin)).toEqual([]);
  });

  it('sin contexto de empresa el INSERT falla', async () => {
    await expect(app.db.transaction((tx) => registrarEventos(tx, [evento()]))).rejects.toThrow();
    expect(await leerOutbox(admin)).toEqual([]);
  });

  it('no deja fijar empresa, sede, usuario ni estado de publicación a mano', async () => {
    const intentar = (columna: string, valor: string) =>
      ejecutarEnEmpresa(app, contexto(IDS.empresaA, IDS.sedeA1), (tx) =>
        tx.execute(
          sql.raw(`INSERT INTO plataforma.outbox (tipo, carga, ocurrido_en, ${columna})
                   VALUES ('reservas.creada', '{}', now(), ${valor})`),
        ),
      );
    await expect(intentar('empresa_id', `'${IDS.empresaB}'`)).rejects.toMatchObject({
      cause: { code: '42501' },
    });
    for (const [columna, valor] of [
      ['sede_id', `'${IDS.sedeB1}'`],
      ['usuario_id', `'${IDS.empresaB}'`],
      ['publicado_en', 'now()'],
    ] as const) {
      await expect(intentar(columna, valor), columna).rejects.toMatchObject({
        cause: { code: '42501' },
      });
    }
  });

  it('gesthor_app no puede leer, editar ni borrar la outbox ni el registro de eventos', async () => {
    await registrarComoEmpresa(app, IDS.empresaA);
    for (const consulta of [
      'SELECT * FROM plataforma.outbox',
      'UPDATE plataforma.outbox SET ultimo_error = NULL',
      'DELETE FROM plataforma.outbox',
      'SELECT * FROM plataforma.entregas',
      "INSERT INTO plataforma.entregas (evento_id, manejador) VALUES (gen_random_uuid(), 'a.b')",
      'SELECT * FROM plataforma.intentos_evento',
    ]) {
      await expect(app.pool.query(consulta), consulta).rejects.toMatchObject({ code: '42501' });
    }
  });

  it('rechaza tipos de evento mal formados', async () => {
    const registrar = (tipo: string) =>
      ejecutarEnEmpresa(app, contexto(IDS.empresaA, IDS.sedeA1), (tx) =>
        registrarEventos(tx, [evento(tipo)]),
      );
    await expect(registrar('Reservas Creada')).rejects.toThrow();
    await expect(registrar('sinpunto')).rejects.toThrow();
  });
});
