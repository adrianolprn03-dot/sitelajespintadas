"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { 
    FiPlus, FiEdit, FiTrash2, FiFileText, FiAlertTriangle, 
    FiCheckCircle, FiExternalLink, FiClock, FiSearch 
} from "react-icons/fi";

type Legislacao = {
    id: string;
    tipo: string;
    numero: string;
    ano: number;
    ementa: string;
    arquivo: string | null;
    ativo: boolean;
    situacaoPublicacao?: string | null;
    origemIntegracao?: string | null;
    necessitaRevisao?: boolean | null;
    pendenciasRevisao?: string | null;
    codigoFemurn?: string | null;
    edicaoFemurn?: string | null;
    dataAto?: string | null;
    publicadoEmFemurn?: string | null;
    orgaoResponsavel?: string | null;
    criadoEm: string;
};

type StatusTab = "todos" | "rascunho" | "pendencias" | "publicado";

function parseInitialStatus(param: string | null): StatusTab {
    if (param === "rascunho" || param === "pendencias" || param === "publicado") {
        return param;
    }
    return "todos";
}

function LegislacaoAdminContent() {
    const searchParams = useSearchParams();
    const [legislacoes, setLegislacoes] = useState<Legislacao[]>([]);
    const [loading, setLoading] = useState(true);
    const [statusTab, setStatusTab] = useState<StatusTab>(() => parseInitialStatus(searchParams.get("status")));
    const [tipoFilter, setTipoFilter] = useState(() => searchParams.get("tipo") || "");
    const [anoFilter, setAnoFilter] = useState(() => searchParams.get("ano") || "");
    const [busca, setBusca] = useState("");
    const [counts, setCounts] = useState<{ rascunhos: number; pendencias: number }>({ rascunhos: 0, pendencias: 0 });
    const [approvingId, setApprovingId] = useState<string | null>(null);

    useEffect(() => {
        const nextStatus = parseInitialStatus(searchParams.get("status"));
        const nextTipo = searchParams.get("tipo") || "";
        setStatusTab(nextStatus);
        setTipoFilter(nextTipo);
    }, [searchParams]);

    useEffect(() => {
        fetchLegislacoes();
    }, [statusTab, tipoFilter, anoFilter]);

    const fetchLegislacoes = async () => {
        setLoading(true);
        try {
            const query = new URLSearchParams();
            if (tipoFilter) query.append("tipo", tipoFilter);
            if (anoFilter) query.append("ano", anoFilter);
            if (busca) query.append("busca", busca);

            if (statusTab === "rascunho") {
                query.append("situacaoPublicacao", "rascunho");
            } else if (statusTab === "publicado") {
                query.append("situacaoPublicacao", "publicado");
            } else if (statusTab === "pendencias") {
                query.append("pendencia", "true");
            }

            const res = await fetch(`/api/admin/legislacao?${query.toString()}`);
            if (res.ok) {
                const data = await res.json();
                setLegislacoes(data.items || []);
                if (data.counts) {
                    setCounts(data.counts);
                }
            }
        } catch (error) {
            console.error("Erro ao buscar legislação:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        fetchLegislacoes();
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Tem certeza que deseja excluir esta legislação? Essa ação não pode ser desfeita.")) return;

        try {
            const res = await fetch(`/api/admin/legislacao/${id}`, {
                method: "DELETE",
            });
            if (res.ok) {
                fetchLegislacoes();
            } else {
                alert("Erro ao excluir legislação.");
            }
        } catch (error) {
            console.error("Erro ao excluir legislação:", error);
            alert("Erro ao excluir legislação.");
        }
    };

    const handleAprovar = async (item: Legislacao) => {
        if (!confirm(`Deseja aprovar e publicar o ato "${formatTipo(item.tipo)} nº ${item.numero}/${item.ano}" no Portal da Transparência?`)) return;

        setApprovingId(item.id);
        try {
            const res = await fetch(`/api/admin/legislacao/${item.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    situacaoPublicacao: "publicado",
                    ativo: true,
                    necessitaRevisao: false,
                    pendenciasRevisao: null,
                }),
            });

            if (res.ok) {
                await fetchLegislacoes();
            } else {
                const err = await res.json();
                alert(`Erro ao aprovar: ${err.error || "Erro desconhecido"}`);
            }
        } catch (err: any) {
            alert(`Erro na requisição: ${err.message}`);
        } finally {
            setApprovingId(null);
        }
    };

    const formatTipo = (tipo: string) => {
        const t = (tipo || "").toLowerCase();
        if (t === "portaria_diaria" || t === "portaria-diaria") return "Portaria de Diária";
        if (t === "portaria") return "Portaria";
        if (t === "lei") return "Lei";
        if (t === "decreto") return "Decreto";
        if (t === "resolucao") return "Resolução";
        if (t === "lei-organica" || t === "lei_organica") return "Lei Orgânica";
        return tipo.toUpperCase();
    };

    const parsePendencias = (pendenciasStr?: string | null): string[] => {
        if (!pendenciasStr) return [];
        try {
            const parsed = JSON.parse(pendenciasStr);
            return Array.isArray(parsed) ? parsed : [pendenciasStr];
        } catch {
            return [pendenciasStr];
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Legislação Municipal</h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Gerencie leis, decretos, portarias e atos oficiais importados via Diário Oficial (FEMURN).
                    </p>
                </div>
                <Link
                    href="/admin/legislacao/new"
                    className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 font-medium transition-colors shadow-sm"
                >
                    <FiPlus />
                    Nova Legislação
                </Link>
            </div>

            {/* Abas de Status */}
            <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
                <button
                    onClick={() => setStatusTab("todos")}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        statusTab === "todos"
                            ? "bg-blue-50 text-blue-700 font-semibold border border-blue-200"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    Todos os Atos
                </button>
                <button
                    onClick={() => setStatusTab("rascunho")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        statusTab === "rascunho"
                            ? "bg-amber-50 text-amber-800 font-semibold border border-amber-200"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <FiClock className="text-amber-600" />
                    Rascunhos (FEMURN / n8n)
                    {counts.rascunhos > 0 && (
                        <span className="bg-amber-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">
                            {counts.rascunhos}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => setStatusTab("pendencias")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        statusTab === "pendencias"
                            ? "bg-red-50 text-red-800 font-semibold border border-red-200"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <FiAlertTriangle className="text-red-500" />
                    Com Pendências de Revisão
                    {counts.pendencias > 0 && (
                        <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">
                            {counts.pendencias}
                        </span>
                    )}
                </button>
                <button
                    onClick={() => setStatusTab("publicado")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        statusTab === "publicado"
                            ? "bg-green-50 text-green-800 font-semibold border border-green-200"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <FiCheckCircle className="text-green-600" />
                    Publicados no Portal
                </button>
            </div>

            {/* Filtros e Busca */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Tipo de Ato</label>
                    <select
                        value={tipoFilter}
                        onChange={(e) => setTipoFilter(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50"
                    >
                        <option value="">Todos os tipos</option>
                        <option value="lei">Lei</option>
                        <option value="decreto">Decreto</option>
                        <option value="portaria">Portaria Geral</option>
                        <option value="portaria_diaria">Portaria de Diária (Atos Oficiais)</option>
                        <option value="resolucao">Resolução</option>
                        <option value="lei-organica">Lei Orgânica</option>
                        <option value="outros">Outros Atos / Documentos</option>
                    </select>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Ano</label>
                    <input
                        type="number"
                        placeholder="Ex: 2024"
                        value={anoFilter}
                        onChange={(e) => setAnoFilter(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50"
                    />
                </div>

                <div className="lg:col-span-2">
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Buscar por Número, Ementa ou Código FEMURN</label>
                    <form onSubmit={handleSearchSubmit} className="flex gap-2">
                        <div className="relative flex-1">
                            <input
                                type="text"
                                placeholder="Digite número, ementa ou código..."
                                value={busca}
                                onChange={(e) => setBusca(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50/50"
                            />
                            <FiSearch className="absolute left-3 top-2.5 text-gray-400" />
                        </div>
                        <button
                            type="submit"
                            className="px-4 py-2 bg-gray-800 text-white rounded-lg text-sm font-medium hover:bg-black transition-colors"
                        >
                            Filtrar
                        </button>
                    </form>
                </div>
            </div>

            {/* Listagem */}
            {loading ? (
                <div className="flex justify-center items-center py-16 bg-white rounded-xl shadow-sm border border-gray-100">
                    <div className="flex flex-col items-center gap-3">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                        <span className="text-sm text-gray-500">Carregando legislação...</span>
                    </div>
                </div>
            ) : legislacoes.length === 0 ? (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
                    <FiFileText className="mx-auto text-4xl text-gray-300 mb-3" />
                    <h3 className="text-base font-semibold text-gray-700">Nenhum ato encontrado</h3>
                    <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
                        {statusTab === "rascunho" 
                            ? "Não há rascunhos pendentes de revisão importados da FEMURN."
                            : statusTab === "pendencias"
                            ? "Não há nenhum ato marcado com pendências de conferência."
                            : "Nenhum ato atende aos filtros selecionados."}
                    </p>
                </div>
            ) : (
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Ato Oficial</th>
                                <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Ementa e Metadados</th>
                                <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-gray-600 uppercase tracking-wider">Status / Revisão</th>
                                <th scope="col" className="px-6 py-3.5 text-right text-xs font-bold text-gray-600 uppercase tracking-wider">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-100">
                            {legislacoes.map((item) => {
                                const isDraft = item.situacaoPublicacao === "rascunho" || !item.ativo;
                                const isFemurn = item.origemIntegracao === "femurn" || Boolean(item.codigoFemurn);
                                const hasPending = item.necessitaRevisao;
                                const pendenciasList = parsePendencias(item.pendenciasRevisao);

                                return (
                                    <tr key={item.id} className={`hover:bg-gray-50/80 transition-colors ${isDraft ? "bg-amber-50/20" : ""}`}>
                                        <td className="px-6 py-4 align-top whitespace-nowrap">
                                            <div className="flex items-start gap-3">
                                                <div className={`p-2 rounded-lg mt-0.5 ${
                                                    item.tipo.toLowerCase().includes("diaria") 
                                                        ? "bg-purple-100 text-purple-700" 
                                                        : item.tipo.toLowerCase().includes("decreto")
                                                        ? "bg-indigo-100 text-indigo-700"
                                                        : item.tipo.toLowerCase().includes("lei")
                                                        ? "bg-blue-100 text-blue-700"
                                                        : "bg-emerald-100 text-emerald-700"
                                                }`}>
                                                    <FiFileText size={18} />
                                                </div>
                                                <div>
                                                    <div className="text-sm font-bold text-gray-900">
                                                        {formatTipo(item.tipo)} nº {item.numero}
                                                    </div>
                                                    <div className="text-xs text-gray-500 font-medium mt-0.5">
                                                        Ano: {item.ano}
                                                        {item.dataAto && (
                                                            <span className="ml-2 text-gray-600">
                                                                • Data do Ato: {new Date(item.dataAto).toLocaleDateString("pt-BR", { timeZone: "UTC" })}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {item.orgaoResponsavel && (
                                                        <div className="text-xs text-gray-500 mt-1">
                                                            {item.orgaoResponsavel}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </td>

                                        <td className="px-6 py-4 align-top">
                                            <p className="text-sm text-gray-800 line-clamp-2 leading-relaxed">
                                                {item.ementa || <span className="text-red-500 italic">Ementa não informada</span>}
                                            </p>

                                            <div className="flex flex-wrap items-center gap-2 mt-2">
                                                {item.arquivo && (
                                                    <a 
                                                        href={item.arquivo} 
                                                        target="_blank" 
                                                        rel="noopener noreferrer" 
                                                        className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium underline"
                                                    >
                                                        <FiExternalLink size={12} />
                                                        Ver PDF no R2
                                                    </a>
                                                )}
                                                {item.codigoFemurn && (
                                                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded font-mono">
                                                        Cód: {item.codigoFemurn}
                                                    </span>
                                                )}
                                                {item.edicaoFemurn && (
                                                    <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                                                        Edição: {item.edicaoFemurn}
                                                    </span>
                                                )}
                                                {item.publicadoEmFemurn && (
                                                    <span className="text-xs text-gray-500">
                                                        Pub. FEMURN: {new Date(item.publicadoEmFemurn).toLocaleDateString("pt-BR", { timeZone: "UTC" })}
                                                    </span>
                                                )}
                                            </div>

                                            {hasPending && pendenciasList.length > 0 && (
                                                <div className="mt-2.5 p-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                                                    <div className="font-bold flex items-center gap-1 text-red-800 mb-1">
                                                        <FiAlertTriangle size={13} /> Pendências identificadas para conferência:
                                                    </div>
                                                    <ul className="list-disc list-inside space-y-0.5 pl-1">
                                                        {pendenciasList.map((p, idx) => (
                                                            <li key={idx}>{p}</li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                        </td>

                                        <td className="px-6 py-4 align-top whitespace-nowrap">
                                            <div className="flex flex-col gap-1.5 items-start">
                                                {isDraft ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                                        <FiClock size={12} />
                                                        Rascunho
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-full bg-green-100 text-green-800 border border-green-200">
                                                        <FiCheckCircle size={12} />
                                                        Publicado
                                                    </span>
                                                )}

                                                {hasPending && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-full bg-red-100 text-red-700 border border-red-200">
                                                        <FiAlertTriangle size={11} />
                                                        Revisão Requerida
                                                    </span>
                                                )}

                                                {isFemurn && (
                                                    <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                                        Diário FEMURN
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        <td className="px-6 py-4 align-top whitespace-nowrap text-right text-sm font-medium">
                                            <div className="flex items-center justify-end gap-2">
                                                {isDraft && (
                                                    <button
                                                        onClick={() => handleAprovar(item)}
                                                        disabled={approvingId === item.id}
                                                        className="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-semibold rounded-md transition-colors shadow-sm disabled:opacity-50"
                                                        title="Aprovar e publicar ato no portal"
                                                    >
                                                        {approvingId === item.id ? "Aprovando..." : "Aprovar"}
                                                    </button>
                                                )}
                                                <Link
                                                    href={`/admin/legislacao/editar/${item.id}`}
                                                    className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-md transition-colors"
                                                    title="Revisar e Editar"
                                                >
                                                    <FiEdit size={17} />
                                                </Link>
                                                <button
                                                    onClick={() => handleDelete(item.id)}
                                                    className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-md transition-colors"
                                                    title="Excluir"
                                                >
                                                    <FiTrash2 size={17} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

export default function LegislacaoAdminPage() {
    return (
        <Suspense
            fallback={
                <div className="flex justify-center items-center py-16 bg-white rounded-xl shadow-sm border border-gray-100">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
                </div>
            }
        >
            <LegislacaoAdminContent />
        </Suspense>
    );
}
