import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Nit } from '@gesthor/dominio';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { Semaforo } from '../../src/compartido/infraestructura/concurrencia/semaforo';
import { RepositorioRegistroPg } from '../../src/modulos/empresas/infraestructura/repositorio-registro-pg';
import {
  HasheadorArgon2,
  LIMITES_ARGON2,
} from '../../src/modulos/identidad/infraestructura/hasheador-argon2';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import type { HotelSembrado } from './contexto';

/**
 * Registra dos hoteles sintéticos por el mismo repositorio que usa la API (con gesthor_app y RLS), para atacar
 * con cuentas reales sin abrir el registro público. Contraseñas al azar en cada corrida.
 */
export async function sembrarHoteles(): Promise<{ hotelA: HotelSembrado; hotelB: HotelSembrado }> {
  const app = conectarComoApp();
  const hasheador = new HasheadorArgon2(new Semaforo(LIMITES_ARGON2));
  const registro = new RepositorioRegistroPg({
    ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
  });
  const sembrar = async (nombre: string): Promise<HotelSembrado> => {
    const nit = Nit.deTexto(String(randomInt(100_000_000, 999_999_999)));
    if (!nit.ok) throw new Error('NIT sintético inválido');
    const correo = `ataque-${randomUUID()}@gesthor.test`;
    const contrasena = randomBytes(18).toString('base64url');
    const r = await registro.guardar(
      {
        nit: nit.valor,
        razonSocial: `Hotel ${nombre} SAS`,
        nombreSede: 'Centro',
        ciudad: 'Cali, Valle del Cauca',
      },
      { correo, nombre: `Dueña ${nombre}`, hash: await hasheador.hashear(contrasena) },
    );
    if (!r.ok) throw new Error(`No se pudo sembrar ${nombre}: ${r.error.mensaje}`);
    return { empresaId: r.valor.empresaId, sedeId: r.valor.sedeId, correo, contrasena };
  };
  try {
    return { hotelA: await sembrar('Ataque A'), hotelB: await sembrar('Ataque B') };
  } finally {
    await app.pool.end();
  }
}
