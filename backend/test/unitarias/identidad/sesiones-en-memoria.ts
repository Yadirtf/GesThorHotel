import { randomBytes, randomUUID } from 'node:crypto';
import { exito, fallo } from '@gesthor/dominio';
import type { DependenciasInicio } from '../../../src/modulos/identidad/aplicacion/iniciar-sesion';
import type { Credencial } from '../../../src/modulos/identidad/aplicacion/puertos/credenciales';
import { hasheadorFalso } from './hasheador-falso';
import { topesEnMemoria, verificadorFalso } from './topes-en-memoria';
import type { RepositorioFrenos } from '../../../src/modulos/identidad/aplicacion/puertos/frenos';
import type { RepositorioPerfil } from '../../../src/modulos/identidad/aplicacion/puertos/perfil';
import type { RepositorioSesiones } from '../../../src/modulos/identidad/aplicacion/puertos/sesiones';
import type { MetodoAcceso } from '../../../src/modulos/identidad/dominio/acceso';
import {
  type EstadoFreno,
  contarIntento,
} from '../../../src/modulos/identidad/dominio/freno-acceso';
import { FirmadorJose } from '../../../src/modulos/identidad/infraestructura/firmador-jose';
import { llaveDeSemilla } from '../../../src/modulos/identidad/infraestructura/llaves-ed25519';
import { AbrirDesafio } from '../../../src/modulos/identidad/aplicacion/abrir-desafio';
import { CifradorAesGcm } from '../../../src/modulos/identidad/infraestructura/cifrador-aes-gcm';
import { SecretosNode } from '../../../src/modulos/identidad/infraestructura/secretos-node';
import { TotpNode } from '../../../src/modulos/identidad/infraestructura/totp-node';
import { segundoFactorEnMemoria } from './segundo-factor-en-memoria';

/**
 * Dobles en memoria de los puertos de sesión, con lo principal de las funciones de la base
 * (0061; sin el límite de una hora ni el cierre por un token perdido, que prueba la integración): rotación, gracia de 30 s, recuperación si la respuesta se perdió, reuso que revoca y pertenencias activas.
 */
export const CORREO = 'ana@laspalmas.co';
export const CONTRASENA = 'una frase segura';
export const CUENTA = randomUUID();
export const EMPRESA = randomUUID();
const GRACIA_MS = 30_000;

export class RelojFalso {
  constructor(public actual = new Date('2026-12-15T12:00:00Z')) {}
  ahora = (): Date => this.actual;
  avanzar(ms: number): void {
    this.actual = new Date(this.actual.getTime() + ms);
  }
}

export { hasheadorFalso };

export const frenosEnMemoria = (): RepositorioFrenos & { mapa: Map<string, EstadoFreno> } => {
  const mapa = new Map<string, EstadoFreno>();
  const clave = (correo: string, ip: string) => `${correo}\n${ip}`;
  return {
    mapa,
    leer: (c, ip) => Promise.resolve(mapa.get(clave(c, ip)) ?? null),
    contarIntento: (c, ip, ahora) => {
      const contado = contarIntento(mapa.get(clave(c, ip)) ?? null, ahora);
      if (contado.estado) mapa.set(clave(c, ip), contado.estado);
      return Promise.resolve(contado.intento);
    },
    limpiar: (c, ip) => Promise.resolve(void mapa.delete(clave(c, ip))),
  };
};

interface Fila {
  sid: string;
  cuentaId: string;
  empresaId: string;
  refresh: string;
  metodo: MetodoAcceso;
  /** La cookie del dispositivo compartido con la que se abrió (#203): aquí hace también de nombre. */
  dispositivo: string | null;
  revocada: boolean;
  rotacion: number;
  /** La cookie que recupera la sesión mientras la que la reemplazó no se use (#282). */
  anterior: string | null;
}

/** `exige`: si la cuenta debe dar el código (#62); entonces no abre sesión con contraseña sola. */
export const sesionesEnMemoria = (
  reloj: RelojFalso,
  exige: (cuentaId: string) => boolean = () => false,
  empresas = new Map<string, string[]>([[CUENTA, [EMPRESA]]]),
) => {
  const filas: Fila[] = [];
  const usados = new Map<string, { sid: string; en: Date }>();
  const repositorio: RepositorioSesiones = {
    abrir: (d) => {
      const suyas = empresas.get(d.cuentaId) ?? [];
      const elegida = d.empresaId ?? (suyas.length === 1 ? suyas[0] : undefined);
      if (d.empresaId === null && suyas.length > 1) return Promise.resolve(fallo('elegir-empresa'));
      if (!elegida || !suyas.includes(elegida)) return Promise.resolve(fallo('sin-acceso'));
      if (d.metodo === 'pwd' && exige(d.cuentaId)) return Promise.resolve(fallo('segundo-factor'));
      const fila = {
        sid: randomUUID(),
        cuentaId: d.cuentaId,
        empresaId: elegida,
        refresh: d.refresh,
        metodo: d.metodo,
        dispositivo: d.dispositivo,
      };
      filas.push({ ...fila, revocada: false, rotacion: 0, anterior: null });
      return Promise.resolve(exito({ sesionId: fila.sid, empresaId: elegida }));
    },
    rotar: (actual, nuevo) => {
      const usado = usados.get(actual);
      const enGracia = (en?: Date) =>
        en !== undefined && reloj.ahora().getTime() - en.getTime() <= GRACIA_MS;
      const fila = filas.find(
        (f) =>
          !f.revocada && (f.refresh === actual || (f.anterior === actual && !enGracia(usado?.en))),
      );
      if (fila) {
        usados.set(fila.refresh, { sid: fila.sid, en: reloj.ahora() });
        fila.anterior = actual;
        fila.refresh = nuevo;
        fila.rotacion += 1;
        const { sid, cuentaId, empresaId, metodo, rotacion } = fila;
        return Promise.resolve({
          tipo: 'rotada',
          sesion: { sesionId: sid, cuentaId, empresaId, metodo, rotacion },
        });
      }
      const deEse = filas.find((f) => f.sid === usado?.sid);
      if (!usado || !deEse || deEse.revocada) return Promise.resolve({ tipo: 'invalida' });
      if (enGracia(usado.en)) return Promise.resolve({ tipo: 'gracia' });
      deEse.revocada = true;
      return Promise.resolve({ tipo: 'reuso' });
    },
    cerrar: (refresh) => {
      const fila = filas.find((f) => f.refresh === refresh);
      if (fila) fila.revocada = true;
      return Promise.resolve();
    },
    enCurso: (r) => {
      const fila = filas.find(
        (f) =>
          f.sid === r.sesionId && !f.revocada && empresas.get(f.cuentaId)?.includes(r.empresaId),
      );
      if (fila && r.rotacion === fila.rotacion) fila.anterior = null;
      return Promise.resolve(
        fila ? { dispositivo: fila.dispositivo, sedeDispositivo: null } : null,
      );
    },
  };
  return { repositorio, filas, empresas };
};

export const perfilEnMemoria: RepositorioPerfil = {
  leer: (r) =>
    Promise.resolve(
      r.cuentaId === CUENTA
        ? { nombre: 'Ana Gómez', correo: CORREO, empresaId: r.empresaId }
        : null,
    ),
};

export const firmadorDePrueba = (reloj: RelojFalso) =>
  new FirmadorJose([llaveDeSemilla(randomBytes(32).toString('hex'))], reloj.ahora);

export const secretosDePrueba = new SecretosNode();

/** Todo lo que necesita IniciarSesion, con una cuenta activa de una sola empresa. */
export function armarSesiones(estado: Credencial['estado'] = 'activa') {
  const reloj = new RelojFalso();
  const exigen = new Set<string>();
  const empresas = new Map<string, string[]>([[CUENTA, [EMPRESA]]]);
  const doble = segundoFactorEnMemoria(reloj, empresas);
  const sesiones = sesionesEnMemoria(
    reloj,
    (c) => exigen.has(c) || doble.factores.has(c),
    empresas,
  );
  const firmador = firmadorDePrueba(reloj);
  const segundoFactor = {
    segundoFactor: doble.repositorio,
    totp: new TotpNode(),
    cifrador: new CifradorAesGcm([randomBytes(32).toString('hex')]),
    secretos: secretosDePrueba,
    firmador,
    reloj,
  };
  const frenos = frenosEnMemoria();
  const hasheador = hasheadorFalso();
  const topes = topesEnMemoria();
  const verificador = verificadorFalso();
  const credenciales = new Map<string, Credencial>([
    [CORREO, { cuentaId: CUENTA, hash: `h:${CONTRASENA}`, estado }],
  ]);
  const dependencias: DependenciasInicio = {
    credenciales: { leer: (c) => Promise.resolve(credenciales.get(c) ?? null) },
    hasheador,
    frenos,
    topes,
    verificador,
    sesiones: sesiones.repositorio,
    firmador,
    secretos: secretosDePrueba,
    reloj,
    desafios: new AbrirDesafio(segundoFactor),
  };
  return {
    reloj,
    sesiones,
    frenos,
    topes,
    verificador,
    hasheador,
    dependencias,
    /** Cuentas que deben dar el código por su rol (#62) y el doble de la base del segundo factor. */
    exigen,
    doble,
    segundoFactor,
  };
}

/** Ningún acceso de soporte abierto (#118). */
export const SIN_SOPORTE = { enCurso: () => Promise.resolve(false) };
