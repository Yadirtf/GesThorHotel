import { ConsultarHoja } from '../../../src/modulos/reservas/aplicacion/consultar-hoja';
import { FirmarLlegada } from '../../../src/modulos/reservas/aplicacion/firmar-llegada';
import type {
  FirmaGuardada,
  LecturaDeFirma,
  QuienFirma,
  RepositorioFirmas,
  VistaDeFirma,
} from '../../../src/modulos/reservas/aplicacion/puertos/firmas';
import { VerFirma } from '../../../src/modulos/reservas/aplicacion/ver-firma';
import { ProtectorFirmasNode } from '../../../src/modulos/reservas/infraestructura/protector-firmas-node';
import { llegadasEnMemoria } from './llegadas-en-memoria';
import { ANA } from './reservas-en-memoria';

/** La firma de llegada sobre la sede en memoria (#98), con el cifrado de verdad. */
export function firmasEnMemoria(ahora?: string) {
  const sede = llegadasEnMemoria(ahora);
  const quienes = new Map<string, QuienFirma>([
    [ANA, { nombre: 'Ana Pérez', autoriza: true, cubreFirma: true, numeroAutorizacion: 1 }],
  ]);
  const guardadas = new Map<string, FirmaGuardada>();
  const lectura: LecturaDeFirma = {
    deReserva: (id) => {
      const i = sede.reservas.findIndex((r) => r.reservaId === id);
      const [reserva, ocupacion] = [sede.reservas[i], sede.ocupaciones[i]];
      return Promise.resolve(
        reserva && ocupacion ? { reserva, habitacionId: ocupacion.habitacionId, version: 1 } : null,
      );
    },
    firmada: (llegadaId) => Promise.resolve(guardadas.get(llegadaId) ?? null),
    quien: (id) => Promise.resolve(quienes.get(id) ?? null),
    lugar: (id) => Promise.resolve({ sede: 'Centro', habitacion: id.slice(-3) }),
  };
  const vista: VistaDeFirma = {
    ...lectura,
    firma: (llegadaId) => Promise.resolve(guardadas.get(llegadaId) ?? null),
    registrar: (evento) => Promise.resolve(void sede.eventos.push(evento)),
  };
  const repositorio: RepositorioFirmas = {
    leer: (_, trabajo) => trabajo(lectura),
    constatar: (_, trabajo) => trabajo(vista),
    cambiar: (_, trabajo) =>
      trabajo({
        ...vista,
        guardar: (llegadaId, _autorizacion, cifrada) => {
          const reserva = sede.reservas.find((r) => r.llegada?.llegadaId === llegadaId)!;
          const registradaEn = sede.reloj.ahora();
          const { reservaId } = reserva;
          const huespedId = reserva.llegada!.huespedId!;
          guardadas.set(llegadaId, { ...cifrada, reservaId, huespedId, registradaEn });
          return Promise.resolve(registradaEn);
        },
      }),
  };
  const armar = (protector: ProtectorFirmasNode | null) => ({
    consultar: new ConsultarHoja(repositorio, protector, sede.reloj),
    firmar: new FirmarLlegada(repositorio, protector, sede.reloj),
    ver: new VerFirma(repositorio, protector, sede.reloj),
  });
  const conLlave = armar(new ProtectorFirmasNode(['ab'.repeat(32)]));
  return { ...sede, quienes, guardadas, firmas: conLlave, sinLlave: armar(null) };
}

/** Una firma que se ve: una línea que cruza el recuadro. */
export const TRAZO = {
  tipo: 'trazo' as const,
  trazos: [
    [100, 250, 150, 240, 200, 260, 250, 230, 300, 270, 350, 220],
    [500, 100, 520, 400],
  ],
};
