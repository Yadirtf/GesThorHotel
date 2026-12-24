import { describe, expect, it } from 'vitest';
import { gruposEnMemoria, pedidoGrupo } from './grupos-en-memoria';
import { ANA, quien, RETIRADO, uuid } from './reservas-en-memoria';

const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);
const H = (n: number, tipo = 1, personas = 2) => ({
  reservaId: uuid(800 + n),
  tipoId: uuid(tipo),
  personas,
});

function armar() {
  const m = gruposEnMemoria();
  return {
    ...m,
    crear: async (c?: Parameters<typeof pedidoGrupo>[0]) =>
      codigo(await m.vender.crear(quien, pedidoGrupo(c))),
  };
}

describe('consultar grupos', () => {
  it('lista los que no han terminado, primero el que entra antes', async () => {
    const m = armar();
    await m.crear();
    await m.crear({
      ...{ grupoId: uuid(701), entrada: '2027-01-05', salida: '2027-01-07', responsableId: null },
      habitaciones: [H(5), H(6)],
    });
    const { grupos, hayMas } = await m.consultar.vigentes(quien);
    expect(grupos).toEqual([
      expect.objectContaining({ numero: 2, responsable: null, entrada: '2027-01-05' }),
      expect.objectContaining({ numero: 1, responsable: 'Ana Pérez', habitaciones: 2 }),
    ]);
    expect(hayMas).toBe(false);
    m.estado.ahora = '2027-01-08T15:00:00Z';
    expect((await m.consultar.vigentes(quien)).grupos).toHaveLength(1);
  });

  it('con PIN, uno terminado o cancelado responde como si no existiera', async () => {
    const m = armar();
    await m.crear();
    const ver = (pin: boolean) => m.consultar.uno(quien, uuid(700), pin);
    expect(await ver(true)).toMatchObject({ ok: true, valor: { responsable: 'Ana Pérez' } });
    const [una] = m.reservas;
    m.reservas[0] = { ...una!, cancelacion: { motivo: 'huesped', penalidad: una!.total } };
    expect(await ver(true)).toMatchObject({ valor: { reservas: [{ numero: 1002 }] } });
    const completo = await ver(false);
    expect(completo).toMatchObject({ valor: { reservas: [{ numero: 1001 }, { numero: 1002 }] } });
    // El total es de lo que sigue en pie.
    expect(completo.ok && completo.valor.total.aTexto()).toBe('360000.00');
    // La que ya salió no se ve con PIN, ni sumada.
    m.reservas[0] = { ...una!, entrada: '2027-01-08' as never, salida: '2027-01-09' as never };
    m.estado.ahora = '2027-01-11T15:00:00Z';
    const conPin = await ver(true);
    expect(conPin.ok && conPin.valor.total.aTexto()).toBe('360000.00');
    m.estado.ahora = '2027-02-01T15:00:00Z';
    expect(codigo(await ver(true))).toBe('grupo.no_encontrado');
    expect(codigo(await ver(false))).toBe('ok');
  });

  it('si el responsable retira su permiso, su nombre deja de verse cuando se van', async () => {
    const m = armar();
    m.grupos.push({ grupoId: uuid(702), numero: 9, responsableId: RETIRADO, companiaId: null });
    await m.crear();
    m.reservas[0] = { ...m.reservas[0]!, grupo: m.grupos[0]! };
    const ver = async () => {
      const r = await m.consultar.uno(quien, uuid(702), false);
      return r.ok ? r.valor.responsable : null;
    };
    expect(await ver()).toBe('Luis');
    m.estado.ahora = '2027-02-01T15:00:00Z';
    expect(await ver()).toBeNull();
    expect(ANA).not.toBe(RETIRADO);
  });
});
