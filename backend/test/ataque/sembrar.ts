import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Nit } from '@gesthor/dominio';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { Semaforo } from '../../src/compartido/infraestructura/concurrencia/semaforo';
import { RepositorioRegistroPg } from '../../src/modulos/empresas/infraestructura/repositorio-registro-pg';
import {
  HasheadorArgon2,
  LIMITES_ARGON2,
} from '../../src/modulos/identidad/infraestructura/hasheador-argon2';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { sembrarMiembro } from '../integracion/rls/semillas';
import type { Credencial, HotelSembrado } from './contexto';
import { conectarApp } from './segundo-factor-sembrado';

const hasheador = new HasheadorArgon2(new Semaforo(LIMITES_ARGON2));
const contrasenaNueva = () => randomBytes(18).toString('base64url');
const correoNuevo = () => `ataque-${randomUUID()}@gesthor.test`;

/**
 * Registra dos hoteles sintéticos por el mismo repositorio que usa la API (con gesthor_app y RLS), cada uno
 * con una segunda sede y personal con rol solo en la primera, para atacar con cuentas reales sin abrir el
 * registro público. Contraseñas al azar en cada corrida.
 */
export async function sembrarHoteles(
  llaveCifrado: string,
): Promise<{ hotelA: HotelSembrado; hotelB: HotelSembrado }> {
  const app = conectarComoApp();
  const admin = conectarBasePrueba();
  const registro = new RepositorioRegistroPg({
    ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
  });
  const miembroDe = async (cuentaId: string) =>
    (
      await admin.pool.query<{ id: string }>('SELECT id FROM miembros WHERE cuenta_id = $1', [
        cuentaId,
      ])
    ).rows[0]!.id;
  const personal = async (empresaId: string, sedeId: string, rol: string): Promise<Credencial> => {
    const correo = correoNuevo();
    const contrasena = contrasenaNueva();
    const cuenta = await sembrarMiembro(empresaId, {
      correo,
      hash: await hasheador.hashear(contrasena),
    });
    const miembroId = await miembroDe(cuenta);
    await admin.pool.query(
      'INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, $4)',
      [empresaId, miembroId, sedeId, rol],
    );
    const secretoTotp =
      rol === 'administrador' ? await conectarApp(admin, llaveCifrado, miembroId) : undefined;
    return { correo, contrasena, miembroId, ...(secretoTotp ? { secretoTotp } : {}) };
  };
  const sembrar = async (nombre: string): Promise<HotelSembrado> => {
    const nit = Nit.deTexto(String(randomInt(100_000_000, 999_999_999)));
    if (!nit.ok) throw new Error('NIT sintético inválido');
    const correo = correoNuevo();
    const contrasena = contrasenaNueva();
    const r = await registro.guardar(
      {
        nit: nit.valor,
        razonSocial: `Hotel ${nombre} SAS`,
        nombreSede: 'Centro',
        municipioCodigo: '76001',
        ciudad: 'Santiago de Cali, Valle del Cauca',
      },
      { correo, nombre: `Dueña ${nombre}`, hash: await hasheador.hashear(contrasena) },
    );
    if (!r.ok) throw new Error(`No se pudo sembrar ${nombre}: ${r.error.mensaje}`);
    const { empresaId, sedeId, cuentaId } = r.valor;
    const { rows } = await admin.pool.query<{ id: string }>(
      `INSERT INTO sedes (empresa_id, nombre, ciudad) VALUES ($1, 'Playa', 'Santa Marta') RETURNING id`,
      [empresaId],
    );
    const miembroId = await miembroDe(cuentaId);
    return {
      empresaId,
      sedeId,
      sedeSinRol: rows[0]!.id,
      correo,
      contrasena,
      miembroId,
      secretoTotp: await conectarApp(admin, llaveCifrado, miembroId),
      administrador: await personal(empresaId, sedeId, 'administrador'),
      recepcion: await personal(empresaId, sedeId, 'recepcion'),
    };
  };
  try {
    return { hotelA: await sembrar('Ataque A'), hotelB: await sembrar('Ataque B') };
  } finally {
    await Promise.all([app.pool.end(), admin.pool.end()]);
  }
}
