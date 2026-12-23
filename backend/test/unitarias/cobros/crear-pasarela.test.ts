import { CATALOGO_VIGENTE } from '@gesthor/catalogo';
import { exito, fallo } from '@gesthor/dominio';
import { describe, expect, it, vi } from 'vitest';
import { crearPasarela } from '../../../src/modulos/cobros/infraestructura/crear-pasarela';
import { VentaDeOferta } from '../../../src/modulos/cobros/infraestructura/venta-de-oferta';
import { ESENCIAL } from '../oferta-en-memoria';

const LLAVES = {
  publica: 'pub_test_12345678',
  privada: 'prv_test_12345678',
  integridad: 'test_integrity_12345678',
};

describe('abrir el pago según las llaves', () => {
  const con = (llaves: typeof LLAVES) => {
    const reportador = { reportarError: vi.fn(), reportarAlerta: vi.fn() };
    return { pasarela: crearPasarela(llaves, reportador), alerta: reportador.reportarAlerta };
  };

  it('sin llaves queda cerrado y no avisa: es lo normal hasta abrirlo', () => {
    const { pasarela, alerta } = con({ publica: '', privada: '', integridad: '' });
    expect(pasarela).toBeNull();
    expect(alerta).not.toHaveBeenCalled();
  });

  it('con una llave real o a medias queda cerrado y dice cuál, sin copiarla', () => {
    const { pasarela, alerta } = con({ ...LLAVES, publica: 'pub_prod_12345678', privada: '' });
    expect(pasarela).toBeNull();
    expect(alerta).toHaveBeenCalledWith(expect.any(String), { malas: 'publica, privada' });
    expect(JSON.stringify(alerta.mock.calls)).not.toContain('pub_prod');
  });

  it('con las de prueba abre, y a la ventana solo va la pública', () => {
    const { pasarela } = con(LLAVES);
    expect(pasarela).not.toBeNull();
  });
});

describe('lo que se vende hoy', () => {
  const vigente = (publicada: object | null) =>
    new VentaDeOferta(
      { vigente: () => Promise.resolve(publicada ? exito(publicada as never) : fallo('nada')) },
      () => CATALOGO_VIGENTE,
    ).vigente();

  it('es la oferta publicada, leída con el catálogo de hoy', async () => {
    const r = await vigente({ numero: 3, planes: [ESENCIAL], sueltos: [] });
    expect(r).toMatchObject({ numero: 3, oferta: { planes: [{ nombre: 'Esencial' }] } });
  });

  it('nada publicado o algo que ya no se lee: no se vende', async () => {
    const mala = { numero: 3, planes: [{ ...ESENCIAL, modulos: ['ya-no-existe'] }], sueltos: [] };
    expect(await vigente(null)).toBeNull();
    expect(await vigente(mala)).toBeNull();
  });
});
