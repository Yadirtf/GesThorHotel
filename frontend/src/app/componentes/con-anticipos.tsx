import type { ReactNode } from 'react';

import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { ListaSinAnticipo, porPedir, useSinAnticipo } from '@/funcionalidades/folios';
import { hoyEnElHotel, type VistaSinAnticipo } from '@/funcionalidades/reservas';
import { useSesion } from '@/funcionalidades/sesion';

import { EnlaceCuenta, type Registrar } from './enlace-cuenta';
import { EnlaceGrupo } from './enlaces-grupo';

interface Anticipos {
  /** Qué registrarle; null si no le falta, o si no se sabe. */
  readonly registrar: (reservaId: string) => Registrar | null;
  readonly marca: (reservaId: string) => ReactNode;
  readonly faltaAlGrupo: (grupoId: string) => boolean;
  /** null: quien mira no atiende las cuentas. */
  readonly vista: VistaSinAnticipo | null;
}

/** Lee a quién le falta el anticipo, para marcarlo donde se vea. Con PIN no se sabe, y no se dice nada. */
export function ConAnticipos({
  sede: { sedeId, permisos },
  children,
}: Pick<AccesoListo, 'sede'> & { readonly children: (anticipos: Anticipos) => ReactNode }) {
  const { sesion } = useSesion();
  const conPin = sesion.estado === 'activa' && sesion.perfil.conPin;
  const puede = !conPin && permisos.includes('folios.gestionar');
  const consulta = useSinAnticipo(sedeId, puede);
  const { reservas = [], hayMas = true } = consulta.lista ?? {};
  const hoy = hoyEnElHotel();
  const porId = new Map(reservas.map((r) => [r.reservaId, r]));
  const registrar = (reservaId: string): Registrar | null => {
    const falta = porId.get(reservaId);
    // El día que llega ya no es un anticipo.
    return falta ? (falta.entrada > hoy ? 'anticipo' : 'pago') : null;
  };
  return children({
    registrar,
    marca: (reservaId) =>
      porId.has(reservaId) ? (
        <InsigniaEstado tono="advertencia">Sin anticipo</InsigniaEstado>
      ) : null,
    faltaAlGrupo: (grupoId) => reservas.some(({ grupo }) => grupo?.grupoId === grupoId),
    vista: puede
      ? {
          cantidad: hayMas ? null : porPedir(reservas).length,
          lista: (
            <ListaSinAnticipo
              consulta={consulta}
              enlaceCuenta={(reserva) => (
                <EnlaceCuenta
                  reserva={reserva}
                  registrar={registrar(reserva.reservaId)}
                  deReservas="sin-anticipo"
                />
              )}
              enlaceGrupo={(grupo) => <EnlaceGrupo grupo={grupo} deReservas="sin-anticipo" />}
            />
          ),
        }
      : null,
  });
}
