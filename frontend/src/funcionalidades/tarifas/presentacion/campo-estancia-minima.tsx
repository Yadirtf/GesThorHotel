import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';

/** Los mismos límites que aplica la API. */
const [MENOR, MAYOR] = [2, 30] as const;
const OPCIONES = [
  { valor: '', texto: 'Sin mínimo' },
  ...Array.from({ length: MAYOR - MENOR + 1 }, (_, i) => ({
    valor: String(MENOR + i),
    texto: textoNoches(MENOR + i),
  })),
];

/** Cuántas noches reserva, como poco, quien entra en la temporada (#79). */
export function CampoEstanciaMinima({
  elegida,
  error,
  alCambiar,
}: {
  readonly elegida: string;
  readonly error: string | undefined;
  readonly alCambiar: (noches: string) => void;
}) {
  return (
    <CampoSeleccion
      etiqueta="Estancia mínima"
      className="sm:max-w-xs"
      opciones={OPCIONES}
      value={elegida}
      error={error}
      ayudaViva
      ayuda={
        elegida
          ? `Quien entre en estas noches debe reservar ${elegida} o más, aunque algunas queden fuera de la temporada. No aplica a quien llega hoy ni a lo ya reservado.`
          : 'Se puede reservar desde una noche.'
      }
      onChange={(e) => {
        alCambiar(e.target.value);
      }}
    />
  );
}
