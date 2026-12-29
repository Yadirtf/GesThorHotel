import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import type { Reserva } from '@/funcionalidades/reservas';

import { cargosPorRepartir, estaDividida } from '../dominio/cuentas';
import { devueltoDe, type Folio, sinCuenta } from '../dominio/folio';
import { Renglones } from './renglones';
import { cargos, pagos } from './textos-folio';
import type { Acciones } from './use-acciones';

interface PropiedadesContenido {
  readonly folio: Folio;
  readonly reserva: Reserva;
  /** Entró con PIN: mira, pero no anula ni divide. */
  readonly alPedirContrasena: (() => void) | null;
  readonly puedeAnularPagos: boolean;
  readonly alAnular: Acciones['abrirAnular'];
  readonly alDividir: () => void;
}

/** De qué se compone el saldo. */
export function Contenido({
  folio,
  reserva,
  alPedirContrasena,
  puedeAnularPagos,
  alAnular,
  alDividir,
}: PropiedadesContenido) {
  const { cancelacion, entrada } = reserva;
  const noLlego = cancelacion?.motivo === 'no-show';
  const vigentes = folio.movimientos.filter(({ anulado }) => !anulado);
  const hayConsumo = !folio.cierre && vigentes.some(({ tipo }) => tipo === 'consumo');
  const hayPago = vigentes.some(({ tipo }) => tipo !== 'consumo');
  // Después del check-out los cargos no cambian.
  const cerrada = folio.cierre !== null;
  const seReparte = !cerrada && cargosPorRepartir(folio).length > 0;
  const conPin = alPedirContrasena !== null;
  return sinCuenta(folio) ? (
    <Aviso tono="info" titulo="No hay nada por cobrar">
      <p>{noLlego ? 'El huésped no llegó y no se cobra.' : 'La reserva se canceló sin cobro.'}</p>
    </Aviso>
  ) : (
    <>
      <Renglones
        titulo="Cargos"
        renglones={cargos(folio, noLlego)}
        vacio="No hay cargos."
        alAnular={conPin || cerrada ? null : alAnular}
      >
        {conPin || !seReparte ? null : (
          <Boton
            variante="fantasma"
            className="-ml-(--relleno-control) text-left whitespace-normal"
            onClick={alDividir}
          >
            {estaDividida(folio) ? 'Cambiar quién paga' : 'Dividir la cuenta'}
          </Boton>
        )}
      </Renglones>
      <Renglones
        titulo="Pagos"
        renglones={pagos(folio, entrada)}
        vacio="Aún no hay pagos."
        alAnular={conPin || !puedeAnularPagos ? null : alAnular}
      >
        {!conPin && !puedeAnularPagos && hayPago ? (
          <QuienAnula seDevolvio={!devueltoDe(folio).esCero()} />
        ) : null}
      </Renglones>
      {alPedirContrasena && (seReparte || (puedeAnularPagos && hayPago)) ? (
        <ConContrasena alPedir={alPedirContrasena}>
          {cerrada
            ? 'anular un pago'
            : `${hayConsumo || puedeAnularPagos ? 'anular algo o ' : ''}dividir la cuenta`}
        </ConContrasena>
      ) : null}
    </>
  );
}

const ConContrasena = ({
  alPedir,
  children,
}: {
  readonly alPedir: () => void;
  readonly children: string;
}) => (
  <p className="flex flex-wrap items-center gap-x-2 text-detalle text-texto-suave">
    Para {children}, entra con tu contraseña.
    <Boton variante="fantasma" onClick={alPedir}>
      Entrar con contraseña
    </Boton>
  </p>
);

const QuienAnula = ({ seDevolvio }: { readonly seDevolvio: boolean }) => (
  <p className="text-detalle text-texto-suave">
    Si un pago{seDevolvio ? ' o una devolución' : ''} quedó mal, pídele al dueño o al administrador
    que lo anule.
  </p>
);
