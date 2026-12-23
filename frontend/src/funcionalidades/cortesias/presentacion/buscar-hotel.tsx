import { useRef, useState } from 'react';

import { verNit, type VistaNit } from '@/compartido/ui/vista-nit';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import { Tarjeta } from '@/compartido/ui/tarjeta';

function ayudaDe(vista: VistaNit): string {
  if (vista.estado === 'digito-incorrecto') {
    return `Para ese número, el dígito de verificación es ${vista.esperado}.`;
  }
  if (vista.estado !== 'valido') return 'Con o sin el dígito de verificación.';
  return vista.sinUltimoDigito
    ? `¿El último es el dígito de verificación? Entonces el NIT es ${vista.sinUltimoDigito}: borra el último.`
    : `NIT ${vista.legible}`;
}

function errorDe(vista: VistaNit): string {
  if (vista.estado === 'vacio') return 'Escribe el NIT del hotel';
  return vista.estado === 'digito-incorrecto'
    ? `El dígito de verificación no coincide: debe ser ${vista.esperado}`
    : 'Revisa el NIT: está incompleto o tiene algo que no es un número';
}

/** El NIT exacto: aquí no hay una lista de hoteles. */
export function BuscarHotel({
  buscando,
  alBuscar,
}: {
  readonly buscando: boolean;
  readonly alBuscar: (nit: string) => void;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const [nit, setNit] = useState('');
  const [error, setError] = useState<string>();
  const vista = verNit(nit);
  return (
    <Tarjeta aria-label="Buscar un hotel">
      <form
        ref={formulario}
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          if (buscando) return;
          if (vista.estado === 'valido') {
            alBuscar(nit);
            return;
          }
          setError(errorDe(vista));
          enfocarPrimerError(formulario.current);
        }}
      >
        <Campo
          etiqueta="NIT del hotel"
          ayuda={ayudaDe(vista)}
          ayudaViva
          inputMode="numeric"
          autoComplete="off"
          aria-required
          value={nit}
          error={error}
          onChange={(evento) => {
            setNit(evento.target.value);
            setError(undefined);
          }}
          accesorio={
            <Boton type="submit" variante="secundario" cargando={buscando}>
              {buscando ? 'Buscando…' : 'Buscar'}
            </Boton>
          }
        />
      </form>
    </Tarjeta>
  );
}
