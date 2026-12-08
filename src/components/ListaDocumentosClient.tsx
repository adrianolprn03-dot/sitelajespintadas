"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { FaFile, FaDownload, FaCalendar, FaSearch, FaHistory, FaChevronRight } from "react-icons/fa";
import { motion, AnimatePresence } from "framer-motion";
import SobreOsDados from "@/components/transparencia/SobreOsDados";
import DataAtualizacao from "./transparencia/DataAtualizacao";
import DeclaracaoInexistenciaCard from "@/components/transparencia/DeclaracaoInexistenciaCard";
import EstadoConsulta from "@/components/transparencia/EstadoConsulta";

type Documento = {
    id: string;
    titulo: string;
    tipo: string;
    arquivo: string | null;
    documentUrl?: string | null;
    ano: number | null;
    tamanho: number | null;
    criadoEm: string;
};

interface ListaDocumentosClientProps {
    tipoDocumento: string;
    tituloVazio?: string;
    mensagemVazia?: string;
    declaracaoModulo?: string;
    declaracaoCriterio?: string;
    declaracaoEscopo?: string;
    fonteDados?: string;
}

export default function ListaDocumentosClient({
    tipoDocumento,
    tituloVazio,
    mensagemVazia,
    declaracaoModulo,
    declaracaoCriterio,
    declaracaoEscopo,
    fonteDados,
}: ListaDocumentosClientProps) {
    const [documentos, setDocumentos] = useState<Documento[]>([]);
    const [loading, setLoading] = useState(true);
    const [erro, setErro] = useState(false);
    const [anoFiltro, setAnoFiltro] = useState("");
    const [buscaFiltro, setBuscaFiltro] = useState("");

    const currentYear = new Date().getFullYear();
    const anos = Array.from({ length: 15 }, (_, i) => (currentYear - i).toString());

    const fetchDocumentos = useCallback(async () => {
        setLoading(true);
        setErro(false);
        try {
            const query = new URLSearchParams();
            query.append("tipo", tipoDocumento);
            if (anoFiltro) query.append("ano", anoFiltro);

            const res = await fetch(`/api/documentos?${query.toString()}`, {
                cache: "no-store",
            });
            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }
            const data = await res.json();
            setDocumentos(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error(error);
            setErro(true);
            setDocumentos([]);
        } finally {
            setLoading(false);
        }
    }, [tipoDocumento, anoFiltro]);

    useEffect(() => {
        void fetchDocumentos();
    }, [fetchDocumentos]);

    const handleClearFilters = () => {
        setBuscaFiltro("");
        setAnoFiltro("");
    };

    const documentosFiltrados = documentos.filter((doc) =>
        doc.titulo.toLowerCase().includes(buscaFiltro.toLowerCase())
    );

    const filtrosAtivos = Boolean(buscaFiltro.trim() || anoFiltro);

    const ultimaAtualizacao = useMemo(() => {
        if (documentos.length === 0) return null;
        const timestamps = documentos
            .map((d) => new Date(d.criadoEm).getTime())
            .filter((t) => !Number.isNaN(t));
        if (timestamps.length === 0) return null;
        return new Date(Math.max(...timestamps)).toLocaleDateString("pt-BR");
    }, [documentos]);

    return (
        <div className="site-container py-10 text-[#12304A] space-y-8">
            {/* 1. Seção de Filtros */}
            <div className="w-full bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-end gap-4">
                <div className="flex-1 w-full space-y-1.5">
                    <label
                        htmlFor="lista-docs-busca"
                        className="block text-xs font-bold text-slate-700"
                    >
                        Busca Textual
                    </label>
                    <div className="relative">
                        <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            id="lista-docs-busca"
                            type="text"
                            placeholder="Pesquisar por título ou assunto do documento..."
                            value={buscaFiltro}
                            onChange={(e) => setBuscaFiltro(e.target.value)}
                            className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-[#0072CE]/20 focus:bg-white focus:border-[#0072CE] transition-all outline-none text-slate-700 placeholder:text-slate-400"
                        />
                    </div>
                </div>

                <div className="w-full md:w-56 space-y-1.5">
                    <label
                        htmlFor="lista-docs-ano"
                        className="block text-xs font-bold text-slate-700"
                    >
                        Exercício
                    </label>
                    <div className="relative">
                        <FaCalendar className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <select
                            id="lista-docs-ano"
                            value={anoFiltro}
                            onChange={(e) => setAnoFiltro(e.target.value)}
                            className="w-full pl-11 pr-9 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold appearance-none focus:ring-2 focus:ring-[#0072CE]/20 focus:bg-white focus:border-[#0072CE] transition-all outline-none cursor-pointer text-slate-700"
                        >
                            <option value="">Todos os Anos</option>
                            {anos.map((a) => (
                                <option key={a} value={a}>
                                    {a}
                                </option>
                            ))}
                        </select>
                        <FaChevronRight className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 rotate-90 text-[10px] pointer-events-none" />
                    </div>
                </div>

                {filtrosAtivos && (
                    <button
                        type="button"
                        onClick={handleClearFilters}
                        className="w-full md:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shrink-0"
                    >
                        Limpar filtros
                    </button>
                )}
            </div>

            {/* 2. Área de Resultados (Declaração Oficial aplicável + Documentos) */}
            <div className="space-y-6">
                {declaracaoModulo && (
                    <DeclaracaoInexistenciaCard
                        modulo={declaracaoModulo}
                        criterioPntp={declaracaoCriterio}
                        exercicio={anoFiltro || undefined}
                        escopo={declaracaoEscopo}
                        buscaAtiva={Boolean(buscaFiltro.trim())}
                        ocultarSeVazio={true}
                    />
                )}

                <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Base de Documentos
                    </h2>
                    <span className="text-xs font-semibold bg-slate-100 text-slate-700 px-3 py-1 rounded-full border border-slate-200">
                        Total: {documentosFiltrados.length}
                    </span>
                </div>

                {loading ? (
                    <EstadoConsulta tipo="carregando" mensagem="Consultando acervo de documentos..." />
                ) : erro ? (
                    <EstadoConsulta
                        tipo="erro"
                        mensagem="Não foi possível carregar os documentos no momento."
                        onTentarNovamente={() => void fetchDocumentos()}
                    />
                ) : documentosFiltrados.length === 0 ? (
                    <EstadoConsulta
                        tipo={filtrosAtivos ? "vazio-filtros" : "vazio-periodo"}
                        mensagem={filtrosAtivos ? undefined : tituloVazio}
                        descricao={filtrosAtivos ? undefined : mensagemVazia}
                        onLimparFiltros={filtrosAtivos ? handleClearFilters : undefined}
                    />
                ) : (
                    <div className="grid grid-cols-1 gap-4">
                        <AnimatePresence mode="popLayout">
                            {documentosFiltrados.map((doc, idx) => (
                                <motion.div
                                    key={doc.id}
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.98 }}
                                    transition={{ delay: Math.min(idx * 0.03, 0.3) }}
                                    className="group bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col md:flex-row md:items-center gap-5 shadow-xs hover:border-[#0072CE]/40 transition-all"
                                >
                                    <div className="w-12 h-12 bg-slate-50 rounded-xl flex items-center justify-center shrink-0 border border-slate-200 text-slate-500 group-hover:bg-[#0072CE] group-hover:text-white transition-colors">
                                        <FaFile size={18} />
                                    </div>

                                    <div className="flex-1 text-left min-w-0">
                                        <div className="flex flex-wrap items-center gap-2 mb-2">
                                            <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-[#0072CE] border border-blue-200">
                                                {tipoDocumento.toUpperCase()}
                                            </span>
                                            {doc.ano && (
                                                <span className="px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                                                    Exercício {doc.ano}
                                                </span>
                                            )}
                                            <span className="flex items-center gap-1.5 text-slate-500 text-xs font-medium">
                                                <FaHistory size={10} />
                                                {new Date(doc.criadoEm).toLocaleDateString("pt-BR")}
                                            </span>
                                        </div>
                                        <h3 className="font-bold text-slate-900 text-base leading-snug break-words mb-1">
                                            {doc.titulo}
                                        </h3>
                                        <DataAtualizacao
                                            variant="compact"
                                            dataAtualizacao={new Date(doc.criadoEm).toLocaleDateString("pt-BR")}
                                        />
                                    </div>

                                    <a
                                        href={doc.arquivo || doc.documentUrl || "#"}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="w-full md:w-auto shrink-0 inline-flex items-center justify-center gap-2 bg-[#0072CE] hover:bg-[#005ba6] text-white px-5 py-2.5 rounded-xl transition-colors text-xs font-semibold whitespace-nowrap"
                                    >
                                        <FaDownload className="text-xs" />
                                        {doc.arquivo ? "Visualizar arquivo" : "Acessar link"}
                                    </a>
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                )}
            </div>

            {/* 3. Seção compacta "Sobre os dados" antes do rodapé */}
            <SobreOsDados
                fonte={fonteDados}
                criterio={declaracaoCriterio}
                ultimaAtualizacao={ultimaAtualizacao}
            />
        </div>
    );
}
