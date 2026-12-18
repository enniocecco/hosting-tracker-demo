/** Mentre arrivano i dati: una barra che scorre e la sagoma delle righe. */
export function Attesa({ righe = 8, cifre = false }: { righe?: number; cifre?: boolean }) {
  const larghezze = ["62%", "48%", "71%", "55%", "40%", "66%", "52%", "58%"];
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Carico i dati…
      </p>
      <div className="carico" aria-hidden />
      {cifre ? (
        <div className="cifre" aria-hidden style={{ marginBottom: 36 }}>
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="cifra">
              <span className="etichetta">&nbsp;</span>
              <span className="valore">&nbsp;</span>
            </div>
          ))}
        </div>
      ) : null}
      <div className="sagoma" aria-hidden>
        {Array.from({ length: righe }, (_, i) => (
          <span key={i} style={{ "--w": larghezze[i % larghezze.length] } as React.CSSProperties} />
        ))}
      </div>
    </div>
  );
}

/** Il titolo di una pagina che arriva con i dati (il nome del cliente, del server…). */
export function TitoloInAttesa() {
  return (
    <div className="testa" aria-hidden>
      <h1 className="t3">&nbsp;</h1>
    </div>
  );
}
