import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import type { ErroresPorCampo } from '@/compartido/ui/use-campos-formulario';

import { type CortesiaEscrita, type Hotel, modulosParaDar } from '../dominio/cortesia';
import { loQueNecesita } from './textos-cortesias';

const ORIGENES = [
  { valor: 'prueba', texto: 'Una prueba' },
  { valor: 'regalo', texto: 'Un regalo' },
] as const;
const DIAS = ['7', '15', '30'].map((valor) => ({ valor, texto: `${valor} días` }));

interface PropiedadesCampos {
  readonly escrito: CortesiaEscrita;
  readonly errores: ErroresPorCampo;
  readonly poner: (cambio: Partial<CortesiaEscrita>) => void;
}

/** En qué sede y qué módulo. Con una sola sede no se pregunta. */
export function CampoDondeYQue({
  sedes,
  escrito,
  errores,
  poner,
}: PropiedadesCampos & Pick<Hotel, 'sedes'>) {
  const lista = loQueNecesita(escrito.modulo);
  return (
    <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
      {sedes.length > 1 ? (
        <CampoSeleccion
          etiqueta="Sede"
          indicacion="Elige la sede"
          opciones={sedes.map((s) => ({ valor: s.sedeId, texto: s.nombre }))}
          value={escrito.sedeId}
          error={errores['sedeId']}
          onChange={(e) => {
            poner({ sedeId: e.target.value });
          }}
        />
      ) : null}
      <CampoSeleccion
        etiqueta="Módulo"
        indicacion="Elige el módulo"
        opciones={modulosParaDar().map((m) => ({ valor: m.codigo, texto: m.nombre }))}
        ayuda={
          lista
            ? `Necesita ${lista}: se da junto si la sede no lo tiene hasta esa fecha.`
            : undefined
        }
        ayudaViva
        value={escrito.modulo}
        error={errores['modulo']}
        onChange={(e) => {
          poner({ modulo: e.target.value });
        }}
      />
    </div>
  );
}

/** Prueba o regalo, y cuántos días. */
export function CamposTiempo({
  escrito,
  hasta,
  poner,
}: Omit<PropiedadesCampos, 'errores'> & { readonly hasta: string }) {
  return (
    <>
      <GrupoOpciones
        titulo="¿Qué le das?"
        ayuda="La prueba de un módulo se da una sola vez a cada hotel. Para darle más días, usa un regalo."
        opciones={ORIGENES}
        elegida={escrito.origen}
        alElegir={(origen) => {
          poner({ origen });
        }}
      />
      <GrupoOpciones
        titulo="¿Cuántos días?"
        ayuda={`Contando hoy, sirve hasta el ${hasta}, inclusive.`}
        opciones={DIAS}
        elegida={String(escrito.dias)}
        alElegir={(dias) => {
          poner({ dias: Number(dias) });
        }}
      />
    </>
  );
}
