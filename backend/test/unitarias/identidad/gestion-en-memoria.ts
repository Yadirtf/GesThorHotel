import type {
  ContextoCuenta,
  PruebaReautenticacion,
  RepositorioGestionSegundoFactor,
} from '../../../src/modulos/identidad/aplicacion/puertos/gestion-segundo-factor';
import type { SecretoCifrado } from '../../../src/modulos/identidad/aplicacion/puertos/totp';
import { pasoDe } from '../../../src/modulos/identidad/dominio/segundo-factor';
import type { armarSesiones } from './sesiones-en-memoria';

type Armado = ReturnType<typeof armarSesiones>;
type Factor = Armado['doble']['factores'] extends Map<string, infer F> ? F : never;

const iguales = (a: SecretoCifrado, b: SecretoCifrado) =>
  a.llave === b.llave && Buffer.from(a.cifrado).equals(Buffer.from(b.cifrado));

/** Un miembro de la empresa, para restablecer: cuenta, empresa y si es dueño activo. */
export interface MiembroEnMemoria {
  readonly cuentaId: string;
  readonly empresaId: string;
  readonly esDueno: boolean;
}

/**
 * Doble de las funciones de la migración 0013 sobre el mismo estado del doble de 0012: freno contado antes
 * de comprobar, la base vuelve a confirmar contraseña y código, un desafío vivo por cuenta y el cambio de
 * celular que actualiza el factor y cierra las demás sesiones.
 */
export function gestionEnMemoria(
  armado: Armado,
  hashes: Map<string, string>,
  miembros = new Map<string, MiembroEnMemoria>(),
) {
  const { factores, desafios } = armado.doble;
  const { reloj } = armado;
  const libre = (f: Factor) => !f.bloqueadoHasta || f.bloqueadoHasta <= reloj.ahora();
  const eventos: string[] = [];

  const probar = (cuentaId: string, p: PruebaReautenticacion): boolean => {
    const f = factores.get(cuentaId);
    if (!f || hashes.get(cuentaId) !== p.hashContrasena || !iguales(f.secreto, p.secreto)) {
      return false;
    }
    if (p.codigo !== null) {
      if (f.codigos.get(p.codigo) !== false) return false;
      f.codigos.set(p.codigo, true);
    } else {
      if (f.ultimoPaso >= p.paso || Math.abs(p.paso - pasoDe(reloj.ahora())) > 2) return false;
      f.ultimoPaso = p.paso;
    }
    Object.assign(f, { fallos: 0, bloqueadoHasta: null });
    return true;
  };

  const gastarDesafios = (cuentaId: string) => {
    for (const d of desafios.values()) if (d.cuentaId === cuentaId) d.usado = true;
  };

  const revocar = (cuentaId: string, salvo: string | null) => {
    let cerradas = 0;
    for (const s of armado.sesiones.filas) {
      if (s.cuentaId === cuentaId && s.sid !== salvo && !s.revocada) {
        s.revocada = true;
        cerradas += 1;
      }
    }
    return cerradas;
  };

  const repositorio: RepositorioGestionSegundoFactor = {
    estado: (ctx) => {
      const f = factores.get(ctx.cuentaId);
      const restantes = f ? [...f.codigos.values()].filter((u) => !u).length : 0;
      const exigida = armado.exigen.has(ctx.cuentaId);
      return Promise.resolve({
        activa: f !== undefined,
        activadaEn: f ? reloj.ahora() : null,
        codigosRestantes: restantes,
        exigida,
      });
    },
    contarReautenticacion: (ctx) => {
      const f = factores.get(ctx.cuentaId);
      const hash = hashes.get(ctx.cuentaId);
      if (!f || !hash) return Promise.resolve(null);
      const base = { secreto: f.secreto, ultimoPaso: f.ultimoPaso, hashContrasena: hash };
      if (!libre(f)) return Promise.resolve({ ...base, bloqueadoHasta: f.bloqueadoHasta });
      f.fallos += 1;
      f.bloqueadoHasta =
        f.fallos >= 5
          ? new Date(reloj.ahora().getTime() + Math.min(60, 2 ** (f.fallos - 5)) * 60_000)
          : null;
      return Promise.resolve({ ...base, bloqueadoHasta: null });
    },
    registrarFalloReautenticacion: (ctx) => {
      const f = factores.get(ctx.cuentaId);
      if (!f || libre(f)) return Promise.resolve(null);
      eventos.push('identidad.segundo-factor-bloqueado');
      return Promise.resolve(f.bloqueadoHasta);
    },
    regenerarCodigos: (ctx, prueba, codigos) => {
      if (!probar(ctx.cuentaId, prueba)) return Promise.resolve(false);
      factores.get(ctx.cuentaId)!.codigos = new Map(codigos.map((c) => [c, false]));
      eventos.push('identidad.codigos-recuperacion-regenerados');
      return Promise.resolve(true);
    },
    iniciarCambio: (ctx, prueba, desafio, nuevo) => {
      if (!probar(ctx.cuentaId, prueba)) return Promise.resolve(null);
      gastarDesafios(ctx.cuentaId);
      const venceEn = new Date(reloj.ahora().getTime() + 15 * 60_000);
      desafios.set(desafio, {
        cuentaId: ctx.cuentaId,
        empresaId: ctx.empresaId,
        tipo: 'reinscribir',
        secreto: nuevo,
        intentos: 0,
        venceEn,
        usado: false,
      });
      return Promise.resolve(venceEn);
    },
    contarIntentoCambio: (ctx, desafio) => {
      const d = desafios.get(desafio);
      const vivo = d && !d.usado && d.venceEn > reloj.ahora() && d.intentos < 5;
      if (!vivo || d.cuentaId !== ctx.cuentaId || d.empresaId !== ctx.empresaId) {
        return Promise.resolve(null);
      }
      if (d.tipo !== 'reinscribir') return Promise.resolve(null);
      d.intentos += 1;
      return Promise.resolve(d.secreto);
    },
    confirmarCambio: (ctx, desafio, nuevo, paso) => {
      const d = desafios.get(desafio);
      const f = factores.get(ctx.cuentaId);
      if (!d || d.usado || d.cuentaId !== ctx.cuentaId || !f || !d.secreto) {
        return Promise.resolve(false);
      }
      if (!iguales(d.secreto, nuevo)) return Promise.resolve(false);
      d.usado = true;
      Object.assign(f, { secreto: nuevo, ultimoPaso: paso, fallos: 0, bloqueadoHasta: null });
      revocar(ctx.cuentaId, ctx.sesionId);
      eventos.push('identidad.segundo-factor-cambiado');
      return Promise.resolve(true);
    },
    restablecer: (ctx: ContextoCuenta, miembroId, prueba) => {
      const actor = [...miembros.values()].find(
        (m) => m.cuentaId === ctx.cuentaId && m.empresaId === ctx.empresaId,
      );
      if (!actor?.esDueno) return Promise.resolve('sin-permiso');
      const objetivo = miembros.get(miembroId);
      if (!objetivo || objetivo.empresaId !== ctx.empresaId)
        return Promise.resolve('no-encontrado');
      if (objetivo.cuentaId === ctx.cuentaId) return Promise.resolve('a-si-mismo');
      const otras = [...miembros.values()].filter(
        (m) => m.cuentaId === objetivo.cuentaId && m.empresaId !== ctx.empresaId,
      );
      if (otras.length > 0) return Promise.resolve('compartida');
      if (!factores.has(objetivo.cuentaId)) return Promise.resolve('sin-verificacion');
      if (!probar(ctx.cuentaId, prueba)) return Promise.resolve('reautenticacion');
      factores.delete(objetivo.cuentaId);
      gastarDesafios(objetivo.cuentaId);
      revocar(objetivo.cuentaId, null);
      eventos.push('identidad.segundo-factor-restablecido');
      return Promise.resolve('ok');
    },
  };
  return { repositorio, eventos };
}
