import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FichaHuesped } from '../../../src/modulos/huespedes/aplicacion/ficha-huesped';
import { codigo, conAna, leido, recepcion } from './hotel-con-ana';

const ANDINOS = { companiaId: randomUUID(), nit: '900373913-4', razonSocial: 'Andinos' };
const TEXTO_ANTERIOR = '2026-12-22';

/** Ana registrada, una empresa activa y otra archivada. */
async function conEmpresas() {
  const { h, id } = await conAna();
  const vieja = { ...ANDINOS, companiaId: randomUUID(), archivada: true };
  h.companias.set(ANDINOS.companiaId, { ...ANDINOS, archivada: false });
  h.companias.set(vieja.companiaId, vieja);
  const poner = (companiaId: string | null, version: number) =>
    h.asociar.ejecutar(recepcion, id, { companiaId, version });
  /** Como quien se registró antes de que el texto nombrara la empresa. */
  const conTextoAnterior = () => {
    const [primera] = h.decisiones.get(id)!;
    h.decisiones.set(id, [{ ...primera!, versionTexto: TEXTO_ANTERIOR }]);
  };
  return { h, id, poner, vieja, conTextoAnterior };
}

describe('la empresa del huésped', () => {
  it('se pone y se quita; repetir no deja otro hecho ni cambia la versión', async () => {
    const { h, id, poner } = await conEmpresas();
    for (let i = 0; i < 2; i += 1) {
      expect(await poner(ANDINOS.companiaId, 1)).toMatchObject({
        valor: { companiaId: ANDINOS.companiaId, version: 2 },
      });
    }
    expect(await poner(null, 2)).toMatchObject({ valor: { companiaId: null, version: 3 } });
    expect(h.eventos.slice(-2)).toMatchObject(
      [2, 3].map((version) => ({
        tipo: 'huespedes.huesped-actualizado',
        carga: { huespedId: id, version, campos: ['compania'] },
      })),
    );
    // Qué persona viene por qué empresa no sale en los eventos.
    expect(JSON.stringify(h.eventos)).not.toContain(ANDINOS.companiaId);
  });

  it('rechaza una ajena, una archivada, una ficha que otro cambió y un huésped que no existe', async () => {
    const { h, poner, vieja } = await conEmpresas();
    expect(codigo(await poner(randomUUID(), 1))).toBe('huesped.compania_no_encontrada');
    expect(codigo(await poner(vieja.companiaId, 1))).toBe('huesped.compania_archivada');
    expect(codigo(await poner(ANDINOS.companiaId, 9))).toBe('huesped.version_vieja');
    const nadie = { companiaId: null, version: 1 };
    expect(codigo(await h.asociar.ejecutar(recepcion, randomUUID(), nadie))).toBe(
      'huesped.no_encontrado',
    );
  });

  it('quien aceptó el texto anterior debe aceptar el nuevo antes', async () => {
    const { h, id, poner, conTextoAnterior } = await conEmpresas();
    conTextoAnterior();
    expect(codigo(await poner(ANDINOS.companiaId, 1))).toBe('autorizacion.no_cubre_compania');
    const nuevo = { decision: 'otorgada', previa: 1, ...leido() } as const;
    expect(await h.autorizacion.ejecutar(recepcion, id, nuevo)).toMatchObject({
      valor: { autorizacion: { numero: 2, decision: 'otorgada' }, version: 1 },
    });
    expect(codigo(await poner(ANDINOS.companiaId, 1))).toBe('ok');
  });

  it('al retirar la autorización se oculta, pero se puede quitar; al volver a darla, reaparece', async () => {
    const { h, id, poner } = await conEmpresas();
    await poner(ANDINOS.companiaId, 1);
    const retirar = { decision: 'revocada', canal: 'presencial' } as const;
    expect(await h.autorizacion.ejecutar(recepcion, id, retirar)).toMatchObject({
      valor: { companiaId: null },
    });
    expect(codigo(await poner(ANDINOS.companiaId, 2))).toBe('huesped.sin_autorizacion');
    const volver = { decision: 'otorgada', previa: 2, ...leido() } as const;
    expect(await h.autorizacion.ejecutar(recepcion, id, volver)).toMatchObject({
      valor: { companiaId: ANDINOS.companiaId },
    });
    await h.autorizacion.ejecutar(recepcion, id, retirar);
    expect(codigo(await poner(null, 2))).toBe('ok');
    expect(h.perfiles.get(id)).toMatchObject({ companiaId: null, version: 3 });
  });

  it('con un texto que no la nombra no se muestra, aunque esté guardada', async () => {
    const { h, id, poner, conTextoAnterior } = await conEmpresas();
    await poner(ANDINOS.companiaId, 1);
    conTextoAnterior();
    expect(await h.buscar.consultar(recepcion, id)).toMatchObject({ valor: { companiaId: null } });
    expect(codigo(await poner(null, 2))).toBe('ok');
  });

  it('corregir otros datos no la toca', async () => {
    const { h, id, poner } = await conEmpresas();
    await poner(ANDINOS.companiaId, 1);
    expect(await h.editar.ejecutar(recepcion, id, { version: 2, nombres: 'Eva' })).toMatchObject({
      valor: { nombres: 'Eva', companiaId: ANDINOS.companiaId, version: 3 },
    });
  });

  it('la ficha lleva su nombre y si está archivada; sin empresa no va a buscarla', async () => {
    const { h, id, poner } = await conEmpresas();
    const leidas: string[] = [];
    const ficha = new FichaHuesped((_, companiaId) => {
      leidas.push(companiaId);
      return Promise.resolve(h.companias.get(companiaId) ?? null);
    });
    const verla = async () => {
      const vista = await h.buscar.consultar(recepcion, id);
      if (!vista.ok) throw new Error('sin ficha');
      return (await ficha.completar(recepcion, vista.valor)).compania;
    };
    expect(await verla()).toBeNull();
    expect(leidas).toEqual([]);
    await poner(ANDINOS.companiaId, 1);
    h.companias.set(ANDINOS.companiaId, { ...ANDINOS, archivada: true });
    expect(await verla()).toEqual({ ...ANDINOS, archivada: true });
  });
});
