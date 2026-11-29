/** The four shaded strips that mark the non-printable page margins. */
export interface MarginOverlaysProps {
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
}

export function MarginOverlays({ marginTop, marginBottom, marginLeft, marginRight }: MarginOverlaysProps) {
  return (
    <>
      <div className="page-margin" style={{ top: 0, left: 0, width: `${marginLeft}px`, height: "100%" }} />
      <div className="page-margin" style={{ top: 0, right: 0, width: `${marginRight}px`, height: "100%" }} />
      <div className="page-margin" style={{ top: 0, left: 0, width: "100%", height: `${marginTop}px` }} />
      <div className="page-margin" style={{ bottom: 0, left: 0, width: "100%", height: `${marginBottom}px` }} />
    </>
  );
}
