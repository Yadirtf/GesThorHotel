import { useState } from 'react';

import {
  cargosPorRepartir,
  convieneInvertir,
  estaDividida,
  hospedajeAparte,
  iguales,
  partesIguales,
  type PedidoDeReparto,
  type Porcentajes,
  quedanAFavor,
  recortar,
  type RepartoDeCargo,
  saldosCon,
  todoEn,
} from '../dominio/cuentas';
import type { Folio } from '../dominio/folio';
import type { Anotar } from './use-anotar';

export type Modo = 'aparte' | 'iguales' | 'cargo' | 'una';
export const HOSPEDAJE = 'hospedaje';
const claveDe = (consumoId: string | null): string => consumoId ?? HOSPEDAJE;

export interface PropiedadesReparto {
  readonly anotar: Anotar<PedidoDeReparto>;
  readonly folio: Folio;
  readonly reservaId: string;
}

const conPedido = (cargos: readonly RepartoDeCargo[]): PorCargo =>
  Object.fromEntries(cargos.map((c) => [claveDe(c.consumoId), c.porcentajes]));

type PorCargo = Readonly<Record<string, Porcentajes>>;

/** Cada cargo con quién lo pagaría según lo elegido. */
function cargosCon(folio: Folio, modo: Modo | null, cuantas: number, porCargo: PorCargo) {
  const aparte = conPedido(hospedajeAparte(folio, convieneInvertir(folio)));
  return cargosPorRepartir(folio).map((cargo) => {
    const clave = claveDe(cargo.consumoId);
    const nuevos: Readonly<Record<Modo, Porcentajes>> = {
      aparte: aparte[clave] ?? cargo.porcentajes,
      iguales: partesIguales(cuantas),
      cargo: porCargo[clave] ?? cargo.porcentajes,
      una: todoEn(1),
    };
    const antes = cargo.porcentajes;
    return { ...cargo, clave, antes, porcentajes: modo === null ? antes : nuevos[modo] };
  });
}

function queFalta(modo: Modo | null, cambian: number, dividida: boolean): string | undefined {
  if (modo === null) return 'Elige cómo la dividen';
  if (cambian > 0) return undefined;
  return dividida
    ? 'Aún no has cambiado nada'
    : 'Todo sigue en la Cuenta 1. Pasa al menos un cargo a otra cuenta.';
}

/** Cómo la dividen y qué se eligió en cada cargo. */
function useEleccion(folio: Folio, previo: PedidoDeReparto | undefined) {
  const dividida = estaDividida(folio);
  const [modo, setModo] = useState<Modo | null>(previo || dividida ? 'cargo' : null);
  const [cuantas, setCuantas] = useState(() =>
    Math.max(2, folio.cuentas.length, ...(previo?.cargos.map((c) => c.porcentajes.length) ?? [])),
  );
  /** Lo que se cambió de cada cargo; el resto sigue como está. */
  const [porCargo, setPorCargo] = useState(() => conPedido(previo?.cargos ?? []));
  /** Ya se tocó algún cargo: lo elegido a mano no se cambia por lo que proponga otro modo. */
  const [aMano, setAMano] = useState(Boolean(previo));
  /** Se quitaron cuentas que pagaban algo. */
  const [volvieron, setVolvieron] = useState(false);
  const cargos = cargosCon(folio, modo, cuantas, porCargo);
  return {
    ...{ modo, cuantas, cargos, volvieron, dividida },
    elegirModo: (nuevo: Modo) => {
      // «Cargo por cargo» parte de lo que se estaba viendo.
      if (nuevo === 'cargo' && !aMano && (modo === 'aparte' || modo === 'iguales')) {
        setPorCargo(conPedido(cargos));
      }
      setModo(nuevo);
    },
    elegirCuantas: (nuevas: number) => {
      const previos = cargosCon(folio, 'cargo', cuantas, porCargo).map((c) => ({
        ...{ consumoId: c.consumoId, antes: c.porcentajes },
        porcentajes: recortar(c.porcentajes, cuantas, nuevas),
      }));
      setCuantas(nuevas);
      setPorCargo(conPedido(previos));
      setVolvieron(
        previos.some(
          (c) =>
            c.antes.slice(nuevas).some((p) => p > 0) &&
            !iguales(c.porcentajes, partesIguales(nuevas)),
        ),
      );
    },
    repartir: (clave: string, porcentajes: Porcentajes) => {
      setAMano(true);
      setPorCargo((previos) => ({ ...previos, [clave]: porcentajes }));
    },
  };
}

/** Quién paga cada cargo, mientras se decide. */
export function useReparto({ anotar, folio, reservaId }: PropiedadesReparto) {
  const previo = anotar.intento?.pedido;
  const eleccion = useEleccion(folio, previo);
  const { modo, cargos, dividida } = eleccion;
  const [movimientoId] = useState(() => previo?.movimientoId ?? crypto.randomUUID());
  const [versionVista] = useState(previo?.versionVista ?? folio.versionReparto);
  const [revisar, setRevisar] = useState(false);

  const cambian = cargos.filter((c) => !iguales(c.antes, c.porcentajes));
  const quedan = saldosCon(folio, cargos);
  const aFavor = quedanAFavor(folio, quedan);
  const error = queFalta(modo, cambian.length, dividida);
  return {
    ...eleccion,
    aFavor,
    /** El hospedaje se queda en la 1, que ya tiene pagos. */
    invertida: modo === 'aparte' && convieneInvertir(folio),
    /** La 1 y las que pagarían algo o tienen saldo. */
    quedan:
      modo === null
        ? []
        : quedan.filter(
            ({ numero, saldo }) =>
              numero === 1 ||
              !saldo.esCero() ||
              cargos.some((c) => (c.porcentajes[numero - 1] ?? 0) > 0),
          ),
    ...{ revisar, error: revisar ? error : undefined },
    /** Otra persona la dividió con el diálogo abierto. */
    cambio: !previo && folio.versionReparto !== versionVista,
    confirmar: (): boolean => {
      if (error !== undefined || aFavor.length > 0) {
        setRevisar(true);
        return false;
      }
      anotar.enviar({
        ...{ movimientoId, reservaId, versionVista },
        cargos: cambian.map(({ consumoId, porcentajes }) => ({ consumoId, porcentajes })),
      });
      return true;
    },
  };
}
