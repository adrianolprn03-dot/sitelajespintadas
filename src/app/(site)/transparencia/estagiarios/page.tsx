"use client";
import { useState, useEffect } from "react";
import PageHeader from "@/components/PageHeader";
import { Info, FileText, GraduationCap, Briefcase, UserCheck, Loader2 } from "lucide-react";
import { FaInfoCircle, FaSpinner } from "react-icons/fa";
import Link from "next/link";
import TransparencyFilters from "@/components/transparencia/TransparencyFilters";
import DeclaracaoInexistenciaCard, { type DeclaracaoStatus } from "@/components/transparencia/DeclaracaoInexistenciaCard";
import EstadoConsulta from "@/components/transparencia/EstadoConsulta";
import SobreOsDados from "@/components/transparencia/SobreOsDados";
import { exportToCSV, exportToJSON, exportToPDF, exportToXLSX } from "@/lib/exportUtils";

type Estagiario = {
    id: string;
    nome: string;
    instituicaoEnsino: string;
    unidadeLotacao: string;
    dataInicio: string;
    dataFim: string | null;
    valorBolsa: number;
    status: string;
};

export default function EstagiariosPage() {
    const [estagiarios, setEstagiarios] = useState<Estagiario[]>([]);
    const [loading, setLoading] = useState(true);
    const [erro, setErro] = useState(false);
    const [busca, setBusca] = useState("");
    const [ano, setAno] = useState("2026");
    const [mes, setMes] = useState("");
    const [status, setStatus] = useState("");
    const [declaracaoStatus, setDeclaracaoStatus] = useState<DeclaracaoStatus>({
        loading: true,
        error: false,
        hasDeclaracao: false,
        declaracao: null,
    });

    const fetchEstagiarios = async () => {
        setLoading(true);
        setErro(false);
        try {
            const query = new URLSearchParams({
                query: busca,
                ano,
                mes,
                status
            });
            const res = await fetch(`/api/estagiarios?${query.toString()}`, { cache: "no-store" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            setEstagiarios(data.items || []);
        } catch (error) {
            console.error("Erro ao buscar estagiários:", error);
            setErro(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchEstagiarios();
    }, [busca, ano, mes, status]);

    const handleClearFilters = () => {
        setBusca("");
        setAno("2026");
        setMes("");
        setStatus("");
    };

    const handleExport = (format: "pdf" | "csv" | "json" | "xlsx") => {
        const payload = estagiarios.map(e => ({
            "Nome": e.nome,
            "Instituição": e.instituicaoEnsino,
            "Lotação": e.unidadeLotacao,
            "Início": new Date(e.dataInicio).toLocaleDateString('pt-BR'),
            "Término": e.dataFim ? new Date(e.dataFim).toLocaleDateString('pt-BR') : "Vigente",
            "Bolsa": new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(e.valorBolsa),
            "Status": e.status
        }));

        const filename = `estagiarios_lajes_pintadas`;
        const title = `Relatório de Estagiários – Município de Lajes Pintadas/RN`;

        if (format === "csv") exportToCSV(payload, filename);
        else if (format === "json") exportToJSON(payload, filename);
        else if (format === "xlsx") exportToXLSX(payload, filename);
        else exportToPDF(payload, filename, title);
    };

    const temDadosOriginalmente = estagiarios.length > 0 || busca !== "" || mes !== "";

    return (
        <div className="bg-[#f8fafc] min-h-screen font-['Montserrat',sans-serif]">
            <PageHeader
                title="Estagiários"
                subtitle="Consulte a relação de estagiários e os termos de compromisso de estágio."
                variant="premium"
                icon={<Briefcase className="text-white" size={32} />}
                breadcrumbs={[
                    { label: "Início", href: "/" },
                    { label: "Transparência", href: "/transparencia" },
                    { label: "Estagiários" }
                ]}
            />

            <main className="site-container pt-10 space-y-6">
                <TransparencyFilters
                    searchValue={busca}
                    onSearch={setBusca}
                    currentYear={ano}
                    onYearChange={setAno}
                    currentMonth={mes}
                    onMonthChange={setMes}
                    onClear={handleClearFilters}
                    onExport={handleExport}
                    placeholder="Buscar por nome, instituição ou lotação..."
                >
                    <div className="w-full sm:w-48">
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Situação (Tipo)</label>
                        <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-100 rounded-xl py-3 px-4 text-xs focus:ring-2 focus:ring-blue-500/10 focus:bg-white focus:border-blue-300 transition-all font-black text-slate-700 outline-none cursor-pointer"
                        >
                            <option value="">Todas as Situações</option>
                            <option value="ativo">Ativos</option>
                            <option value="encerrado">Encerrados</option>
                        </select>
                    </div>
                </TransparencyFilters>

                <DeclaracaoInexistenciaCard
                    modulo="estagiarios"
                    criterioPntp="6.5"
                    exercicio={ano}
                    buscaAtiva={Boolean(busca.trim() || mes !== "" || status !== "")}
                    ocultarSeVazio={true}
                    onStatusChange={setDeclaracaoStatus}
                />

                {loading ? (
                    <EstadoConsulta tipo="carregando" mensagem="Consultando relação de estagiários..." />
                ) : erro ? (
                    <EstadoConsulta
                        tipo="erro"
                        mensagem="Não foi possível carregar os dados de estagiários."
                        onTentarNovamente={() => void fetchEstagiarios()}
                    />
                ) : estagiarios.length === 0 ? (
                    busca.trim() !== "" || mes !== "" || status !== "" || (!declaracaoStatus.loading && !declaracaoStatus.hasDeclaracao) ? (
                        <EstadoConsulta
                            tipo={busca.trim() !== "" || mes !== "" || status !== "" ? "vazio-filtros" : "vazio-periodo"}
                            onLimparFiltros={handleClearFilters}
                        />
                    ) : null
                ) : (
                    <div className="bg-white rounded-[2rem] shadow-2xl shadow-blue-500/5 border border-slate-100 overflow-hidden">
                        <div className="p-8 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
                            <div>
                                <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
                                    <UserCheck className="text-blue-600" /> Relação de Estagiários
                                </h2>
                                <p className="text-slate-500 font-medium">Dados atualizados conforme Termos de Compromisso vigentes.</p>
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 text-slate-400 text-[10px] font-black uppercase tracking-[0.2em]">
                                        <th className="px-8 py-5 text-left">Nome do Estagiário</th>
                                        <th className="px-8 py-5 text-left">Instituição / Lotação</th>
                                        <th className="px-8 py-5 text-left whitespace-nowrap">Período</th>
                                        <th className="px-8 py-5 text-right whitespace-nowrap">Bolsa-Auxílio</th>
                                        <th className="px-8 py-5 text-center">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {estagiarios.map((e) => (
                                        <tr key={e.id} className="hover:bg-blue-50/30 transition-colors group align-top">
                                            <td className="px-8 py-6">
                                                <div className="font-bold text-slate-900 group-hover:text-blue-700 transition-colors">{e.nome}</div>
                                            </td>
                                            <td className="px-8 py-6">
                                                <div className="text-sm font-semibold text-slate-600">{e.instituicaoEnsino}</div>
                                                <div className="text-[10px] font-black text-blue-500 uppercase tracking-wider">{e.unidadeLotacao}</div>
                                            </td>
                                            <td className="px-8 py-6 whitespace-nowrap tabular-nums">
                                                <div className="text-sm font-medium text-slate-500">
                                                    {new Date(e.dataInicio).toLocaleDateString('pt-BR')}
                                                    {e.dataFim ? ` — ${new Date(e.dataFim).toLocaleDateString('pt-BR')}` : " (Vigente)"}
                                                </div>
                                            </td>
                                            <td className="px-8 py-6 text-right whitespace-nowrap tabular-nums">
                                                <div className="font-mono font-bold text-slate-700">
                                                    {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(e.valorBolsa)}
                                                </div>
                                            </td>
                                            <td className="px-8 py-6 text-center">
                                                <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-sm ${e.status === 'ativo' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                                                    }`}>
                                                    {e.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </main>

            <div className="site-container py-10 space-y-8">
                <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-3">
                    <h2 className="text-base font-bold text-slate-900">Ocupação e Transparência</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                        Em atendimento à Lei de Diretrizes e Bases da Educação e à Lei nº 11.788/2008 (Lei do Estágio), esta seção disponibiliza informações sobre estudantes com vínculo de estágio na administração municipal.
                    </p>
                </div>

                <SobreOsDados
                    fonte="Secretaria Municipal de Administração e Recursos Humanos"
                    criterio="6.5"
                />
            </div>
        </div>
    );
}
