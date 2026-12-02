import { prisma } from "@/lib/prisma";

export default async function PncpPlanos() {
    let planos;
    try {
        planos = await prisma.pncpPca.findMany({
            orderBy: { anoPca: "desc" },
            include: { itens: { orderBy: { numeroItem: "asc" } } },
        });
    } catch {
        return <p className="max-w-6xl mx-auto p-6" role="status">Não foi possível consultar os planos do PNCP. Tente novamente mais tarde.</p>;
    }
    if (!planos.length) return null;
    return (
        <section className="max-w-6xl mx-auto p-6" aria-label="Planos integrados ao PNCP">
            <h2 className="text-xl font-bold mb-4">Planos de Contratações Anuais — PNCP</h2>
            {planos.map((plano) => (
                <details key={plano.id} className="bg-white border rounded-lg p-4 mb-4">
                    <summary className="cursor-pointer font-semibold">
                        {plano.anoPca} — {plano.nomeUnidade || "Prefeitura Municipal de Lajes Pintadas"} ({plano.itens.length} itens)
                    </summary>
                    {plano.linkPncp && <a href={plano.linkPncp} target="_blank" rel="noopener noreferrer" className="inline-block my-3 text-blue-700 underline">Consultar plano no PNCP</a>}
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <caption className="sr-only">Itens planejados para {plano.anoPca}</caption>
                            <thead><tr><th scope="col">Item</th><th scope="col">Descrição</th><th scope="col">Quantidade</th><th scope="col">Valor total</th></tr></thead>
                            <tbody>{plano.itens.map((item) => <tr key={item.id} className="border-t">
                                <td className="p-2">{item.numeroItem}</td><td className="p-2">{item.descricao}</td>
                                <td className="p-2">{item.quantidadeEstimada ?? "Não informado"}</td>
                                <td className="p-2">{item.valorTotal == null ? "Não informado" : item.valorTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
                            </tr>)}</tbody>
                        </table>
                    </div>
                </details>
            ))}
        </section>
    );
}
