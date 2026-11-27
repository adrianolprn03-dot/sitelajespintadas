"use client";
import { useState, useEffect } from "react";
import {
    FaPlus,
    FaSearch,
    FaEdit,
    FaTrash,
    FaSpinner,
    FaInstagram,
    FaSyncAlt,
    FaExternalLinkAlt,
    FaEye,
    FaEyeSlash,
} from "react-icons/fa";
import Link from "next/link";
import toast from "react-hot-toast";

type Noticia = {
    id: string;
    titulo: string;
    slug: string;
    publicada: boolean;
    publicadoEm: string | null;
    criadoEm: string;
    origemIntegracao?: string | null;
    instagramUrl?: string | null;
    secretaria?: { nome: string } | null;
};

export default function AdminNoticiasPage() {
    const [noticias, setNoticias] = useState<Noticia[]>([]);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [abaFiltro, setAbaFiltro] = useState<"todas" | "instagram" | "manuais" | "ocultas">("todas");

    useEffect(() => {
        fetchNoticias();
    }, []);

    const fetchNoticias = async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/noticias?limit=100");
            const data = await res.json();
            setNoticias(data.items || []);
        } catch {
            toast.error("Erro ao carregar notícias");
        } finally {
            setLoading(false);
        }
    };

    const handleSyncInstagram = async () => {
        setSyncing(true);
        try {
            const res = await fetch("/api/integracao/instagram", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "sync", limit: 12 }),
            });
            const data = await res.json();

            if (!res.ok || !data.ok) {
                toast.error(data.error || "Não foi possível sincronizar o Instagram.");
                return;
            }

            if (data.criados > 0) {
                toast.success(
                    `${data.criados} nova(s) publicação(ões) importada(s) do Instagram!`
                );
                fetchNoticias();
            } else {
                toast.success(
                    `Sincronizado! Nenhuma postagem nova pendente (${data.jaImportados || 0} já importadas).`
                );
            }
        } catch {
            toast.error("Erro de conexão ao sincronizar o Instagram.");
        } finally {
            setSyncing(false);
        }
    };

    const handleTogglePublicada = async (noticia: Noticia) => {
        setTogglingId(noticia.id);
        try {
            const novoStatus = !noticia.publicada;
            const res = await fetch(`/api/noticias/${noticia.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ publicada: novoStatus }),
            });
            if (res.ok) {
                toast.success(
                    novoStatus
                        ? "Notícia publicada no portal!"
                        : "Notícia ocultada do portal (não será reimportada)."
                );
                setNoticias((prev) =>
                    prev.map((item) =>
                        item.id === noticia.id ? { ...item, publicada: novoStatus } : item
                    )
                );
            } else {
                toast.error("Erro ao alterar visibilidade");
            }
        } catch {
            toast.error("Erro de conexão");
        } finally {
            setTogglingId(null);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Tem certeza que deseja excluir permanentemente esta notícia?")) return;

        try {
            const res = await fetch(`/api/noticias/${id}`, { method: "DELETE" });
            if (res.ok) {
                toast.success("Notícia excluída com sucesso");
                fetchNoticias();
            } else {
                toast.error("Erro ao excluir notícia");
            }
        } catch {
            toast.error("Erro de conexão");
        }
    };

    const filtered = noticias.filter((n) => {
        const matchesText = n.titulo.toLowerCase().includes(search.toLowerCase());
        if (!matchesText) return false;

        const isInsta = n.origemIntegracao === "instagram" || Boolean(n.instagramUrl);
        if (abaFiltro === "instagram") return isInsta;
        if (abaFiltro === "manuais") return !isInsta;
        if (abaFiltro === "ocultas") return !n.publicada;
        return true;
    });

    const totalInstagram = noticias.filter(
        (n) => n.origemIntegracao === "instagram" || Boolean(n.instagramUrl)
    ).length;
    const totalOcultas = noticias.filter((n) => !n.publicada).length;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Gerenciar Notícias</h1>
                    <p className="text-gray-500 text-sm">
                        Gerencie matérias institucionais e publicações automáticas do{" "}
                        <a
                            href="https://www.instagram.com/prefeituralajespintadasrn/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-pink-600 font-semibold hover:underline"
                        >
                            @prefeituralajespintadasrn
                        </a>
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <button
                        type="button"
                        onClick={handleSyncInstagram}
                        disabled={syncing}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-700 hover:to-purple-700 shadow-sm transition-all disabled:opacity-60"
                    >
                        {syncing ? (
                            <FaSpinner className="animate-spin" />
                        ) : (
                            <FaSyncAlt />
                        )}
                        {syncing ? "Sincronizando..." : "Sincronizar Instagram"}
                    </button>

                    <Link href="/admin/noticias/nova" className="btn-primary flex items-center gap-2">
                        <FaPlus /> Nova Notícia
                    </Link>
                </div>
            </div>

            {/* Abas rápidas de filtro */}
            <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
                <button
                    onClick={() => setAbaFiltro("todas")}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        abaFiltro === "todas"
                            ? "bg-blue-50 text-blue-700 font-semibold border border-blue-200"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    Todas ({noticias.length})
                </button>
                <button
                    onClick={() => setAbaFiltro("instagram")}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        abaFiltro === "instagram"
                            ? "bg-pink-50 text-pink-700 font-semibold border border-pink-200"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    <FaInstagram className="text-pink-600" />
                    Instagram ({totalInstagram})
                </button>
                <button
                    onClick={() => setAbaFiltro("manuais")}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        abaFiltro === "manuais"
                            ? "bg-slate-100 text-slate-800 font-semibold border border-slate-200"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    Redação Manual ({noticias.length - totalInstagram})
                </button>
                <button
                    onClick={() => setAbaFiltro("ocultas")}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                        abaFiltro === "ocultas"
                            ? "bg-orange-50 text-orange-800 font-semibold border border-orange-200"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                >
                    Ocultas / Rascunhos ({totalOcultas})
                </button>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-4 border-b border-gray-100 flex items-center gap-3">
                    <div className="relative flex-1">
                        <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Buscar notícia por título..."
                            className="w-full pl-10 pr-4 py-2 bg-gray-50 border-none rounded-lg focus:ring-2 focus:ring-primary-500 text-sm"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wider font-semibold">
                                <th className="px-6 py-4">Título & Origem</th>
                                <th className="px-6 py-4">Secretaria</th>
                                <th className="px-6 py-4">Data</th>
                                <th className="px-6 py-4">Status</th>
                                <th className="px-6 py-4 text-right">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-sm">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center">
                                        <FaSpinner className="animate-spin inline-block text-primary-500 text-2xl" />
                                    </td>
                                </tr>
                            ) : filtered.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-6 py-12 text-center text-gray-400 italic">
                                        Nenhuma notícia encontrada para este filtro.
                                    </td>
                                </tr>
                            ) : (
                                filtered.map((n) => {
                                    const isInsta =
                                        n.origemIntegracao === "instagram" || Boolean(n.instagramUrl);
                                    const dataRef = n.publicadoEm || n.criadoEm;
                                    return (
                                        <tr
                                            key={n.id}
                                            className="hover:bg-gray-50 transition-colors group"
                                        >
                                            <td className="px-6 py-4">
                                                <div className="font-medium text-gray-800 line-clamp-2">
                                                    {n.titulo}
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                                    {isInsta ? (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-pink-50 text-pink-700 border border-pink-200">
                                                            <FaInstagram /> Instagram
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                                            Portal
                                                        </span>
                                                    )}

                                                    {n.instagramUrl && (
                                                        <a
                                                            href={n.instagramUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1 text-xs text-pink-600 hover:underline"
                                                        >
                                                            Post original <FaExternalLinkAlt size={9} />
                                                        </a>
                                                    )}

                                                    {n.publicada && (
                                                        <Link
                                                            href={`/noticias/${n.slug}`}
                                                            target="_blank"
                                                            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                                                        >
                                                            Ver no site <FaExternalLinkAlt size={9} />
                                                        </Link>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-gray-500 whitespace-nowrap">
                                                {n.secretaria?.nome || "Geral"}
                                            </td>
                                            <td className="px-6 py-4 text-gray-500 whitespace-nowrap">
                                                {dataRef
                                                    ? new Date(dataRef).toLocaleDateString("pt-BR")
                                                    : "—"}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <span
                                                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                                                        n.publicada
                                                            ? "bg-green-100 text-green-700"
                                                            : "bg-orange-100 text-orange-700"
                                                    }`}
                                                >
                                                    {n.publicada ? "Publicada" : "Oculta / Rascunho"}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right whitespace-nowrap">
                                                <div className="flex justify-end gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={togglingId === n.id}
                                                        onClick={() => handleTogglePublicada(n)}
                                                        className={`p-2 rounded-lg transition-colors ${
                                                            n.publicada
                                                                ? "text-amber-600 hover:bg-amber-50"
                                                                : "text-green-600 hover:bg-green-50"
                                                        }`}
                                                        title={
                                                            n.publicada
                                                                ? "Ocultar do site (mantém bloqueio contra reimportação)"
                                                                : "Publicar no site"
                                                        }
                                                    >
                                                        {togglingId === n.id ? (
                                                            <FaSpinner className="animate-spin" />
                                                        ) : n.publicada ? (
                                                            <FaEyeSlash />
                                                        ) : (
                                                            <FaEye />
                                                        )}
                                                    </button>
                                                    <Link
                                                        href={`/admin/noticias/editar/${n.id}`}
                                                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                        title="Editar título ou texto"
                                                    >
                                                        <FaEdit />
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(n.id)}
                                                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                        title="Excluir permanentemente"
                                                    >
                                                        <FaTrash />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
