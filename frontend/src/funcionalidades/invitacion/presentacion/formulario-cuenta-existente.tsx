import { useMutation } from '@tanstack/react-query';
import { useState, type SyntheticEvent } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoContrasena } from '@/compartido/ui/campo-contrasena';

import { useCasosInvitacion } from './contexto-invitacion';
import { AvisoErrorInvitacion } from './aviso-error-invitacion';

export interface PropiedadesFormularioCuentaExistente {
  readonly token: string;
  readonly empresa: string;
  /** Se unió: que entre con su cuenta. */
  readonly alUnirse: (identificador: string) => void;
}

/** Para quien ya trabaja en otro hotel con GesThorHotel: se une con la cuenta que ya tiene. */
export function FormularioCuentaExistente({
  token,
  empresa,
  alUnirse,
}: PropiedadesFormularioCuentaExistente) {
  const casos = useCasosInvitacion();
  const [identificador, setIdentificador] = useState('');
  const [contrasena, setContrasena] = useState('');
  const unir = useMutation({
    mutationFn: () =>
      casos.aceptar({ tipo: 'existente', token, identificador: identificador.trim(), contrasena }),
    onSuccess: (r) => {
      if (r.ok) alUnirse(identificador.trim());
      else if (r.error.tipo === 'credenciales') setContrasena('');
    },
  });
  const error = unir.data?.ok === false ? unir.data.error : null;
  const enviar = (evento: SyntheticEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (identificador.trim() !== '' && contrasena !== '') unir.mutate();
  };
  return (
    <form noValidate onSubmit={enviar} className="space-y-5" aria-label={`Unirme a ${empresa}`}>
      <AvisoErrorInvitacion error={error} />
      <Campo
        etiqueta="Correo o usuario"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={identificador}
        aria-required
        onChange={(evento) => {
          setIdentificador(evento.target.value);
        }}
      />
      <CampoContrasena
        etiqueta="Contraseña"
        autoComplete="current-password"
        value={contrasena}
        aria-required
        onChange={(evento) => {
          setContrasena(evento.target.value);
        }}
      />
      <Boton type="submit" variante="secundario" className="w-full" cargando={unir.isPending}>
        {unir.isPending ? 'Uniéndote…' : `Unirme a ${empresa}`}
      </Boton>
    </form>
  );
}
