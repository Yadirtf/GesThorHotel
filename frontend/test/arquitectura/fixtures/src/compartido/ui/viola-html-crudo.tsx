// no-restricted-syntax (seguridad): HTML crudo abre la puerta a XSS.
export function HtmlCrudo({ html }: { readonly html: string }) {
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
