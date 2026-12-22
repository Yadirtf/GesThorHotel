import { describe, expect, it } from 'vitest';
import type { AccesoDePeticion } from '../../../src/compartido/dominio/acceso';
import { GestionarSedes } from '../../../src/modulos/empresas/aplicacion/gestionar-sedes';
import { ficha } from './equipo-en-memoria';
import { sede, sedesEnMemoria } from './sedes-en-memoria';

const EMPRESA = 'eeeeeeee-0000-4000-8000-000000000001';
const DUENO = 'aaaaaaaa-0000-4000-8000-000000000001';
const EX_DUENO = 'aaaaaaaa-0000-4000-8000-000000000002';
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

const acceso = (miembroId: string): AccesoDePeticion => ({
  miembroId,
  esDueno: true,
  sedeActivaId: A,
  rol: 'dueno',
  permisos: ['sedes.gestionar'],
  soloLectura: false,
  sedes: [{ sedeId: A, nombre: 'Centro', rol: 'dueno' }],
});
const como = (miembroId: string) => ({
  cuentaId: 'cccccccc-0000-4000-8000-000000000001',
  empresaId: EMPRESA,
  acceso: acceso(miembroId),
});

const armar = () => {
  const memoria = sedesEnMemoria(
    [sede(A, { nombre: 'Centro' }), sede(B, { nombre: 'Bahía', estado: 'inactiva' })],
    [ficha(DUENO, { esDueno: true }), ficha(EX_DUENO)],
  );
  const fecha = new Date('2026-12-16T15:00:00Z');
  return { ...memoria, casos: new GestionarSedes(memoria.repositorio, () => fecha) };
};

describe('casos de uso de sedes', () => {
  it('lista las activas primero y luego por nombre', async () => {
    const { casos } = armar();
    await casos.crear(como(DUENO), { sedeId: C, nombre: 'Andes', municipioCodigo: '05001' });
    const lista = await casos.listar(como(DUENO));
    expect(lista.map((s) => s.nombre)).toEqual(['Andes', 'Centro', 'Bahía']);
  });

  it('crear es idempotente por id: el reintento no duplica ni deja otro evento', async () => {
    const { casos, sedes, eventos } = armar();
    const nueva = { sedeId: C, nombre: 'Playa', municipioCodigo: '47001', rnt: '123' };
    const r1 = await casos.crear(como(DUENO), nueva);
    const r2 = await casos.crear(como(DUENO), nueva);
    expect(r1).toEqual(r2);
    expect(r1.ok && r1.valor.estado).toBe('activa');
    expect(sedes.size).toBe(3);
    expect(eventos.map((e) => [e.tipo, e.carga])).toEqual([
      ['empresas.sede-creada', { sedeId: C }],
    ]);
    const otra = await casos.crear(como(DUENO), { ...nueva, nombre: 'Otra' });
    expect(otra.ok ? 'ok' : otra.error.codigo).toBe('sede.id_en_uso');
  });

  it('editar guarda solo lo que cambia y registra los campos, no los valores', async () => {
    const { casos, eventos } = armar();
    const igual = await casos.editar(como(DUENO), A, { nombre: 'Centro' });
    expect(igual.ok).toBe(true);
    expect(eventos).toHaveLength(0);
    const r = await casos.editar(como(DUENO), A, { nombre: 'Centro histórico', rnt: '777' });
    expect(r.ok && r.valor).toMatchObject({ nombre: 'Centro histórico', rnt: '777' });
    expect(eventos[0]?.carga).toEqual({ sedeId: A, campos: ['nombre', 'rnt'] });
    const malo = await casos.editar(como(DUENO), A, { nombre: 'bahía' });
    expect(malo.ok ? 'ok' : malo.error.codigo).toBe('sede.nombre_repetido');
    const nada = await casos.editar(como(DUENO), C, { nombre: 'X y' });
    expect(nada.ok ? 'ok' : nada.error.codigo).toBe('sede.no_encontrada');
  });

  it('desactivar y reactivar: nunca la última activa, y repetir no deja evento', async () => {
    const { casos, eventos, sedes } = armar();
    const ultima = await casos.cambiarEstado(como(DUENO), A, 'inactiva');
    expect(ultima.ok ? 'ok' : ultima.error.codigo).toBe('sede.ultima_activa');
    expect((await casos.cambiarEstado(como(DUENO), B, 'activa')).ok).toBe(true);
    expect((await casos.cambiarEstado(como(DUENO), B, 'activa')).ok).toBe(true);
    expect((await casos.cambiarEstado(como(DUENO), A, 'inactiva')).ok).toBe(true);
    expect(sedes.get(A)?.estado).toBe('inactiva');
    expect(eventos.map((e) => e.tipo)).toEqual([
      'empresas.sede-reactivada',
      'empresas.sede-desactivada',
    ]);
    const nada = await casos.cambiarEstado(como(DUENO), C, 'activa');
    expect(nada.ok ? 'ok' : nada.error.codigo).toBe('sede.no_encontrada');
  });

  it('no desactiva una sede con invitaciones pendientes', async () => {
    const memoria = sedesEnMemoria([sede(A), sede(B)], [ficha(DUENO, { esDueno: true })], [B]);
    const r = await new GestionarSedes(memoria.repositorio).cambiarEstado(
      como(DUENO),
      B,
      'inactiva',
    );
    expect(r.ok ? 'ok' : r.error.codigo).toBe('sede.invitaciones_pendientes');
    expect(memoria.sedes.get(B)?.estado).toBe('activa');
  });

  it('quien dejó de ser dueño mientras su petición viajaba no cambia nada', async () => {
    const { casos, sedes } = armar();
    const r = await casos.crear(como(EX_DUENO), {
      sedeId: C,
      nombre: 'Playa',
      municipioCodigo: '47001',
    });
    expect(r.ok ? 'ok' : r.error.codigo).toBe('sede.fuera_de_alcance');
    expect(sedes.size).toBe(2);
  });
});
