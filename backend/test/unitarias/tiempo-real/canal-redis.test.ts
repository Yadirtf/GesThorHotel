import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CanalLocal } from '../../../src/compartido/infraestructura/avisos/canal-local';
import { CanalRedis } from '../../../src/compartido/infraestructura/avisos/canal-redis';

const { clientes } = vi.hoisted(() => ({ clientes: [] as RedisFalso[] }));
class RedisFalso extends EventEmitter {
  publish = vi.fn<(canal: string, texto: string) => Promise<number>>(() => Promise.resolve(1));
  subscribe = vi.fn(() => Promise.resolve(1));
  disconnect = vi.fn();
  constructor() {
    super();
    clientes.push(this);
  }
}
vi.mock('ioredis', () => ({
  Redis: class {
    constructor() {
      return new RedisFalso();
    }
  },
}));

const EMPRESA = 'aaaaaaaa-0000-4000-8000-000000000001';
const SEDE = 'aaaaaaaa-0000-4000-8000-000000000002';
const AVISO = { empresaId: EMPRESA, sedeId: SEDE, temas: ['calendario'] as const };

function armar() {
  const avisar = vi.fn();
  const canal = new CanalRedis('redis://x', new CanalLocal(avisar), avisar);
  const [emisor, receptor] = clientes as [RedisFalso, RedisFalso];
  const oido = vi.fn();
  canal.escuchar(oido);
  return { canal, emisor, receptor, oido, avisar };
}

describe('CanalRedis', () => {
  beforeEach(() => void clientes.splice(0));

  it('avisa aquí de una vez y a las demás por Redis, sin repetir lo propio', () => {
    const { canal, emisor, receptor, oido } = armar();
    canal.publicar(AVISO);
    expect(oido).toHaveBeenCalledExactlyOnceWith(AVISO);
    const [nombre, texto] = emisor.publish.mock.calls[0] ?? [];
    receptor.emit('message', nombre, texto);
    expect(oido).toHaveBeenCalledOnce();
  });

  it('reparte lo de otra instancia e ignora lo que no tiene la forma exacta', () => {
    const { receptor, oido } = armar();
    const deOtra = { ...AVISO, origen: 'bbbbbbbb-0000-4000-8000-000000000001' };
    const malos = [
      'no es json',
      '{}',
      JSON.stringify({ ...deOtra, temas: ['pagos'] }),
      JSON.stringify({ ...deOtra, sedeId: '*' }),
      JSON.stringify({ ...deOtra, extra: 1 }),
      JSON.stringify({ ...deOtra, temas: Array.from({ length: 500 }, () => 'calendario') }),
    ];
    for (const malo of malos) receptor.emit('message', 'c', malo);
    expect(oido).not.toHaveBeenCalled();
    receptor.emit('message', 'c', JSON.stringify(deOtra));
    expect(oido).toHaveBeenCalledExactlyOnceWith(AVISO);
  });

  it('con Redis caído sigue avisando aquí y no le falla a quien guardó', async () => {
    const { canal, emisor, receptor, oido, avisar } = armar();
    emisor.publish.mockRejectedValue(new Error('caído'));
    canal.publicar(AVISO);
    emisor.emit('error', new Error('caído'));
    receptor.emit('error', new Error('caído'));
    await Promise.resolve();
    expect(oido).toHaveBeenCalledOnce();
    expect(avisar).toHaveBeenCalledOnce();
    canal.cerrar();
    expect(emisor.disconnect).toHaveBeenCalled();
    expect(receptor.disconnect).toHaveBeenCalled();
  });
});
