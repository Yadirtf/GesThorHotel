import { type ReactNode, useId } from 'react';

import { Boton } from './boton';
import { Dialogo } from './dialogo';

export interface TextosDeAnotar {
  readonly titulo: string;
  /** De quién es: el huésped y su reserva, o la empresa y la sede. */
  readonly deQuien: string;
  readonly pie: string;
  readonly boton: string;
  readonly enviando: string;
  /** Quita algo en vez de anotarlo. */
  readonly peligro?: boolean;
}

export interface MomentoDeAnotar {
  readonly abriendo: boolean;
  readonly enviando: boolean;
  readonly duda: boolean;
  readonly faltaCaja: boolean;
}

/** Marco de lo que se anota y no se edita: el botón dice el valor, y lo que ya se mandó queda fijo hasta saber si quedó. */
export function MarcoAnotar({
  textos,
  momento,
  terminal,
  aviso,
  alCerrar,
  alEnviar,
  children,
}: {
  readonly textos: TextosDeAnotar;
  readonly momento: MomentoDeAnotar;
  /** Ya no hay nada que mandar: solo queda volver. */
  readonly terminal: boolean;
  readonly aviso: ReactNode;
  readonly alCerrar: () => void;
  readonly alEnviar: (formulario: HTMLFormElement) => void;
  readonly children: ReactNode;
}) {
  const id = useId();
  const ocupado = momento.enviando || momento.abriendo;
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      bloqueado={ocupado}
      titulo={textos.titulo}
      descripcion={textos.deQuien}
      acciones={<Acciones formulario={id} {...{ textos, momento, terminal, ocupado, alCerrar }} />}
    >
      <form
        id={id}
        noValidate
        className="space-y-5"
        onSubmit={(evento) => {
          evento.preventDefault();
          alEnviar(evento.currentTarget);
        }}
      >
        {aviso}
        {terminal ? null : (
          <>
            {/* Ya se mandó: se reintenta lo mismo. */}
            <fieldset disabled={momento.duda || ocupado} className="min-w-0 space-y-5">
              {children}
            </fieldset>
            <p className="text-detalle text-texto-suave">{textos.pie}</p>
          </>
        )}
      </form>
    </Dialogo>
  );
}

const Acciones = ({
  formulario,
  textos,
  momento,
  terminal,
  ocupado,
  alCerrar,
}: Pick<Parameters<typeof MarcoAnotar>[0], 'textos' | 'momento' | 'terminal' | 'alCerrar'> & {
  readonly formulario: string;
  readonly ocupado: boolean;
}) => (
  <>
    <Boton variante="secundario" disabled={ocupado} onClick={alCerrar}>
      Volver
    </Boton>
    {terminal ? null : (
      <Boton
        type="submit"
        form={formulario}
        variante={textos.peligro ? 'peligro' : 'primario'}
        cargando={ocupado}
      >
        {textoBoton(textos, momento)}
      </Boton>
    )}
  </>
);

function textoBoton({ boton, enviando }: TextosDeAnotar, momento: MomentoDeAnotar): string {
  if (momento.abriendo) return 'Abriendo tu caja…';
  if (momento.enviando) return enviando;
  if (momento.duda) return 'Reintentar';
  return momento.faltaCaja
    ? `Abrir caja y ${boton.charAt(0).toLowerCase()}${boton.slice(1)}`
    : boton;
}
