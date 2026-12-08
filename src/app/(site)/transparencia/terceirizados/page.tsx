"use client";
import { useState, useEffect } from "react";
import PageHeader from "@/components/PageHeader";
import { Info, FileText, GraduationCap, Briefcase, UserCheck, UserPlus, Building } from "lucide-react";
import { FaInfoCircle, FaSpinner } from "react-icons/fa";
import Link from "next/link";
import TransparencyFilters from "@/components/transparencia/TransparencyFilters";
import DeclaracaoInexistenciaCard, { type DeclaracaoStatus } from "@/components/transparencia/DeclaracaoInexistenciaCard";
import EstadoConsulta from "@/components/transparencia/EstadoConsulta";
import SobreOsDados from "@/components/transparencia/SobreOsDados";
import { exportToCSV, exportToJSON, exportToPDF, exportToXLSX } from "@/lib/exportUtils";

type Terceirizado = {
    id: string;
    nome: string;
    empresa: string;
    funcao: string;
    unidadeLotacao: string;
    dataInicio: string;
    dataFim: string | null;
    status: string;
};

export default function TerceirizadosPage() {
    const [terceirizados, setTerceirizados] = useState<Terceirizado[]>([]);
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

    const fetchTerceirizados = async () => {
        setLoading(true);
        setErro(false);
        try {
            const query = new URLSearchParams({ 
                query: busca,
                ano,
                mes,
                status
            });
            const res = await fetch(`/api/terceirizados?${query.toString()}`, { cache: "no-store" });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            setTerceirizados(data.items || []);
        } catch (error) {
            console.error("Erro ao buscar terceirizados:", error);
            setErro(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchTerceirizados();
    }, [busca, ano, mes, status]);

    const handleClearFilters = () => {
        setBusca("");
        setAno("2026");
        setMes("");
        setStatus("");
    };

    const handleExport = (format: "pdf" | "csv" | "json" | "xlsx") => {
        const payload = terceirizados.map(t => ({
            "Nome": t.nome,
            "Empresa": t.empresa,
            "Função": t.funcao,
            "Lotação": t.unidadeLotacao,
            "Início": new Date(t.dataInicio).toLocaleDateString('pt-BR'),
            "Término": t.dataFim ? new Date(t.dataFim).toLocaleDateString('pt-BR') : "Vigente",
            "Status": t.status
        }));

        const filename = `terceirizados_lajes_pintadas`;
        const title = `Relatório de Terceirizados – Município de Lajes Pintadas/RN`;

        if (format === "csv") exportToCSV(payload, filename);
        else if (format === "json") exportToJSON(payload, filename);
        else if (format === "xlsx") exportToXLSX(payload, filename);
        else exportToPDF(payload, filename, title);
    };

    return (
        <div className="bg-[#f8fafc] min-h-screen font-['Montserrat',sans-serif]">
            <PageHeader
                title="Terceirizados"
                subtitle="Consulte a relação de pessoal terceirizado e as empresas prestadoras de serviço."
                variant="premium"
                icon={<UserPlus className="text-white" size={32} />}
                breadcrumbs={[
                    { label: "Início", href: "/" },
                    { label: "Transparência", href: "/transparencia" },
                    { label: "Terceirizados" }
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
                    placeholder="Buscar por nome, empresa ou função..."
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
                    modulo="terceirizados"
                    criterioPntp="6.6"
                    exercicio={ano}
                    buscaAtiva={Boolean(busca.trim() || mes !== "" || status !== "")}
                    ocultarSeVazio={true}
                    onStatusChange={setDeclaracaoStatus}
                />

                {loading ? (
                    <EstadoConsulta tipo="carregando" mensagem="Consultando relação de terceirizados..." />
                ) : erro ? (
                    <EstadoConsulta
                        tipo="erro"
                        mensagem="Não foi possível carregar os dados de terceirizados."
                        onTentarNovamente={() => void fetchTerceirizados()}
                    />
                ) : terceirizados.length === 0 ? (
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
                                    <UserCheck className="text-blue-600" /> Relação de Terceirizados
                                </h2>
                                <p className="text-slate-500 font-medium">Dados conforme contratos de prestação de serviços vigentes.</p>
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50 text-slate-400 text-[10px] font-black uppercase tracking-[0.2em]">
                                        <th className="px-8 py-5 text-left">Profissional / Função</th>
                                        <th className="px-8 py-5 text-left">Empresa Contratada</th>
                                        <th className="px-8 py-5 text-left">Unidade de Lotação</th>
                                        <th className="px-8 py-5 text-left whitespace-nowrap">Início</th>
                                        <th className="px-8 py-5 text-center">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {terceirizados.map((t) => (
                                        <tr key={t.id} className="hover:bg-blue-50/30 transition-colors group align-top">
                                            <td className="px-8 py-6">
                                                <div className="font-bold text-slate-900 group-hover:text-blue-700 transition-colors">{t.nome}</div>
                                                <div className="text-[10px] font-black text-slate-400 uppercase tracking-wider">{t.funcao}</div>
                                            </td>
                                            <td className="px-8 py-6">
                                                <div className="flex items-center gap-2">
                                                    <Building size={14} className="text-blue-500" />
                                                    <div className="text-sm font-semibold text-slate-600">{t.empresa}</div>
                                                </div>
                                            </td>
                                            <td className="px-8 py-6">
                                                <div className="text-[10px] font-black text-blue-500 uppercase tracking-wider">{t.unidadeLotacao}</div>
                                            </td>
                                            <td className="px-8 py-6 whitespace-nowrap tabular-nums">
                                                <div className="text-sm font-medium text-slate-500">
                                                    {new Date(t.dataInicio).toLocaleDateString('pt-BR')}
                                                </div>
                                            </td>
                                            <td className="px-8 py-6 text-center">
                                                <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-sm ${
                                                    t.status === 'ativo' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                                                }`}>
                                                    {t.status}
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
                    <h2 className="text-base font-bold text-slate-900">Controle de Terceirização</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                        Em conformidade com as diretrizes de transparência pública (Critério 6.6 do PNTP 2026), esta seção apresenta a relação de profissionais vinculados a empresas prestadoras de serviço ou a respectiva declaração oficial quando não houver contratações vigentes no exercício.
                    </p>
                </div>

                <SobreOsDados
                    fonte="Secretaria Municipal de Administração e Recursos Humanos"
                    criterio="6.6"
                />
            </div>
        </div>
    );
}
