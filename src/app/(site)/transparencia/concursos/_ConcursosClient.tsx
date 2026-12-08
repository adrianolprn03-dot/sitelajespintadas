"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
    FaBriefcase, FaCalendarCheck, FaUserEdit,
    FaCheckCircle, FaLock, FaArrowRight,
} from "react-icons/fa";
import { motion } from "framer-motion";
import PageHeader from "@/components/PageHeader";
import SobreOsDados from "@/components/transparencia/SobreOsDados";
import DeclaracaoInexistenciaCard, { type DeclaracaoStatus } from "@/components/transparencia/DeclaracaoInexistenciaCard";
import EstadoConsulta from "@/components/transparencia/EstadoConsulta";
import TransparencyFilters from "@/components/transparencia/TransparencyFilters";
import { exportToPDF, exportToCSV, exportToJSON, exportToXLSX } from "@/lib/exportUtils";

interface Concurso {
    id: string;
    titulo: string;
    tipo: string;
    status: string;
    vagas: string | null;
    dataPublicacao: string;
    linkEdital: string | null;
    descricao: string | null;
}

export default function ConcursosClient({
    initialData,
    typeFilter = "concurso",
    title = "Concursos e Seleções",
    subtitle = "Acompanhe os editais, convocações e resultados dos processos seletivos municipais.",
}: {
    initialData: Concurso[];
    typeFilter?: string;
    title?: string;
    subtitle?: string;
}) {
    const [items, setItems] = useState<Concurso[]>(initialData);
    const [loading, setLoading] = useState(false);
    const [erro, setErro] = useState(false);
    const [search, setSearch] = useState("");
    const [year, setYear] = useState("TODOS");
    const [month, setMonth] = useState("");
    const [status, setStatus] = useState("TODOS");
    const [declaracaoStatus, setDeclaracaoStatus] = useState<DeclaracaoStatus>({
        loading: true,
        error: false,
        hasDeclaracao: false,
        declaracao: null,
    });

    const fetchData = useCallback(async () => {
        setLoading(true);
        setErro(false);
        try {
            const params = new URLSearchParams({
                q: search,
                year,
                month,
                type: typeFilter,
                status,
            });
            const res = await fetch(`/api/concursos?${params.toString()}`, {
                cache: "no-store",
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            setItems(data.items || []);
        } catch (error) {
            console.error("Erro ao buscar dados:", error);
            setErro(true);
        } finally {
            setLoading(false);
        }
    }, [search, year, month, typeFilter, status]);

    useEffect(() => {
        void fetchData();
    }, [fetchData]);

    const handleClear = () => {
        setSearch("");
        setYear("TODOS");
        setMonth("");
        setStatus("TODOS");
    };

    const handleExport = (format: "pdf" | "csv" | "json" | "xlsx") => {
        const dataToExport = items.map((i) => ({
            "Título": i.titulo,
            "Tipo": i.tipo.toUpperCase(),
            "Status": i.status === "aberto" ? "Aberto" : "Encerrado",
            "Vagas": i.vagas || "N/A",
            "Data de Publicação": new Date(i.dataPublicacao).toLocaleDateString("pt-BR"),
        }));

        const filename = `${typeFilter}_${year}`;
        const exportTitle = `Portal da Transparência - ${title} (${year})`;

        if (format === "pdf") exportToPDF(dataToExport, filename, exportTitle);
        else if (format === "csv") exportToCSV(dataToExport, filename);
        else if (format === "json") exportToJSON(dataToExport, filename);
        else if (format === "xlsx") exportToXLSX(dataToExport, filename);
    };

    const stats = {
        total: items.length,
        abertos: items.filter((i) => i.status === "aberto").length,
        encerrados: items.filter((i) => i.status !== "aberto").length,
    };

    const filtrosRestritivosAtivos =
        search.trim() !== "" || month !== "" || status !== "TODOS";
    const qualquerFiltroAtivo =
        filtrosRestritivosAtivos || year !== "TODOS";

    const ultimaAtualizacao = useMemo(() => {
        const datas = [
            ...items.map((i) => new Date(i.dataPublicacao).getTime()),
            ...(declaracaoStatus.declaracao?.dataConferencia
                ? [new Date(declaracaoStatus.declaracao.dataConferencia).getTime()]
                : []),
        ].filter((t) => !Number.isNaN(t));
        if (datas.length === 0) return null;
        return new Date(Math.max(...datas)).toLocaleDateString("pt-BR");
    }, [items, declaracaoStatus.declaracao]);

    return (
        <div className="min-h-screen bg-[#F5F7FA] font-['Montserrat',sans-serif]">
            {/* 1. Título e descrição breve */}
            <PageHeader
                title={title}
                subtitle={subtitle}
                variant="premium"
                icon={<FaBriefcase />}
                breadcrumbs={[
                    { label: "Início", href: "/" },
                    { label: "Transparência", href: "/transparencia" },
                    { label: title },
                ]}
            />

            <main className="site-container py-8 sm:py-10 space-y-8">
                {/* 2. Busca textual, exercício e demais filtros */}
                <section aria-label="Filtros da consulta">
                    <TransparencyFilters
                        searchValue={search}
                        onSearch={setSearch}
                        availableYears={["TODOS", "2026", "2025", "2024", "2023", "2022", "2021"]}
                        currentYear={year}
                        onYearChange={setYear}
                        currentMonth={month}
                        onMonthChange={setMonth}
                        hideMonthFilter={false}
                        onClear={handleClear}
                        onExport={handleExport}
                        placeholder="Buscar por título ou descrição..."
                    >
                        <div className="flex flex-wrap items-center gap-3">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">
                                Situação:
                            </span>
                            <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
                                {["TODOS", "aberto", "encerrado"].map((s) => (
                                    <button
                                        key={s}
                                        type="button"
                                        onClick={() => setStatus(s)}
                                        className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all cursor-pointer ${
                                            status === s
                                                ? "bg-white text-blue-600 shadow-sm"
                                                : "text-slate-400 hover:text-slate-600"
                                        }`}
                                    >
                                        {s === "TODOS" ? "Todos" : s === "aberto" ? "Aberto" : "Encerrado"}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </TransparencyFilters>
                </section>

                {/* 3. Área de resultados (Declaração oficial aplicável + registros ou estado) */}
                <section aria-label="Resultados da consulta" className="space-y-8">
                    <DeclaracaoInexistenciaCard
                        modulo="concursos_selecoes"
                        criterioPntp="6.4"
                        exercicio={year !== "TODOS" ? year : undefined}
                        escopo={
                            items.length > 0
                                ? "Novos concursos públicos e processos seletivos com inscrições abertas"
                                : undefined
                        }
                        buscaAtiva={filtrosRestritivosAtivos}
                        ocultarSeVazio={true}
                        onStatusChange={setDeclaracaoStatus}
                    />

                    {items.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="bg-white p-6 rounded-2xl border border-slate-200 flex items-center gap-5 shadow-xs">
                                <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center shrink-0">
                                    <FaBriefcase size={20} />
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">
                                        Total de Editais
                                    </p>
                                    <h3 className="text-2xl font-black text-slate-900">{stats.total}</h3>
                                </div>
                            </div>

                            <div className="bg-white p-6 rounded-2xl border border-slate-200 flex items-center gap-5 shadow-xs">
                                <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center shrink-0">
                                    <FaCheckCircle size={20} />
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">
                                        Inscrições Abertas
                                    </p>
                                    <h3 className="text-2xl font-black text-slate-900">{stats.abertos}</h3>
                                </div>
                            </div>

                            <div className="bg-white p-6 rounded-2xl border border-slate-200 flex items-center gap-5 shadow-xs">
                                <div className="w-12 h-12 bg-orange-50 text-orange-600 rounded-xl flex items-center justify-center shrink-0">
                                    <FaLock size={20} />
                                </div>
                                <div>
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-0.5">
                                        Finalizados
                                    </p>
                                    <h3 className="text-2xl font-black text-slate-900">{stats.encerrados}</h3>
                                </div>
                            </div>
                        </div>
                    )}

                    {loading ? (
                        <EstadoConsulta tipo="carregando" mensagem="Consultando editais e certames..." />
                    ) : erro ? (
                        <EstadoConsulta
                            tipo="erro"
                            mensagem="Não foi possível carregar os concursos e seleções."
                            onTentarNovamente={() => void fetchData()}
                        />
                    ) : items.length === 0 ? (
                        filtrosRestritivosAtivos || (!declaracaoStatus.loading && !declaracaoStatus.hasDeclaracao) ? (
                            <EstadoConsulta
                                tipo={filtrosRestritivosAtivos || qualquerFiltroAtivo ? "vazio-filtros" : "vazio-periodo"}
                                onLimparFiltros={qualquerFiltroAtivo ? handleClear : undefined}
                            />
                        ) : null
                    ) : (
                        <div className="space-y-6">
                            {items.map((item, idx) => (
                                <motion.div
                                    key={item.id}
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: Math.min(idx * 0.04, 0.25) }}
                                    className="bg-white rounded-2xl p-6 sm:p-8 shadow-xs border border-slate-200 hover:border-[#0072CE]/40 transition-all"
                                >
                                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                                        <div className="flex items-start gap-5 min-w-0">
                                            <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center shrink-0 text-[#0072CE]">
                                                <FaBriefcase size={20} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-2 mb-2">
                                                    <span className="text-[10px] font-black text-[#0072CE] uppercase tracking-wider bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                                                        {item.tipo.toUpperCase()}
                                                    </span>
                                                    {item.status === "aberto" ? (
                                                        <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                                                            Inscrições Abertas
                                                        </span>
                                                    ) : (
                                                        <span className="text-[10px] font-black text-slate-600 uppercase tracking-wider bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                                                            Finalizado
                                                        </span>
                                                    )}
                                                </div>
                                                <h4 className="text-lg font-bold text-slate-900 mb-2 break-words">
                                                    {item.titulo}
                                                </h4>
                                                {item.descricao && (
                                                    <p className="text-sm text-slate-600 mb-3 line-clamp-3 leading-relaxed">
                                                        {item.descricao}
                                                    </p>
                                                )}
                                                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <FaCalendarCheck className="text-[#0072CE]" />
                                                        Publicação: <strong>{new Date(item.dataPublicacao).toLocaleDateString("pt-BR")}</strong>
                                                    </span>
                                                    {item.vagas && (
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <FaUserEdit className="text-[#0072CE]" />
                                                            Vagas: <strong>{item.vagas}</strong>
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="shrink-0">
                                            {item.linkEdital ? (
                                                <a
                                                    href={item.linkEdital}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="w-full lg:w-auto inline-flex items-center justify-center gap-2 bg-[#0072CE] hover:bg-[#005ba6] text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap"
                                                >
                                                    Acessar documentos
                                                    <FaArrowRight size={11} />
                                                </a>
                                            ) : (
                                                <span className="inline-block text-xs font-medium text-slate-400 bg-slate-50 px-4 py-2 rounded-xl border border-slate-200">
                                                    Edital indisponível
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    )}
                </section>

                {/* 4. Seção compacta "Sobre os dados" antes do rodapé */}
                <SobreOsDados
                    fonte="Secretaria Municipal de Administração e Recursos Humanos"
                    criterio="6.4"
                    ultimaAtualizacao={ultimaAtualizacao}
                />
            </main>
        </div>
    );
}
