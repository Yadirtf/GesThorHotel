import { textoHora } from '@/compartido/dominio/textos-tiempo';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { GrupoOpciones } from '@/compartido/ui/grupo-opciones';
import { FilaCampos, SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import type { Campos, PoliticasElegidas } from '../dominio/politicas';

interface PropiedadesCampos {
  readonly elegidas: PoliticasElegidas;
  readonly errores: Campos;
  readonly cambiar: (
    siguiente: (previo: PoliticasElegidas) => PoliticasElegidas,
    campos: readonly string[],
  ) => void;
  readonly alSalir: (campos: readonly string[]) => void;
}

const HORAS = Array.from({ length: 24 }, (_, n) => {
  const valor = `${String(n).padStart(2, '0')}:00`;
  return { valor, texto: textoHora(valor) };
});
const SI_NO = [
  { valor: 'si', texto: 'Sí' },
  { valor: 'no', texto: 'No' },
] as const;
const COBRA = [
  { valor: 'no', texto: 'No, no cobro' },
  { valor: 'si', texto: 'Sí, el 20 % del total' },
] as const;
const PLAZOS = [
  { valor: '0', texto: 'Hasta el check-in' },
  { valor: '1', texto: '1 día antes' },
  { valor: '3', texto: '3 días antes' },
  { valor: '7', texto: '7 días antes' },
] as const;

/** Las dos horas dependen una de la otra: al tocar una, el error de ambas deja de valer. */
const DE_HORAS = ['horaEntrada', 'horaSalida'] as const;

export function SeccionHorarios({ elegidas, errores, cambiar, alSalir }: PropiedadesCampos) {
  const hora = (campo: (typeof DE_HORAS)[number], etiqueta: string) => (
    <CampoSeleccion
      etiqueta={etiqueta}
      opciones={HORAS}
      value={elegidas[campo]}
      error={errores[campo]}
      onBlur={() => {
        // Quien acaba de cambiar el check-in va por el check-out: aún no es un error.
        if (campo === 'horaSalida') alSalir(DE_HORAS);
      }}
      onChange={(e) => {
        cambiar((previo) => ({ ...previo, [campo]: e.target.value }), DE_HORAS);
      }}
    />
  );
  return (
    <SeccionFormulario titulo="Horarios">
      <FilaCampos>
        {hora('horaEntrada', 'Check-in desde')}
        {hora('horaSalida', 'Check-out hasta')}
      </FilaCampos>
    </SeccionFormulario>
  );
}

export function SeccionCancelacion({ elegidas, cambiar }: PropiedadesCampos) {
  return (
    <SeccionFormulario titulo="Cancelación">
      <GrupoOpciones
        titulo="¿Cobras si el huésped cancela tarde o no llega?"
        ayuda="La ley permite cobrar el 20 % del valor total de la reserva."
        opciones={COBRA}
        elegida={elegidas.cobra}
        alElegir={(cobra) => {
          cambiar((previo) => ({ ...previo, cobra }), []);
        }}
      />
      {elegidas.cobra === 'si' ? (
        <GrupoOpciones
          titulo="¿Hasta cuándo puede cancelar gratis?"
          ayuda="Se cuenta desde la hora de check-in del día de llegada."
          opciones={PLAZOS}
          elegida={elegidas.dias}
          alElegir={(dias) => {
            cambiar((previo) => ({ ...previo, dias }), []);
          }}
        />
      ) : null}
    </SeccionFormulario>
  );
}

export function SeccionNinosYMascotas({ elegidas, cambiar }: PropiedadesCampos) {
  return (
    <SeccionFormulario titulo="Niños y mascotas">
      <GrupoOpciones
        titulo="¿Recibes niños?"
        ayuda="Cada niño cuenta como una persona en el precio."
        opciones={SI_NO}
        elegida={elegidas.ninos}
        alElegir={(ninos) => {
          cambiar((previo) => ({ ...previo, ninos }), []);
        }}
      />
      <GrupoOpciones
        titulo="¿Recibes mascotas?"
        ayuda="Los perros guía y de asistencia siempre pueden entrar: lo exige la ley."
        opciones={SI_NO}
        elegida={elegidas.mascotas}
        alElegir={(mascotas) => {
          cambiar((previo) => ({ ...previo, mascotas }), []);
        }}
      />
    </SeccionFormulario>
  );
}
