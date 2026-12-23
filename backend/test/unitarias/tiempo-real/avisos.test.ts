import { describe, expect, it, vi } from 'vitest';
import type { AvisoCambio } from '../../../src/compartido/aplicacion/puertos/avisos';
import { crearContextoEmpresa } from '../../../src/compartido/dominio/contexto-empresa';
import type { TipoEvento } from '../../../src/compartido/dominio/tipos-evento';
import { CanalLocal } from '../../../src/compartido/infraestructura/avisos/canal-local';
import { conAvisos } from '../../../src/compartido/infraestructura/avisos/ejecutor-con-avisos';
import type { Transaccion } from '../../../src/compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../src/compartido/infraestructura/eventos/registrar-eventos';

const ID = (n: number) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
const contexto = crearContextoEmpresa({
  empresaId: ID(1),
  sedeActivaId: ID(2),
  sedesPermitidas: [ID(2), ID(3)],
  usuarioId: ID(4),
  soloLectura: false,
});
if (!contexto.ok) throw new Error('contexto');
const CONTEXTO = contexto.valor;

function armar() {
  const pasos: string[] = [];
  const canal = new CanalLocal(vi.fn());
  const avisos: AvisoCambio[] = [];
  canal.escuchar((aviso) => {
    pasos.push('aviso');
    avisos.push(aviso);
  });
  const ejecutor = conAvisos(
    {
      async ejecutar(_contexto, trabajo) {
        const tx = { execute: () => Promise.resolve() } as unknown as Transaccion;
        const resultado = await trabajo(tx);
        pasos.push('guardado');
        return resultado;
      },
    },
    canal,
  );
  return { ejecutor, avisos, pasos };
}
const evento = (tipo: TipoEvento) => ({ tipo, carga: {}, ocurridoEn: new Date() });

describe('avisos al guardar', () => {
  it('avisa una vez, después de guardar y solo con los temas que cambian', async () => {
    const { ejecutor, avisos, pasos } = armar();
    await ejecutor.ejecutar(CONTEXTO, async (tx) => {
      await registrarEventos(tx, [evento('reservas.reserva-creada')]);
      await registrarEventos(tx, [evento('habitaciones.estado-cambiado')]);
    });
    expect(pasos).toEqual(['guardado', 'aviso']);
    expect(avisos).toEqual([
      { empresaId: ID(1), sedeId: ID(2), temas: ['calendario', 'limpieza'] },
    ]);
  });

  it('no avisa si no cambió ninguna pantalla en vivo, ni si el cambio se devolvió', async () => {
    const { ejecutor, avisos } = armar();
    await ejecutor.ejecutar(CONTEXTO, (tx) =>
      registrarEventos(tx, [evento('tarifas.plan-creado')]),
    );
    const falla = ejecutor.ejecutar(CONTEXTO, async (tx) => {
      await registrarEventos(tx, [evento('reservas.reserva-creada')]);
      throw new Error('se devuelve');
    });
    await expect(falla).rejects.toThrow('se devuelve');
    expect(avisos).toEqual([]);
  });

  it('un oyente que falla no detiene a los demás ni al que guardó', () => {
    const avisar = vi.fn();
    const canal = new CanalLocal(avisar);
    const sano = vi.fn();
    canal.escuchar(() => {
      throw new TypeError('roto');
    });
    const dejar = canal.escuchar(sano);
    const aviso = { empresaId: ID(1), sedeId: ID(2), temas: ['limpieza'] as const };
    canal.publicar(aviso);
    dejar();
    canal.publicar(aviso);
    expect(sano).toHaveBeenCalledOnce();
    expect(avisar).toHaveBeenCalledWith('Un oyente de avisos falló: TypeError');
  });
});
