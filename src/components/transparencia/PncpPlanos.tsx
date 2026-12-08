import { prisma } from "@/lib/prisma";

export default async function PncpPlanos() {
    let planos;
    try {
        planos = await prisma.pncpPca.findMany({
            orderBy: { anoPca: "desc" },
            include: { itens: { orderBy: { numeroItem: "asc" } } },
        });
    } catch {
        return <p className="site-container py-6" role="status">Não foi possível consultar os planos do PNCP. Tente novamente mais tarde.</p>;
    }
    if (!planos.length) return null;
    return (
        <section className="site-container py-6" aria-label="Planos integrados ao PNCP">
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
                            <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600"><th scope="col" className="py-3 px-4 text-left">Item</th><th scope="col" className="py-3 px-4 text-left min-w-[260px]">Descrição</th><th scope="col" className="py-3 px-4 text-right whitespace-nowrap">Quantidade</th><th scope="col" className="py-3 px-4 text-right whitespace-nowrap">Valor total</th></tr></thead>
                            <tbody>{plano.itens.map((item) => <tr key={item.id} className="border-t align-top">
                                <td className="py-3 px-4 tabular-nums">{item.numeroItem}</td><td className="py-3 px-4 min-w-[260px]">{item.descricao}</td>
                                <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums">{item.quantidadeEstimada ?? "Não informado"}</td>
                                <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums">{item.valorTotal == null ? "Não informado" : item.valorTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</td>
                            </tr>)}</tbody>
                        </table>
                    </div>
                </details>
            ))}
        </section>
    );
}
