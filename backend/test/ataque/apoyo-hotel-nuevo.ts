import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { Nit } from '@gesthor/dominio';
import { inject } from 'vitest';
import { ejecutarEnEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutar-en-empresa';
import { Semaforo } from '../../src/compartido/infraestructura/concurrencia/semaforo';
import { RepositorioRegistroPg } from '../../src/modulos/empresas/infraestructura/repositorio-registro-pg';
import {
  HasheadorArgon2,
  LIMITES_ARGON2,
} from '../../src/modulos/identidad/infraestructura/hasheador-argon2';
import { conectarComoApp } from '../integracion/rls/conexion-como-app';
import { sembrarMiembro } from '../integracion/rls/semillas';
import { consultar } from './apoyo-habitaciones';
import {
  activar,
  codigoApp,
  desafioDe,
  desdeBase32,
  entrarCon,
  olvidarPaso,
  verificar,
} from './apoyo-segundo-factor';

/**
 * Un hotel propio por dueña (#82): un pago vivo o un plan de la empresa bloquean los demás pagos de esa empresa, así que
 * las pruebas del cobro no pueden compartir hotel. Tiene una sola sede y su dueña entra por HTTP como cualquiera.
 */
export interface Hotel {
  readonly empresaId: string;
  readonly sedeId: string;
}
const hoteles = new Map<string, Hotel>();
const hasheador = new HasheadorArgon2(new Semaforo(LIMITES_ARGON2));
const persona = () => ({
  correo: `ataque-${randomUUID()}@gesthor.test`,
  contrasena: randomBytes(18).toString('base64url'),
});

/** De qué hotel es ese token (los dos sembrados o uno de aquí). Sin token, el primero. */
export function hotelDe(token: string | null): Hotel {
  const { hotelA, hotelB } = inject('entorno');
  const datos = Buffer.from(token?.split('.')[1] ?? '', 'base64url').toString();
  return [hotelB, ...hoteles.values()].find((h) => datos.includes(h.empresaId)) ?? hotelA;
}

/** Conecta su app y entra con contraseña y código, desde una IP al azar que no gasta el cupo de los demás ataques. */
async function entrar(
  p: ReturnType<typeof persona>,
  cuentaId: string,
): Promise<{ token: string; secreto: Buffer }> {
  const desde = randomInt(1, 250) * 256 + randomInt(1, 255);
  const paso = desafioDe(
    await entrarCon(p.correo, p.contrasena, desde),
    'inscribir-segundo-factor',
  );
  const secreto = desdeBase32(paso.secreto ?? '');
  const codigo = codigoApp(secreto);
  const activada = await activar({ desafio: paso.desafio, codigo }, desde);
  if (activada.estado !== 200) throw new Error(`No se pudo activar: ${activada.texto}`);
  await olvidarPaso(cuentaId);
  const { desafio } = desafioDe(await entrarCon(p.correo, p.contrasena, desde), 'segundo-factor');
  const r = await verificar({ desafio, codigo }, desde);
  const token = r.json?.tokenAcceso;
  if (typeof token !== 'string') throw new Error(`No se pudo entrar: ${r.estado} ${r.texto}`);
  return { token, secreto };
}

export async function duenaDeHotelNuevo(): Promise<{
  token: string;
  cuentaId: string;
  contrasena: string;
  secreto: Buffer;
}> {
  const app = conectarComoApp();
  try {
    const nit = Nit.deTexto(String(randomInt(100_000_000, 999_999_999)));
    if (!nit.ok) throw new Error('NIT sintético inválido');
    const p = persona();
    const r = await new RepositorioRegistroPg({
      ejecutar: (ctx, trabajo) => ejecutarEnEmpresa(app, ctx, trabajo),
    }).guardar(
      {
        nit: nit.valor,
        razonSocial: 'Hotel Nuevo SAS',
        nombreSede: 'Centro',
        municipioCodigo: '76001',
        ciudad: 'Santiago de Cali, Valle del Cauca',
      },
      { correo: p.correo, nombre: 'Dueña', hash: await hasheador.hashear(p.contrasena) },
    );
    if (!r.ok) throw new Error(`No se pudo registrar: ${r.error.mensaje}`);
    const { empresaId, sedeId, cuentaId } = r.valor;
    hoteles.set(empresaId, { empresaId, sedeId });
    return { ...(await entrar(p, cuentaId)), cuentaId, contrasena: p.contrasena };
  } finally {
    await app.pool.end();
  }
}

/** Otra dueña del mismo hotel, con su propia cuenta y sus propios topes. */
export async function sociaDe(token: string): Promise<string> {
  const p = persona();
  const hash = await hasheador.hashear(p.contrasena);
  const cuentaId = await sembrarMiembro(hotelDe(token).empresaId, {
    correo: p.correo,
    hash,
    esDueno: true,
  });
  return (await entrar(p, cuentaId)).token;
}

/** Otra sede del hotel, directo en la base. */
export async function sedeExtra(empresaId: string, estado = 'activa'): Promise<string> {
  const sedeId = randomUUID();
  await consultar(
    `INSERT INTO sedes (empresa_id, id, nombre, ciudad, estado) VALUES ($1, $2, $3, 'Cali', $4)`,
    [empresaId, sedeId, `Sede ${sedeId.slice(0, 8)}`, estado],
  );
  return sedeId;
}
