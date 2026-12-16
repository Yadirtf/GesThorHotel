import { randomUUID } from 'node:crypto';
import { exito, fallo } from '@gesthor/dominio';
import type {
  IntentoDesafio,
  RepositorioSegundoFactor,
  TipoDesafio,
} from '../../../src/modulos/identidad/aplicacion/puertos/segundo-factor';
import type { SecretoCifrado } from '../../../src/modulos/identidad/aplicacion/puertos/totp';
import { pasoDe } from '../../../src/modulos/identidad/dominio/segundo-factor';
import type { RelojFalso } from './sesiones-en-memoria';

interface Desafio {
  cuentaId: string;
  empresaId: string;
  tipo: TipoDesafio;
  secreto: SecretoCifrado | null;
  intentos: number;
  venceEn: Date;
  usado: boolean;
}
interface Factor {
  secreto: SecretoCifrado;
  ultimoPaso: number;
  fallos: number;
  bloqueadoHasta: Date | null;
  codigos: Map<string, boolean>;
}

const iguales = (a: SecretoCifrado, b: SecretoCifrado) =>
  a.llave === b.llave && Buffer.from(a.cifrado).equals(Buffer.from(b.cifrado));

/** Doble de las funciones de la migración 0012, con sus mismas reglas (intentos, freno, pasos, un uso). */
export function segundoFactorEnMemoria(reloj: RelojFalso, empresas: Map<string, string[]>) {
  const desafios = new Map<string, Desafio>();
  const factores = new Map<string, Factor>();
  const vigente = (desafio: string, tipo: TipoDesafio) => {
    const d = desafios.get(desafio);
    return d && d.tipo === tipo && !d.usado && d.venceEn > reloj.ahora() ? d : null;
  };
  const libre = (f: Factor) => !f.bloqueadoHasta || f.bloqueadoHasta <= reloj.ahora();
  const sesion = (d: Desafio) => {
    d.usado = true;
    const sigue = empresas.get(d.cuentaId)?.includes(d.empresaId);
    return { sesionId: sigue ? randomUUID() : null, empresaId: d.empresaId };
  };
  const repositorio: RepositorioSegundoFactor = {
    crearDesafio: ({ cuentaId, empresaId, desafio, secretoNuevo }) => {
      const suyas = empresas.get(cuentaId) ?? [];
      if (empresaId === null && suyas.length > 1) return Promise.resolve(fallo('elegir-empresa'));
      const elegida = empresaId ?? suyas[0];
      if (!elegida || !suyas.includes(elegida)) return Promise.resolve(fallo('sin-acceso'));
      const tipo: TipoDesafio = factores.has(cuentaId) ? 'verificar' : 'inscribir';
      const venceEn = new Date(reloj.ahora().getTime() + (tipo === 'verificar' ? 5 : 15) * 60_000);
      const secreto = tipo === 'inscribir' ? secretoNuevo : null;
      desafios.set(desafio, {
        cuentaId,
        empresaId: elegida,
        tipo,
        secreto,
        intentos: 0,
        venceEn,
        usado: false,
      });
      return Promise.resolve(exito({ tipo, empresaId: elegida, venceEn }));
    },
    contarIntento: (desafio, tipo) => {
      const d = vigente(desafio, tipo);
      if (!d || d.intentos >= 5) return Promise.resolve(null);
      const f = factores.get(d.cuentaId);
      if (tipo === 'verificar' && !f) return Promise.resolve(null);
      if (!f || libre(f)) d.intentos += 1;
      const intento: IntentoDesafio =
        f && tipo === 'verificar'
          ? {
              cuentaId: d.cuentaId,
              secreto: f.secreto,
              ultimoPaso: f.ultimoPaso,
              bloqueadoHasta: f.bloqueadoHasta,
            }
          : { cuentaId: d.cuentaId, secreto: d.secreto!, ultimoPaso: null, bloqueadoHasta: null };
      return Promise.resolve(intento);
    },
    registrarFallo: (desafio) => {
      const d = desafios.get(desafio);
      const f = d && d.tipo === 'verificar' && !d.usado ? factores.get(d.cuentaId) : undefined;
      if (!f) return Promise.resolve(null);
      f.fallos += 1;
      if (f.fallos >= 5) {
        const minutos = Math.min(60, 2 ** Math.min(f.fallos - 5, 6));
        f.bloqueadoHasta = new Date(reloj.ahora().getTime() + minutos * 60_000);
      }
      return Promise.resolve(f.bloqueadoHasta);
    },
    consumir: ({ desafio, secreto, paso }) => {
      const d = vigente(desafio, 'verificar');
      const f = d && factores.get(d.cuentaId);
      if (!d || !f || Math.abs(paso - pasoDe(reloj.ahora())) > 2) return Promise.resolve(null);
      if (!iguales(f.secreto, secreto) || f.ultimoPaso >= paso || !libre(f))
        return Promise.resolve(null);
      Object.assign(f, { ultimoPaso: paso, fallos: 0, bloqueadoHasta: null });
      return Promise.resolve(sesion(d));
    },
    usarCodigoRecuperacion: ({ desafio, codigo }) => {
      const d = vigente(desafio, 'verificar');
      const f = d && factores.get(d.cuentaId);
      if (!d || !f || !libre(f) || f.codigos.get(codigo) !== false) return Promise.resolve(null);
      f.codigos.set(codigo, true);
      Object.assign(f, { fallos: 0, bloqueadoHasta: null });
      const restantes = [...f.codigos.values()].filter((usado) => !usado).length;
      return Promise.resolve({ ...sesion(d), restantes });
    },
    activar: ({ desafio, secreto, paso, codigos }) => {
      const d = vigente(desafio, 'inscribir');
      if (!d || !d.secreto || !iguales(d.secreto, secreto)) return Promise.resolve(null);
      if (factores.has(d.cuentaId)) return Promise.resolve('ya-activo' as const);
      factores.set(d.cuentaId, {
        secreto,
        ultimoPaso: paso,
        fallos: 0,
        bloqueadoHasta: null,
        codigos: new Map(codigos.map((c) => [c, false])),
      });
      return Promise.resolve(sesion(d));
    },
  };
  return { repositorio, desafios, factores };
}
