import { Aviso } from './aviso';
import type { SaldoVisto } from './use-saldo-visto';
import { ZonaEnfocada } from './zona-enfocada';

/** Otro equipo cambió el saldo con el diálogo abierto. Si ya se iba a mandar, toma el foco para que se lea. */
export function AvisoSaldoCambio({
  saldo: { avisar, detenido },
  titulo,
  detalle,
}: {
  readonly saldo: SaldoVisto;
  readonly titulo: string;
  readonly detalle: string;
}) {
  if (!avisar) return null;
  const aviso = (
    <Aviso tono="advertencia" titulo={titulo}>
      <p>{detalle}</p>
    </Aviso>
  );
  return detenido === 0 ? aviso : <ZonaEnfocada key={detenido}>{aviso}</ZonaEnfocada>;
}
