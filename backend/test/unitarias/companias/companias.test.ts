import { describe, expect, it } from 'vitest';
import { CambiarCompania } from '../../../src/modulos/companias/aplicacion/cambiar-compania';
import { ConsultarCompanias } from '../../../src/modulos/companias/aplicacion/consultar-companias';
import {
  type CompaniaPedida,
  MAXIMO_COMPANIAS,
  RegistrarCompania,
} from '../../../src/modulos/companias/aplicacion/registrar-compania';
import { leerBusqueda } from '../../../src/modulos/companias/dominio/busqueda';
import { companiasEnMemoria, pedida, quien, reloj, uuid } from './companias-en-memoria';

const armar = (yaHay = 0) => {
  const m = companiasEnMemoria(yaHay);
  const registrar = new RegistrarCompania(m.repositorio, reloj);
  const cambiar = new CambiarCompania(m.repositorio, reloj);
  const codigo = (r: { ok: boolean; error?: { codigo: string } }) =>
    r.ok ? 'ok' : r.error?.codigo;
  return {
    ...m,
    crear: async (c?: Partial<CompaniaPedida>, puedeFiar = true) =>
      codigo(await registrar.ejecutar(quien, pedida(c), puedeFiar)),
    editar: async (
      cambios: Parameters<CambiarCompania['editar']>[2],
      puedeFiar = true,
      id = uuid(1),
    ) => codigo(await cambiar.editar(quien, id, cambios, puedeFiar)),
    archivar: async (si: boolean, id = uuid(1)) => codigo(await cambiar.archivar(quien, id, si)),
    consultar: new ConsultarCompanias(m.repositorio),
  };
};

describe('registrar una compañía (#92)', () => {
  it('guarda los datos limpios y deja el crédito en el evento, sin datos de contacto ni nombre', async () => {
    const m = armar();
    expect(await m.crear()).toBe('ok');
    expect(m.filas.get(uuid(1))).toMatchObject({ correo: 'pagos@viajes.com', version: 1 });
    const evento = JSON.parse(JSON.stringify(m.eventos)) as unknown;
    expect(evento).toMatchObject([
      {
        tipo: 'companias.compania-creada',
        carga: { companiaId: uuid(1), credito: { plazoDias: 30, cupo: '5000000.00' } },
      },
    ]);
    expect(JSON.stringify(evento)).not.toMatch(/viajes|900373913/i);
  });

  it.each([
    [{ nit: '900373913-5' }, 'compania.nit_digito'],
    [{ nit: 'NIT' }, 'compania.nit_invalido'],
    [{ razonSocial: ' ' }, 'compania.razon_social_invalida'],
    [{ correo: 'pagos' }, 'compania.correo_invalido'],
    [{ telefono: '123' }, 'compania.telefono_invalido'],
    [{ correo: null }, 'compania.sin_contacto'],
    [{ credito: { plazoDias: 0, cupo: null } }, 'compania.plazo_invalido'],
    [{ credito: { plazoDias: 91, cupo: null } }, 'compania.plazo_invalido'],
    [{ credito: { plazoDias: 1.5, cupo: null } }, 'compania.plazo_invalido'],
    [{ credito: { plazoDias: 30, cupo: '0' } }, 'compania.cupo_invalido'],
    [{ credito: { plazoDias: 30, cupo: '-5' } }, 'compania.cupo_invalido'],
    [{ credito: { plazoDias: 30, cupo: '1000.50' } }, 'compania.cupo_invalido'],
    [{ credito: { plazoDias: 30, cupo: '1000000001' } }, 'compania.cupo_invalido'],
    [{ credito: { plazoDias: 1, cupo: null } }, 'ok'],
    [{ credito: { plazoDias: 90, cupo: '1000000000' } }, 'ok'],
    [{ credito: null, correo: null, telefono: '6042345678' }, 'ok'],
  ] as const)('%j → %s', async (cambios, esperado) => {
    const m = armar();
    expect(await m.crear(cambios)).toBe(esperado);
    expect(m.filas.size).toBe(esperado === 'ok' ? 1 : 0);
  });

  it('repetir no crea otra; otro id con ese NIT o ese id con otros datos no pasan', async () => {
    const m = armar();
    await m.crear();
    expect(await m.crear({ nit: '900.373.913' })).toBe('ok');
    expect(await m.crear({ razonSocial: 'Otra' })).toBe('compania.id_en_uso');
    expect(await m.crear({ companiaId: uuid(2) })).toBe('compania.nit_en_uso');
    await m.archivar(true);
    expect(await m.crear({ companiaId: uuid(2) })).toBe('compania.nit_archivada');
    expect(m.eventos).toHaveLength(2);
  });

  it('si otra petición gana, la repetida vale y la ajena no', async () => {
    const m = armar();
    m.alCrear(() => {
      m.alCrear(() => undefined);
      m.filas.set(uuid(1), {
        companiaId: uuid(1),
        razonSocial: pedida().razonSocial,
        telefono: null,
        correo: 'pagos@viajes.com',
        credito: null,
        nit: { base: '900373913', esIgualA: () => true } as never,
        archivada: false,
        version: 1,
      });
    });
    expect(await m.crear({ credito: null })).toBe('ok');
    expect(m.eventos).toHaveLength(0);
  });

  it('tiene un tope por hotel', async () => {
    expect(await armar(MAXIMO_COMPANIAS).crear()).toBe('compania.tope_alcanzado');
    expect(await armar(MAXIMO_COMPANIAS - 1).crear()).toBe('ok');
  });
});

describe('cambiar una compañía', () => {
  it('cambia solo lo que llega, y repetirlo no es un choque', async () => {
    const m = armar();
    await m.crear();
    const credito = { plazoDias: 45, cupo: null };
    expect(await m.editar({ version: 1, credito })).toBe('ok');
    expect(await m.editar({ version: 1, credito })).toBe('ok');
    expect(await m.editar({ version: 1, telefono: '3001234567' })).toBe('compania.version_vieja');
    expect(await m.editar({ version: 2, telefono: '3001234567' })).toBe('ok');
    expect(await m.editar({ version: 3, telefono: null, correo: null })).toBe(
      'compania.sin_contacto',
    );
    expect(JSON.parse(JSON.stringify(m.eventos.slice(1)))).toMatchObject([
      {
        carga: {
          campos: ['credito'],
          anterior: { plazoDias: 30, cupo: '5000000.00' },
          nueva: credito,
        },
      },
      { carga: { campos: ['telefono'] } },
    ]);
  });

  it('archivada no se edita; se vuelve a usar, y repetir no deja otro hecho', async () => {
    const m = armar();
    await m.crear();
    for (const si of [true, true]) expect(await m.archivar(si)).toBe('ok');
    expect(await m.editar({ version: 2, razonSocial: 'Otra' })).toBe('compania.archivada');
    expect(await m.archivar(false)).toBe('ok');
    expect(m.eventos.map((e) => e.tipo.split('-')[1])).toEqual([
      'creada',
      'archivada',
      'reactivada',
    ]);
    expect(await m.archivar(true, uuid(9))).toBe('compania.no_encontrada');
    expect(await m.editar({ version: 1 }, true, uuid(9))).toBe('compania.no_encontrada');
  });

  it('fiar es del dueño: el administrador cambia lo demás, pero ni el plazo ni el tope (#101)', async () => {
    const m = armar();
    const credito = { plazoDias: 30, cupo: '9000000' };
    expect(await m.crear({}, false)).toBe('compania.credito_solo_dueno');
    expect(await m.crear({ credito: null }, false)).toBe('ok');
    expect(await m.editar({ version: 1, credito }, false)).toBe('compania.credito_solo_dueno');
    expect(await m.editar({ version: 1, credito: null, razonSocial: 'Otra' }, false)).toBe('ok');
    expect(await m.editar({ version: 2, credito })).toBe('ok');
    expect(await m.editar({ version: 3, credito: null }, false)).toBe(
      'compania.credito_solo_dueno',
    );
  });
});

describe('buscar compañías', () => {
  it.each([
    ['900.373.913-4', '900373913', ['900', '373', '913', '4']],
    ['360', '360', ['360']],
    ['Hotel 33', null, ['Hotel', '33']],
    ['  ', null, []],
    ['… ½ %', null, []],
    ['O’Neill & Cía.', null, ['O', 'Neill', 'Cía']],
  ])('«%s»', (texto, nit, palabras) => {
    expect(leerBusqueda(texto)).toEqual({ nit, palabras });
  });

  it('dice si hay archivadas y si no cupieron todas', async () => {
    const m = armar();
    for (let i = 1; i <= 52; i += 1) {
      await m.crear({ companiaId: uuid(i), nit: String(800_000_000 + i) });
    }
    await m.archivar(true);
    const activas = await m.consultar.buscar(quien, { texto: '', archivadas: false });
    expect(activas).toMatchObject({ hayMas: true, hayArchivadas: true });
    expect(activas.companias).toHaveLength(50);
    const archivadas = await m.consultar.buscar(quien, { texto: '', archivadas: true });
    expect(archivadas).toMatchObject({ hayMas: false, companias: [{ companiaId: uuid(1) }] });
    expect(await m.consultar.una(quien, uuid(1))).toMatchObject({ ok: true });
    expect(await m.consultar.una(quien, uuid(99))).toMatchObject({ ok: false });
  });
});
