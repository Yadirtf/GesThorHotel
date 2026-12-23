import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import {
  dejar,
  type Estado,
  fotoEstados,
  guardado,
  marcar,
  personalCon,
  type Rol,
  rutaEstado,
  sinRastro,
  TABLERO,
} from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Qué puede dejar cada rol en el estado del día (#81, ADR-0018 §3): el permiso depende de cómo quede. */
const { hotelA } = inject('entorno');
const ESTADOS: readonly Estado[] = ['sucia', 'limpia', 'inspeccionada', 'fuera-de-servicio'];
const equipo = {} as Record<Exclude<Rol, 'administrador'>, Empleado>;
let mio: TipoSembrado;
let ajeno: TipoSembrado;

usarIpsDesde(230);
beforeAll(async () => {
  await restaurarHoteles();
  mio = await tipoCon(await como('dueno'), 3);
  ajeno = await tipoCon(await como('dueno', 'hotelB'), 1);
  for (const rol of ['recepcion', 'ama-de-llaves', 'mantenimiento', 'contador'] as const)
    equipo[rol] = await personalCon(rol);
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

describe('roles', () => {
  const PUEDE: Readonly<Record<Rol, readonly Estado[]>> = {
    administrador: ESTADOS,
    'ama-de-llaves': ESTADOS,
    recepcion: ['sucia', 'limpia', 'fuera-de-servicio'],
    mantenimiento: ['sucia', 'fuera-de-servicio'],
    contador: [],
  };
  it('cada rol deja la habitación solo en lo suyo, venga de donde venga; el contador ni la ve', async () => {
    const id = mio.ids[0]!;
    const { empresaId, sedeId } = hotelA;
    for (const [rol, puede] of Object.entries(PUEDE) as [Rol, Estado[]][]) {
      const llamar: Llamar =
        rol === 'administrador' ? await como('administrador') : equipo[rol].llamar;
      for (const visto of ESTADOS)
        for (const estado of ESTADOS.filter((e) => e !== visto)) {
          await consultar(
            `INSERT INTO estados_habitacion VALUES ($1, $2, $3, $4)
             ON CONFLICT ON CONSTRAINT estados_habitacion_pkey DO UPDATE SET estado = $4`,
            [empresaId, sedeId, id, visto],
          );
          const permitido = puede.includes(estado);
          const r = await marcar(llamar, id, estado, visto);
          sinRastro(r, permitido ? 204 : 403, `${rol}: ${visto} → ${estado}`);
          expect(await guardado(id)).toBe(permitido ? estado : visto);
        }
      sinRastro(await llamar('GET', TABLERO), puede.length ? 200 : 403, rol);
    }
  });

  it('sin permiso para ese destino: el mismo 403 con una propia, ajena o inventada', async () => {
    const antes = await fotoEstados();
    for (const id of [mio.ids[1]!, ajeno.ids[0]!, randomUUID()]) {
      const r = await marcar(equipo.recepcion.llamar, id, 'inspeccionada');
      sinRastro(r, 403, id);
      expect(r.json?.codigo).toBe('habitacion.estado_sin_permiso');
      sinRastro(await marcar(equipo.mantenimiento.llamar, id, 'limpia'), 403, id);
    }
    expect(await fotoEstados()).toEqual(antes);
  });

  it('tener el tablero no abre el inventario: ni leerlo ni cambiarlo', async () => {
    for (const rol of ['recepcion', 'ama-de-llaves', 'mantenimiento'] as const) {
      const { llamar } = equipo[rol];
      const ruta = rutaEstado(mio.ids[1]!).replace(/\/estado$/, '');
      sinRastro(await llamar('GET', '/api/v1/habitaciones'), 403, rol);
      sinRastro(await llamar('PATCH', ruta, { numero: 'X' }), 403, rol);
      sinRastro(await llamar('POST', `${ruta}/desactivar`), 403, rol);
      sinRastro(await llamar('DELETE', ruta), 403, rol);
    }
  });

  it('cambiar o quitar el rol vale desde la siguiente petición', async () => {
    const e = await personalCon('ama-de-llaves');
    await dejar(e.llamar, mio.ids[2]!, 'inspeccionada');
    await consultar(`UPDATE roles_sede SET rol = 'mantenimiento' WHERE miembro_id = $1`, [
      e.miembroId,
    ]);
    sinRastro(await marcar(e.llamar, mio.ids[2]!, 'limpia', 'inspeccionada'), 403, 'degradada');
    await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [e.miembroId]);
    sinRastro(await e.llamar('GET', TABLERO), 403, 'sin rol');
  });
});
