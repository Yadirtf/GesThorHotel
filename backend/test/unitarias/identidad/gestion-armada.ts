import { randomUUID } from 'node:crypto';
import { ActivarSegundoFactor } from '../../../src/modulos/identidad/aplicacion/activar-segundo-factor';
import { CambiarCelular } from '../../../src/modulos/identidad/aplicacion/cambiar-celular';
import { GestionarSegundoFactor } from '../../../src/modulos/identidad/aplicacion/gestionar-segundo-factor';
import { IniciarSesion } from '../../../src/modulos/identidad/aplicacion/iniciar-sesion';
import type { DependenciasGestion } from '../../../src/modulos/identidad/aplicacion/reautenticar';
import { ALFABETO_RFC4648 } from '../../../src/modulos/identidad/dominio/base32';
import { pasoDe } from '../../../src/modulos/identidad/dominio/segundo-factor';
import { codigoTotp } from '../../../src/modulos/identidad/infraestructura/totp-node';
import { gestionEnMemoria, type MiembroEnMemoria } from './gestion-en-memoria';
import { armarSesiones, CONTRASENA, CORREO, CUENTA, EMPRESA } from './sesiones-en-memoria';

export const bytesDe = (texto: string): Buffer => {
  let bits = '';
  for (const c of texto) bits += ALFABETO_RFC4648.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
};

/** Una dueña con la app conectada (#62), lista para gestionar su verificación (#176). */
export async function duena(miembros = new Map<string, MiembroEnMemoria>(), conCifrador = true) {
  const armado = armarSesiones();
  armado.exigen.add(CUENTA);
  const r = await new IniciarSesion(armado.dependencias).ejecutar({
    identificador: CORREO,
    contrasena: CONTRASENA,
    empresaId: null,
    ip: '203.0.113.7',
    ipAproximada: '203.0.113.0/24',
    ipCliente: '203.0.113.7',
    verificacionHumana: null,
    agente: 'Prueba',
    dispositivo: null,
    refreshAnterior: null,
  });
  if (!r.ok || r.valor.tipo !== 'inscribir-segundo-factor') throw new Error('sin inscripción');
  const secreto = bytesDe(r.valor.secreto);
  const app = (s = secreto) => codigoTotp(s, pasoDe(armado.reloj.ahora()));
  const activado = await new ActivarSegundoFactor(armado.segundoFactor).ejecutar({
    desafio: r.valor.desafio,
    codigo: app(),
    ip: '203.0.113.0/24',
    agente: 'Prueba',
    dispositivo: null,
  });
  if (!activado.ok) throw new Error(activado.error.codigo);
  armado.reloj.avanzar(30_000);
  const hashes = new Map([[CUENTA, `h:${CONTRASENA}`]]);
  const doble = gestionEnMemoria(armado, hashes, miembros);
  const d: DependenciasGestion = {
    gestion: doble.repositorio,
    totp: armado.segundoFactor.totp,
    cifrador: conCifrador ? armado.segundoFactor.cifrador : null,
    hasheador: armado.hasheador,
    secretos: armado.segundoFactor.secretos,
    reloj: armado.reloj,
  };
  const ctx = { cuentaId: CUENTA, empresaId: EMPRESA, sesionId: randomUUID() };
  const conApp = (contrasena = CONTRASENA) => ({
    contrasena,
    codigo: { tipo: 'app' as const, codigo: app() },
  });
  return {
    d,
    armado,
    doble,
    ctx,
    app,
    conApp,
    recuperacion: activado.valor.codigosRecuperacion,
    gestionar: new GestionarSegundoFactor(d),
    cambiar: new CambiarCelular(d),
  };
}
