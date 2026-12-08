// no-restricted-globals y no-restricted-properties (seguridad): tokens en el navegador.
export const guardarToken = (token: string): void => {
  localStorage.setItem('token', token);
  window.sessionStorage.setItem('token', token);
};
