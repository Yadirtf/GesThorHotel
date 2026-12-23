import { useQuery } from '@tanstack/react-query';

import { Aviso } from '@/compartido/ui/aviso';

import { type AvisoModulo, hoyEnColombia } from '../dominio/cortesia';
import { useCortesias } from './contexto-cortesias';
import { textoAviso } from './textos-cortesias';

const QUE_PASA = {
  'por-vencer': 'Después podrás ver lo que registraste, pero no cambiarlo.',
  vencido: 'Puedes ver lo que registraste, pero no cambiarlo.',
} as const;

/**
 * En Inicio, para el dueño: qué prueba o regalo termina pronto o acaba de terminar (#74). Un solo aviso para todos, y
 * si no se pudo consultar no estorba: Inicio sirve igual.
 */
export function AvisosDeModulos({
  sedes,
}: {
  readonly sedes: readonly { readonly sedeId: string; readonly nombre: string }[];
}) {
  const { avisos } = useCortesias();
  const { data } = useQuery({ queryKey: ['cortesias', 'avisos'], queryFn: avisos });
  if (!data?.ok) return null;
  const [primero, ...resto] = data.valor;
  if (!primero) return null;
  const hoy = hoyEnColombia();
  // Con una sola sede, decir en cuál sobra.
  const nombre = (sedeId: string) =>
    sedes.length > 1 ? (sedes.find((s) => s.sedeId === sedeId)?.nombre ?? null) : null;
  const texto = (aviso: AvisoModulo) => textoAviso(aviso, nombre(aviso.sedeId), hoy);
  if (resto.length === 0) {
    return (
      <Aviso tono="info" titulo={texto(primero)}>
        {QUE_PASA[primero.tipo]}
      </Aviso>
    );
  }
  return (
    <Aviso tono="info" titulo="Tus módulos de prueba y de regalo">
      <ul className="list-disc space-y-1 pl-5">
        {data.valor.map((aviso) => (
          <li key={`${aviso.sedeId} ${aviso.modulo}`}>{texto(aviso)}</li>
        ))}
      </ul>
      <p className="mt-2">Cuando uno termina, puedes ver lo que registraste, pero no cambiarlo.</p>
    </Aviso>
  );
}
