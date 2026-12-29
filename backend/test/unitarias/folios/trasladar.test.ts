import { sumarDias } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { ANDINOS, armar, fiada, OTRA } from './apoyo-trasladar';
import { uuid } from '../reservas/reservas-en-memoria';
import { HOY } from './folios-en-memoria';

/** Pasar a una empresa lo que falta (#101): todo o nada, cuando ya no puede bajar, y sin tocar el dinero recibido. */
describe('pasar lo que falta a la empresa', () => {
  it('queda en cero sin ser un pago, y el evento no dice quién se aloja', async () => {
    const m = armar();
    expect(await m.pasar(1)).toBe('0.00');
    expect(m.movimientos).toEqual([]);
    const [evento] = m.eventos;
    expect(evento).toMatchObject({ tipo: 'folios.saldo-trasladado' });
    expect(JSON.stringify(evento)).not.toContain('huesped');
    expect(m.traslados).toMatchObject([{ plazoDias: 30, anulacion: null }]);
  });

  it('repetir el pedido no lo pasa dos veces; con otros datos no', async () => {
    const m = armar();
    expect([await m.pasar(1), await m.pasar(1)]).toEqual(['0.00', '0.00']);
    expect(m.traslados).toHaveLength(1);
    expect(await m.pasar(1, 540_000n, { cuenta: 2 })).toBe('folio.id_en_uso');
    expect(await m.pasar(2, 1n)).toBe('folio.nada_por_pasar');
  });

  it('si apareció un consumo, primero hay que verlo; después pasa solo lo nuevo', async () => {
    const m = armar();
    await m.consumo(50);
    expect(await m.pasar(1)).toBe('folio.saldo_cambio');
    expect(await m.pasar(1, 545_000n)).toBe('0.00');
    await m.consumo(51, 8_000n);
    expect(await m.pasar(2, 8_000n)).toBe('0.00');
  });

  it('antes del check-in espera: todavía se puede cancelar o quitar noches', async () => {
    const manana = sumarDias(HOY, 1);
    const m = armar({ companiaId: ANDINOS, firmeDesde: manana });
    expect(await m.pasar(1)).toBe('folio.aun_puede_cambiar');
    m.estado.ahora = `${manana}T17:00:00Z`;
    expect(await m.pasar(1)).toBe('0.00');
  });

  it.each([
    ['folio.empresa_no_encontrada', null],
    ['folio.empresa_archivada', { ...fiada(), archivada: true }],
    ['folio.empresa_sin_credito', { ...fiada(), credito: null }],
    ['folio.cupo_excedido', fiada(539_999n)],
    ['folio.cupo_excedido', fiada(1_000_000n, 460_001n)],
    ['0.00', fiada(1_000_000n, 460_000n)],
  ])('%s', async (esperado, empresa) => {
    const m = armar();
    m.empresas.delete(ANDINOS);
    if (empresa) m.empresas.set(ANDINOS, empresa);
    expect(await m.pasar(1)).toBe(esperado);
  });

  it('si el huésped no deja decir cuál es, nombrar la correcta o cualquiera responde igual', async () => {
    const m = armar();
    m.loPermiten.clear();
    const nombrando = (companiaId: string) => m.pasar(1, 1n, { companiaId });
    expect(await nombrando(ANDINOS)).toBe('folio.empresa_distinta');
    expect(await nombrando(OTRA)).toBe('folio.empresa_distinta');
    expect(await m.pasar(1, 540_000n, { companiaId: null })).toBe('0.00');
    expect(await nombrando(ANDINOS)).toBe('folio.id_en_uso');
    expect(await m.pasar(1, 540_000n, { companiaId: null })).toBe('0.00');
  });

  it('la empresa es la de la reserva; si no viene por ninguna, la elige quien autoriza', async () => {
    expect(await armar().pasar(1, 540_000n, { companiaId: OTRA }, true)).toBe(
      'folio.empresa_distinta',
    );
    const m = armar({ companiaId: null });
    expect(await m.pasar(1)).toBe('folio.sin_empresa');
    expect(await m.pasar(1, 540_000n, {}, true)).toBe('0.00');
    await m.consumo(50);
    expect(await m.pasar(2, 5_000n, { companiaId: OTRA }, true)).toBe('folio.empresa_distinta');
    // Ya se sabe a quién se le cobra: lo que sigue lo pasa recepción.
    expect(await m.pasar(2, 5_000n)).toBe('0.00');
  });

  it('sin poder ver la empresa, pasa a la de la reserva; si no hay, no la adivina', async () => {
    const m = armar();
    expect(await m.pasar(1, 540_000n, { companiaId: null })).toBe('0.00');
    expect(m.traslados[0]?.companiaId).toBe(ANDINOS);
    const sinEmpresa = armar({ companiaId: null });
    expect(await sinEmpresa.pasar(1, 540_000n, { companiaId: null }, true)).toBe(
      'folio.sin_empresa',
    );
  });

  it('la reserva de otra sede no existe', async () => {
    const m = armar();
    expect(await m.pasar(1, 540_000n, { reservaId: uuid(9) })).toBe('folio.reserva_no_encontrada');
  });
});

describe('deshacerlo', () => {
  it('vuelve a faltar, una sola vez, y se puede pasar de nuevo', async () => {
    const m = armar();
    await m.pasar(1);
    expect([await m.deshacer(), await m.deshacer()]).toEqual(['540000.00', '540000.00']);
    expect(m.traslados).toHaveLength(2);
    expect(m.eventos.map((e) => e.tipo)).toEqual([
      'folios.saldo-trasladado',
      'folios.traslado-deshecho',
    ]);
    // Repetir el pedido ya deshecho no dice que quedó.
    expect(await m.pasar(1)).toBe('folio.ya_anulado');
    expect(await m.pasar(2)).toBe('0.00');
  });

  it('no se deshace lo que no existe, ni un deshecho, ni por otro motivo', async () => {
    const m = armar();
    expect(await m.deshacer()).toBe('folio.traslado_no_encontrado');
    await m.pasar(1);
    await m.deshacer();
    expect(await m.deshacer(m.traslados[1]?.id)).toBe('folio.es_anulacion');
    expect(await m.deshacer(uuid(1), 'empresa-no-acepta')).toBe('folio.ya_anulado');
  });
});
