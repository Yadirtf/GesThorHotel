import type { INestApplication } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import { CANAL_AVISOS, type CanalAvisos } from '../../src/compartido/aplicacion/puertos/avisos';
import type { RolEfectivo } from '../../src/compartido/dominio/permisos';
import type { Plazos } from '../../src/modulos/tiempo-real/presentacion/atender-conexion';
import { AJUSTES_PUERTA } from '../../src/modulos/tiempo-real/presentacion/puerta-tiempo-real';
import { SEDE_1, SEDE_2 } from '../unitarias/empresas/equipo-en-memoria';
import { armarAutorizacion, MIEMBRO } from './apoyo-autorizacion';
import { conectar, direccion, ORIGEN } from './apoyo-tiempo-real';

let app: INestApplication | undefined;
afterEach(() => app?.close());

async function armar(rol: RolEfectivo = 'recepcion', plazos?: Plazos) {
  const armado = await armarAutorizacion([], () =>
    plazos
      ? [
          {
            provide: AJUSTES_PUERTA,
            useValue: { origenes: [ORIGEN], ipDe: () => '10.0.0.9', plazos },
          },
        ]
      : [],
  );
  app = armado.app;
  armado.darAccesos({
    miembroId: MIEMBRO,
    esDueno: rol === 'dueno',
    sedes: [{ sedeId: SEDE_1, nombre: 'Centro', rol }],
  });
  const url = await direccion(armado.app);
  const canal = armado.app.get<CanalAvisos>(CANAL_AVISOS);
  const { emp: empresaId } = JSON.parse(
    Buffer.from(armado.token.split('.')[1] ?? '', 'base64url').toString('utf8'),
  ) as { emp: string };
  const entrar = async (sedeId = SEDE_1) => {
    const cliente = conectar(url);
    await cliente.decir({ token: armado.token, sedeId });
    return cliente;
  };
  return { ...armado, url, canal, empresaId, entrar };
}

describe('GET /api/v1/tiempo-real (WebSocket)', () => {
  it('avisa del tema que cambió en la sede, sin decir qué ni quién', async () => {
    const { canal, empresaId, entrar } = await armar();
    const cliente = await entrar();
    await cliente.hasta(1);
    canal.publicar({ empresaId, sedeId: SEDE_2, temas: ['calendario'] });
    canal.publicar({ empresaId: SEDE_2, sedeId: SEDE_1, temas: ['calendario'] });
    canal.publicar({ empresaId, sedeId: SEDE_1, temas: ['calendario'] });
    await cliente.hasta(2);
    expect(cliente.mensajes).toEqual([{ tipo: 'lista' }, { tipo: 'cambio', tema: 'calendario' }]);
  });

  it('cada rol se entera solo de lo que puede abrir', async () => {
    const { canal, empresaId, entrar } = await armar('ama-de-llaves');
    const cliente = await entrar();
    await cliente.hasta(1);
    canal.publicar({ empresaId, sedeId: SEDE_1, temas: ['calendario', 'limpieza'] });
    await cliente.hasta(2);
    expect(cliente.mensajes.slice(1)).toEqual([{ tipo: 'cambio', tema: 'limpieza' }]);
  });

  it('rechaza antes de abrir otra ruta, un token en la dirección y otro origen', async () => {
    const { url, token } = await armar();
    const casos: [string, Record<string, string>, number][] = [
      [`${url}?token=${token}`, { Origin: ORIGEN }, 404],
      [`${url}/`, { Origin: ORIGEN }, 404],
      [url.replace('tiempo-real', 'salud'), { Origin: ORIGEN }, 404],
      [url, { Origin: 'https://otro.example' }, 403],
      [url, { Origin: `${ORIGEN}.otro.example` }, 403],
      [url, {}, 403],
    ];
    for (const [destino, cabeceras, estado] of casos) {
      expect(await conectar(destino, cabeceras).estado, destino).toBe(estado);
    }
  });

  it('cierra con un código por cada motivo', async () => {
    const { url, token, entrar, darAccesos } = await armar();
    const con = async (mensaje: unknown) => {
      const cliente = conectar(url);
      await cliente.decir(mensaje);
      return cliente.cierre;
    };
    expect(await con('hola')).toBe(4400);
    expect(await con({ token, sedeId: SEDE_1, temas: ['limpieza'] })).toBe(4400);
    expect(await con({ token: 'a.b.c', sedeId: SEDE_1 })).toBe(4401);
    expect(await con({ token, sedeId: SEDE_2 })).toBe(4403);
    expect(await con('x'.repeat(5_000))).toBe(1009);
    const dosVeces = await entrar();
    await dosVeces.hasta(1);
    await dosVeces.decir({ token, sedeId: SEDE_1 });
    expect(await dosVeces.cierre).toBe(4400);
    darAccesos(null);
    expect(await con({ token, sedeId: SEDE_1 })).toBe(4403);
  });

  it('una sesión no pasa de cinco, y al cerrar una entra otra', async () => {
    const { entrar } = await armar();
    const abiertas = await Promise.all(Array.from({ length: 5 }, () => entrar()));
    await Promise.all(abiertas.map((c) => c.hasta(1)));
    expect(await (await entrar()).cierre).toBe(4429);
    abiertas[0]?.socket.close();
    await abiertas[0]?.cierre;
    const otra = await entrar();
    await otra.hasta(1);
  });

  it('quien no se presenta o no contesta el latido se va, y la conexión tiene un final', async () => {
    const callada = await armar('recepcion', { entradaMs: 30, vidaMs: 60, latidoMs: 10_000 });
    expect(await conectar(callada.url).cierre).toBe(4401);
    const cumplida = await callada.entrar();
    expect(await cumplida.cierre).toBe(1001);
    await callada.app.close();

    const muda = await armar('recepcion', { entradaMs: 5_000, vidaMs: 60_000, latidoMs: 25 });
    const cliente = await muda.entrar();
    await cliente.hasta(1);
    cliente.socket.pause();
    await new Promise((listo) => setTimeout(listo, 120));
    cliente.socket.resume();
    expect(await cliente.cierre).toBe(1006);
  });

  it('al apagarse despide a todos y no deja esperando el apagado', async () => {
    const { entrar, app: api } = await armar();
    const cliente = await entrar();
    await cliente.hasta(1);
    await api.close();
    expect(await cliente.cierre).toBe(1001);
  });
});
