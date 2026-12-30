import type { Fecha } from '@gesthor/dominio';

import { GraficaColumnas } from '@/compartido/ui/grafica-columnas';
import { Plegable } from '@/compartido/ui/plegable';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { useMedio } from '@/compartido/ui/use-medio';

import { MAXIMO_POR_DIA, porDia, porMes } from '../dominio/filas';
import { type DiaDeOcupacion, diaMasLleno } from '../dominio/ocupacion';
import { ListaDias, TablaDias } from './detalle-dias';
import { extremoDeFila, textoMasLleno } from './textos-ocupacion';

/** Con menos no se ve ninguna forma: basta la lista. */
const MINIMO_EN_GRAFICA = 7;
const MINIMO_MESES = 3;

/** La forma del periodo (fines de semana llenos, días vacíos) y, debajo, las mismas cifras escritas. */
export function DiaPorDia({
  dias,
  noche,
  alVerMes,
}: {
  readonly dias: readonly DiaDeOcupacion[];
  readonly noche: Fecha;
  readonly alVerMes: (dia: Fecha) => void;
}) {
  const cabeLaTabla = useMedio('(min-width: 80rem)');
  const esMes = dias.length > MAXIMO_POR_DIA;
  const filas = esMes ? porMes(dias) : porDia(dias);
  const [primera, ultima] = [filas[0], filas.at(-1)];
  if (!primera || !ultima) return null;
  const masLleno = diaMasLleno(dias);
  const titulo = esMes ? 'Mes por mes' : 'Día por día';
  const detalle = { filas, noche, alVerMes };
  return (
    <Tarjeta className="space-y-4">
      <div>
        <h2 className="font-titulo text-subtitulo font-semibold">{titulo}</h2>
        <p className="text-texto-suave">
          Ocupación de cada {esMes ? 'mes' : 'día'}.{' '}
          {masLleno ? textoMasLleno(masLleno, noche) : ''}
        </p>
      </div>
      {filas.length >= (esMes ? MINIMO_MESES : MINIMO_EN_GRAFICA) ? (
        <GraficaColumnas
          primera={extremoDeFila(primera, noche)}
          ultima={extremoDeFila(ultima, noche)}
          columnas={filas.map((f) => ({
            ...{ clave: f.fecha, parte: f.vendidas, entero: f.habitaciones },
            tramo: f.nota === 'por-venir' || f.nota === 'con-por-venir' ? f.nota : 'pasado',
          }))}
        />
      ) : null}
      {cabeLaTabla ? (
        <TablaDias {...detalle} />
      ) : (
        <Plegable resumen={esMes ? 'Ver mes por mes' : 'Ver día por día'}>
          <ListaDias {...detalle} />
        </Plegable>
      )}
    </Tarjeta>
  );
}
