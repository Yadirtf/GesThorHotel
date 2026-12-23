import { textoDia } from '@/compartido/dominio/textos-tiempo';
import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { type Confirmacion, DialogoConfirmar } from '@/compartido/ui/dialogo-confirmar';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import {
  type CortesiaEscrita,
  type Hotel,
  hoyEnColombia,
  MAXIMO_MOTIVO,
  ultimoDiaDe,
} from '../dominio/cortesia';
import { AvisoError } from './aviso-error';
import { CampoDondeYQue, CamposTiempo } from './campos-cortesia';
import { loQueNecesita, nombreModulo } from './textos-cortesias';
import { useDarCortesia } from './use-dar-cortesia';

export interface PropiedadesFormularioCortesia {
  readonly hotel: Hotel;
  readonly alDar: (hotel: Hotel, dada: CortesiaEscrita) => void;
  readonly alPendiente: (pendiente: boolean) => void;
}

function confirmacionDe(
  { sedeId, modulo, origen }: CortesiaEscrita,
  { razonSocial, sedes }: Hotel,
  hasta: string,
): Confirmacion {
  const conEl = loQueNecesita(modulo);
  const incluye = conEl ? ` Incluye ${conEl}, si la sede no lo tiene hasta esa fecha.` : '';
  const sede = sedes.find((s) => s.sedeId === sedeId)?.nombre ?? '';
  return {
    titulo: `¿Dar ${nombreModulo(modulo)} de ${origen}?`,
    descripcion: `${razonSocial}, sede ${sede}. Lo podrá usar hasta el ${hasta}.${incluye} No se puede quitar antes desde aquí.`,
    boton: 'Dar el módulo',
    variante: 'primario',
  };
}

export function FormularioCortesia({ hotel, ...resto }: PropiedadesFormularioCortesia) {
  const { refFormulario, ...f } = useDarCortesia({ hotel, ...resto });
  const { escrito, errores } = f;
  const hoy = hoyEnColombia();
  const hasta = textoDia(ultimoDiaDe(escrito.dias, hoy), hoy);
  const poner = (cambio: Partial<CortesiaEscrita>) => {
    f.cambiar((antes) => ({ ...antes, ...cambio }), Object.keys(cambio));
  };
  return (
    <Tarjeta aria-labelledby="titulo-dar" className="space-y-6">
      <h2 id="titulo-dar" className="font-titulo text-subtitulo font-semibold">
        Dar un módulo
      </h2>
      <p className="text-texto-suave">Todos los datos son obligatorios.</p>
      {f.error ? <AvisoError error={f.error} clave={f.intento} /> : null}
      <form ref={refFormulario} noValidate className="space-y-6" onSubmit={f.revisar}>
        <CampoDondeYQue sedes={hotel.sedes} escrito={escrito} errores={errores} poner={poner} />
        <CamposTiempo escrito={escrito} hasta={hasta} poner={poner} />
        <Campo
          etiqueta="¿Por qué se lo das?"
          ayuda="Queda en el registro de GesThorHotel. El hotel no lo ve."
          maxLength={MAXIMO_MOTIVO}
          autoComplete="off"
          aria-required
          value={escrito.motivo}
          error={errores['motivo']}
          onChange={(e) => {
            poner({ motivo: e.target.value });
          }}
        />
        <Boton type="submit" className="w-full sm:w-auto">
          Continuar
        </Boton>
      </form>
      <DialogoConfirmar
        confirmacion={f.confirmando ? confirmacionDe(escrito, hotel, hasta) : null}
        cargando={f.enviando}
        alCancelar={f.cancelar}
        alConfirmar={f.confirmar}
      />
    </Tarjeta>
  );
}
