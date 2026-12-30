import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import type { Resultado } from '@gesthor/dominio';

import type { CanalVisita } from '../aplicacion/puertos/canal-visita';
import type { RastroVisita } from '../aplicacion/puertos/rastro-visita';
import type { ServicioSoporte } from '../aplicacion/puertos/servicio-soporte';
import {
  type ErrorEntrar,
  finDeVisita,
  type MotivoFin,
  motivoDeCorte,
  type PedidoDeVisita,
  type Visita,
  type VisitaAbierta,
} from '../dominio/visita';

export interface DependenciasSoporte {
  readonly servicio: ServicioSoporte;
  readonly rastro: RastroVisita;
  readonly canal: CanalVisita;
}

export interface ValorSoporte {
  readonly visita: Visita;
  readonly entrar: (pedido: PedidoDeVisita) => Promise<Resultado<VisitaAbierta, ErrorEntrar>>;
  /** Deja de mirar ya mismo; falta cerrar el acceso y volver a la consola. */
  readonly terminar: (motivo: MotivoFin) => void;
  readonly cerrar: ServicioSoporte['cerrar'];
  /** Ya se volvió a la consola. */
  readonly olvidar: () => void;
  /** El motivo de la última entrada, si se cortó sin querer: la llamada puede seguir. */
  readonly motivoAnterior: (hotelId: string) => string;
  /** Se intentó guardar algo y no salió. */
  readonly rechazado: boolean;
  readonly alEntendido: () => void;
}

const ContextoSoporte = createContext<ValorSoporte | null>(null);
type PedidoDeMotivo = Pick<PedidoDeVisita, 'hotelId' | 'motivo'>;
const NINGUNA: Visita = { estado: 'ninguna' };

/** El acceso no sobrevive a una recarga: lo que quedó abierto se cierra antes de mostrar nada. */
function alAbrir(rastro: RastroVisita): Visita {
  const abierto = rastro.leer();
  return abierto ? { ...abierto, estado: 'saliendo', hotel: null, motivo: 'recargo' } : NINGUNA;
}

function useEstadoSoporte({ servicio, rastro, canal }: DependenciasSoporte): ValorSoporte {
  const [visita, setVisita] = useState(() => alAbrir(rastro));
  const [rechazado, setRechazado] = useState(false);
  const [anterior, setAnterior] = useState<PedidoDeMotivo | null>(null);
  const consultas = useQueryClient();

  const entrar = useCallback(
    async (pedido: PedidoDeVisita) => {
      const r = await servicio.entrar(pedido);
      if (!r.ok) return r;
      const { accesoId, token, hotel } = r.valor;
      const acceso = { accesoId, hotelId: pedido.hotelId, desde: pedido.desde };
      // Lo consultado hasta aquí es del hotel propio: no se mezcla con lo del que se mira, ni al revés.
      consultas.clear();
      canal.abrir(token);
      rastro.guardar(acceso);
      // Sin la contraseña ni el código.
      setAnterior({ hotelId: pedido.hotelId, motivo: pedido.motivo });
      setVisita({ ...acceso, estado: 'mirando', hotel, hasta: finDeVisita(Date.now()) });
      return r;
    },
    [servicio, rastro, canal, consultas],
  );

  const terminar = useCallback(
    (motivo: MotivoFin) => {
      canal.soltar();
      consultas.clear();
      setRechazado(false);
      if (motivo === 'salio') setAnterior(null);
      setVisita((v) => (v.estado === 'mirando' ? { ...v, estado: 'saliendo', motivo } : v));
    },
    [canal, consultas],
  );

  const olvidar = useCallback(() => {
    canal.soltar();
    rastro.guardar(null);
    setVisita(NINGUNA);
  }, [canal, rastro]);

  const hasta = visita.estado === 'mirando' ? visita.hasta : null;
  useEffect(() => {
    if (hasta === null) return;
    return canal.escuchar((suceso) => {
      if (suceso === 'terminada') terminar(motivoDeCorte(hasta, Date.now()));
      else setRechazado(true);
    });
  }, [canal, hasta, terminar]);

  return useMemo(
    () => ({
      visita,
      entrar,
      terminar,
      cerrar: servicio.cerrar,
      olvidar,
      motivoAnterior: (hotelId) => (anterior?.hotelId === hotelId ? anterior.motivo : ''),
      rechazado,
      alEntendido: () => {
        setRechazado(false);
      },
    }),
    [visita, entrar, terminar, servicio, olvidar, anterior, rechazado],
  );
}

/** Punto de inyección y dueño de la visita de soporte de esta pestaña (#118). */
export function ProveedorSoporte({
  dependencias,
  children,
}: {
  readonly dependencias: DependenciasSoporte;
  readonly children: ReactNode;
}) {
  return <ContextoSoporte value={useEstadoSoporte(dependencias)}>{children}</ContextoSoporte>;
}

export function useSoporte(): ValorSoporte {
  const valor = useContext(ContextoSoporte);
  if (!valor) throw new Error('Falta <ProveedorSoporte>: inyecta el servicio desde app/.');
  return valor;
}

/** El hotel que se está mirando; null si se trabaja en el propio. */
export function useVisita(): Extract<Visita, { estado: 'mirando' }> | null {
  const { visita } = useSoporte();
  return visita.estado === 'mirando' ? visita : null;
}
