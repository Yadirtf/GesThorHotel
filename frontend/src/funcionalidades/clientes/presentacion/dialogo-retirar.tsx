import { Aviso } from '@/compartido/ui/aviso';
import { Campo } from '@/compartido/ui/campo';
import { MarcoAnotar } from '@/compartido/ui/marco-anotar';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { MAXIMO_MOTIVO } from '../dominio/cortesia';
import { AvisoError } from './aviso-error';
import { enLista, nombreModulo } from './textos-clientes';
import { type AlRetirar, useRetirar } from './use-retirar';

/** Retirar una prueba o un regalo antes de tiempo (#112). */
export function DialogoRetirar({
  alCerrar,
  ...resto
}: AlRetirar & { readonly alCerrar: () => void }) {
  const { hotel, modulo, sede, alReleer } = resto;
  const r = useRetirar(resto);
  const que = modulo.origen === 'prueba' ? 'la prueba' : 'el regalo';
  return (
    <MarcoAnotar
      textos={{
        titulo: `¿Retirar ${que} de ${nombreModulo(modulo.modulo)}?`,
        deQuien: `${hotel.razonSocial}, sede ${sede.nombre}`,
        pie: 'Queda en el historial con la fecha y el motivo. El hotel no ve el motivo.',
        boton: 'Retirar',
        enviando: 'Retirando…',
        peligro: true,
      }}
      momento={{ abriendo: false, enviando: r.enviando, duda: r.duda, faltaCaja: false }}
      terminal={r.terminal}
      aviso={
        <>
          {r.duda ? (
            <EnDuda key={r.intento} />
          ) : r.error ? (
            <AvisoError error={r.error} clave={r.intento} />
          ) : null}
          {r.terminal ? null : <QueLePasa tambien={r.tambien.map((m) => nombreModulo(m.modulo))} />}
        </>
      }
      alCerrar={() => {
        // Pudo haber quedado aunque la respuesta no llegara.
        if (r.duda) void alReleer();
        alCerrar();
      }}
      alEnviar={r.enviar}
    >
      <Campo
        etiqueta="¿Por qué lo retiras?"
        maxLength={MAXIMO_MOTIVO}
        autoComplete="off"
        aria-required
        value={r.motivo}
        error={r.falta}
        onChange={(e) => {
          r.escribir(e.target.value);
        }}
      />
    </MarcoAnotar>
  );
}

const EnDuda = () => (
  <ZonaEnfocada>
    <Aviso tono="peligro" titulo="No sabemos si quedó retirado">
      Revisa tu internet y toca Reintentar: si ya había quedado, no se hace dos veces.
    </Aviso>
  </ZonaEnfocada>
);

/** Primero lo que cambia. El foco empieza aquí para que se lea antes que el botón. */
function QueLePasa({ tambien }: { readonly tambien: readonly string[] }) {
  const varios = tambien.length > 0;
  return (
    <div tabIndex={-1} data-foco-inicial className="outline-none">
      <Aviso
        tono={varios ? 'advertencia' : 'info'}
        titulo={varios ? `También se retira ${enLista(tambien)}` : 'Deja de usarlo desde ya'}
      >
        {varios
          ? 'No funciona sin este módulo. El hotel deja de usarlos desde ya, pero sigue'
          : 'Sigue'}{' '}
        viendo lo que registró.
      </Aviso>
    </div>
  );
}
