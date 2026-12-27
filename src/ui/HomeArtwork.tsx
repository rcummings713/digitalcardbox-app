/** Local subset of Material Symbols Outlined. Icons accompany text or a labelled control. */
export function SymbolIcon({ name }: { name: string }) {
  return <span aria-hidden="true" className="dcb-symbol" data-symbol={name} />;
}

export function SiteBrand() {
  const name = "TheDigitalCardBox";
  return <span className="site-brand" role="img" aria-label={name}>
    <SymbolIcon name="mail" /><span>{name}</span>
  </span>;
}
