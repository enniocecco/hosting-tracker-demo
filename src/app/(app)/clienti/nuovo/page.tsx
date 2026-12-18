import { ModuloCliente } from "@/viste/ModuloCliente";

export const metadata = { title: "Nuovo cliente" };

export default function PaginaNuovoCliente() {
  return (
    <>
      <div className="testa">
        <h1>Nuovo cliente</h1>
      </div>
      <ModuloCliente cliente={{}} annullaHref="/clienti" />
    </>
  );
}
