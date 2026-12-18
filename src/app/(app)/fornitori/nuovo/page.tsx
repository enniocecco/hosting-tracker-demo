import { ModuloFornitore } from "@/viste/ModuloFornitore";

export const metadata = { title: "Nuovo fornitore" };

export default function PaginaNuovoFornitore() {
  return (
    <>
      <div className="testa">
        <h1>Nuovo fornitore</h1>
      </div>
      <ModuloFornitore fornitore={{}} />
    </>
  );
}
