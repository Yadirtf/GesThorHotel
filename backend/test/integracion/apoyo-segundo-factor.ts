import { ALFABETO_RFC4648 } from '../../src/modulos/identidad/dominio/base32';
import { pasoDe } from '../../src/modulos/identidad/dominio/segundo-factor';
import { codigoTotp } from '../../src/modulos/identidad/infraestructura/totp-node';
import { type armarSesionesPg, solicitudPara } from './apoyo-sesiones';

type Entorno = ReturnType<typeof armarSesionesPg>;
export const RED = { ip: '203.0.113.0/24', agente: 'Prueba', dispositivo: null };

/** Base32 → bytes, para calcular el código como lo haría el teléfono. */
export function bytesDe(texto: string): Buffer {
  let bits = '';
  for (const c of texto) bits += ALFABETO_RFC4648.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}

/** El código de un paso relativo al actual (0 = ahora, -1 = el anterior). */
export const codigoDe = (secreto: Buffer, desfase = 0) =>
  codigoTotp(secreto, pasoDe(new Date()) + desfase);

/** Pasos de la verificación en dos pasos (#62) sobre la base real. */
export function apoyoSegundoFactor(s: Entorno) {
  const entrarConContrasena = async (correo: string) => {
    const r = await s.iniciar.ejecutar(solicitudPara(correo));
    if (!r.ok) throw new Error(r.error.codigo);
    return r.valor;
  };
  return {
    entrarConContrasena,
    /** Dueña de un hotel nuevo con su app ya conectada (en el paso anterior, para dejar libre el actual). */
    async duenaInscrita() {
      const hotel = await s.registrarCuenta();
      const r = await entrarConContrasena(hotel.correo);
      if (r.tipo !== 'inscribir-segundo-factor') throw new Error(r.tipo);
      const secreto = bytesDe(r.secreto);
      const activado = await s.activar.ejecutar({
        desafio: r.desafio,
        codigo: codigoDe(secreto, -1),
        ...RED,
      });
      if (!activado.ok) throw new Error(activado.error.codigo);
      return { ...hotel, secreto, activado: activado.valor };
    },
    async desafio(correo: string) {
      const r = await entrarConContrasena(correo);
      if (r.tipo !== 'segundo-factor') throw new Error(r.tipo);
      return r.desafio;
    },
  };
}
