"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { 
    FiArrowLeft, FiSave, FiCheckCircle, FiFileText, 
    FiExternalLink, FiAlertTriangle, FiUploadCloud 
} from "react-icons/fi";

export default function EditarLegislacaoPage({ params }: { params: { id: string } }) {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(true);
    
    // Form state
    const [tipo, setTipo] = useState("lei");
    const [numero, setNumero] = useState("");
    const [ano, setAno] = useState("");
    const [dataAto, setDataAto] = useState("");
    const [ementa, setEmenta] = useState("");
    const [orgaoResponsavel, setOrgaoResponsavel] = useState("Gabinete do Prefeito");
    const [arquivo, setArquivo] = useState("");
    const [ativo, setAtivo] = useState(true);
    const [situacaoPublicacao, setSituacaoPublicacao] = useState("publicado");

    // Metadados FEMURN
    const [codigoFemurn, setCodigoFemurn] = useState("");
    const [edicaoFemurn, setEdicaoFemurn] = useState("");
    const [publicadoEmFemurn, setPublicadoEmFemurn] = useState("");
    const [linkMateriaFemurn, setLinkMateriaFemurn] = useState("");
    const [origemIntegracao, setOrigemIntegracao] = useState("manual");
    const [necessitaRevisao, setNecessitaRevisao] = useState(false);
    const [pendenciasList, setPendenciasList] = useState<string[]>([]);

    useEffect(() => {
        const fetchLegislacao = async () => {
            try {
                const res = await fetch(`/api/admin/legislacao/${params.id}`);
                if (res.ok) {
                    const data = await res.json();
                    setTipo(data.tipo || "lei");
                    setNumero(data.numero || "");
                    setAno(data.ano ? data.ano.toString() : new Date().getFullYear().toString());
                    
                    if (data.dataAto) {
                        const d = new Date(data.dataAto);
                        setDataAto(!isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : "");
                    }
                    
                    setEmenta(data.ementa || "");
                    setOrgaoResponsavel(data.orgaoResponsavel || "Gabinete do Prefeito");
                    setArquivo(data.arquivo || "");
                    setAtivo(Boolean(data.ativo));
                    setSituacaoPublicacao(data.situacaoPublicacao || "publicado");

                    // FEMURN
                    setCodigoFemurn(data.codigoFemurn || "");
                    setEdicaoFemurn(data.edicaoFemurn || "");
                    if (data.publicadoEmFemurn) {
                        const dp = new Date(data.publicadoEmFemurn);
                        setPublicadoEmFemurn(!isNaN(dp.getTime()) ? dp.toISOString().slice(0, 10) : "");
                    }
                    setLinkMateriaFemurn(data.linkMateriaFemurn || "");
                    setOrigemIntegracao(data.origemIntegracao || "manual");
                    setNecessitaRevisao(Boolean(data.necessitaRevisao));

                    if (data.pendenciasRevisao) {
                        try {
                            const parsed = JSON.parse(data.pendenciasRevisao);
                            setPendenciasList(Array.isArray(parsed) ? parsed : [data.pendenciasRevisao]);
                        } catch {
                            setPendenciasList([data.pendenciasRevisao]);
                        }
                    }
                } else {
                    alert("Legislação não encontrada.");
                    router.push("/admin/legislacao");
                }
            } catch (error) {
                console.error("Erro ao buscar legislação:", error);
            } finally {
                setFetching(false);
            }
        };

        if (params.id) {
            fetchLegislacao();
        }
    }, [params.id, router]);

    const handleSalvar = async (aprovarDireto = false) => {
        if (!numero || !ano || !ementa) {
            alert("Campos obrigatórios: Tipo, Número, Ano e Ementa devem ser preenchidos.");
            return;
        }

        if (aprovarDireto && !dataAto) {
            if (!confirm("Aviso: A Data do Ato não foi informada. Deseja publicar mesmo assim?")) {
                return;
            }
        }

        setLoading(true);
        try {
            const situacaoFinal = aprovarDireto ? "publicado" : situacaoPublicacao;
            const ativoFinal = aprovarDireto ? true : ativo;
            const revisaoFinal = aprovarDireto ? false : necessitaRevisao;

            const payload: any = {
                tipo,
                numero,
                ano: parseInt(ano, 10),
                ementa,
                orgaoResponsavel,
                arquivo,
                ativo: ativoFinal,
                situacaoPublicacao: situacaoFinal,
                dataAto: dataAto || null,
                codigoFemurn: codigoFemurn || null,
                edicaoFemurn: edicaoFemurn || null,
                publicadoEmFemurn: publicadoEmFemurn || null,
                linkMateriaFemurn: linkMateriaFemurn || null,
                necessitaRevisao: revisaoFinal,
                pendenciasRevisao: aprovarDireto ? null : (pendenciasList.length > 0 ? JSON.stringify(pendenciasList) : null),
            };

            const res = await fetch(`/api/admin/legislacao/${params.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (res.ok) {
                router.push("/admin/legislacao");
                router.refresh();
            } else {
                const data = await res.json();
                alert(data.error || "Erro ao salvar legislação.");
            }
        } catch (error: any) {
            console.error("Erro ao atualizar:", error);
            alert(`Erro ao atualizar legislação: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    if (fetching) {
        return (
            <div className="flex justify-center items-center py-24">
                <div className="flex flex-col items-center gap-3">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                    <span className="text-sm text-gray-500">Carregando dados do ato...</span>
                </div>
            </div>
        );
    }

    const isDraft = situacaoPublicacao === "rascunho" || !ativo;
    const isFemurn = origemIntegracao === "femurn" || Boolean(codigoFemurn);

    return (
        <div className="max-w-5xl mx-auto space-y-6 pb-12">
            {/* Cabeçalho */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <Link 
                        href="/admin/legislacao" 
                        className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
                        title="Voltar para a lista"
                    >
                        <FiArrowLeft size={22} />
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800">
                            Revisão e Edição de Legislação
                        </h1>
                        <p className="text-xs text-gray-500">
                            ID: <span className="font-mono">{params.id}</span>
                            {isFemurn && <span className="ml-2 font-medium text-blue-600">• Importado da FEMURN</span>}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {isDraft && (
                        <button
                            type="button"
                            onClick={() => handleSalvar(true)}
                            disabled={loading}
                            className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg shadow-sm transition-all disabled:opacity-50"
                        >
                            <FiCheckCircle size={18} />
                            Aprovar e Publicar no Portal
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => handleSalvar(false)}
                        disabled={loading}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-sm transition-all disabled:opacity-50"
                    >
                        <FiSave size={18} />
                        Salvar Alterações
                    </button>
                </div>
            </div>

            {/* Alerta de Pendências de Revisão */}
            {(necessitaRevisao || pendenciasList.length > 0 || isDraft) && (
                <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-xl shadow-sm">
                    <div className="flex items-start gap-3">
                        <FiAlertTriangle className="text-amber-600 mt-0.5 flex-shrink-0" size={20} />
                        <div className="text-sm">
                            <h3 className="font-bold text-amber-900">
                                {isDraft ? "Ato em Rascunho / Pendente de Homologação" : "Ato com Pendências Identificadas"}
                            </h3>
                            <p className="text-amber-800 mt-0.5">
                                Confira o documento PDF anexo no Cloudflare R2, valide o número, a data do ato e a ementa antes de publicar.
                            </p>
                            {pendenciasList.length > 0 && (
                                <ul className="list-disc list-inside mt-2 space-y-1 text-xs text-amber-900 font-medium pl-1">
                                    {pendenciasList.map((pendencia, idx) => (
                                        <li key={idx}>{pendencia}</li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Formulário Principal */}
            <form onSubmit={(e) => { e.preventDefault(); handleSalvar(false); }} className="space-y-6">
                {/* Seção 1: Dados Oficiais da Norma */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-5">
                    <h2 className="text-base font-bold text-gray-800 border-b pb-2 flex items-center gap-2">
                        <FiFileText className="text-blue-600" />
                        Dados Oficiais da Norma
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Tipo de Norma <span className="text-red-500">*</span>
                            </label>
                            <select
                                value={tipo}
                                onChange={(e) => setTipo(e.target.value)}
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-gray-50/50"
                                required
                            >
                                <option value="lei">Lei Ordinária</option>
                                <option value="lei-complementar">Lei Complementar</option>
                                <option value="decreto">Decreto</option>
                                <option value="portaria">Portaria Geral</option>
                                <option value="portaria_diaria">Portaria de Diária (Atos Oficiais)</option>
                                <option value="resolucao">Resolução</option>
                                <option value="lei-organica">Lei Orgânica</option>
                            </select>
                            <span className="text-[11px] text-gray-500 mt-1 block">
                                {tipo.toLowerCase().includes("diaria") 
                                    ? "Exibida na seção de Atos Oficiais de /transparencia/diarias" 
                                    : "Exibida na página do tipo correspondente"}
                            </span>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Número do Ato <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                value={numero}
                                onChange={(e) => setNumero(e.target.value)}
                                placeholder="Ex: 042/2024 ou 042"
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                required
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Ano do Ato <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="number"
                                value={ano}
                                onChange={(e) => setAno(e.target.value)}
                                min="1950"
                                max="2100"
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                required
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Data do Ato (Assinatura)
                            </label>
                            <input
                                type="date"
                                value={dataAto}
                                onChange={(e) => setDataAto(e.target.value)}
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                            <span className="text-[11px] text-gray-500 mt-1 block">
                                Data em que a autoridade assinou o ato.
                            </span>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Órgão Responsável
                            </label>
                            <input
                                type="text"
                                value={orgaoResponsavel}
                                onChange={(e) => setOrgaoResponsavel(e.target.value)}
                                placeholder="Ex: Gabinete do Prefeito, Secretaria de Educação..."
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Situação de Publicação
                            </label>
                            <select
                                value={situacaoPublicacao}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setSituacaoPublicacao(val);
                                    if (val === "publicado") setAtivo(true);
                                    if (val === "rascunho") setAtivo(false);
                                }}
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-gray-50/50"
                            >
                                <option value="rascunho">Rascunho (Não visível ao cidadão)</option>
                                <option value="publicado">Publicado (Disponível no Portal)</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                            Ementa (Resumo Oficial do Ato) <span className="text-red-500">*</span>
                        </label>
                        <textarea
                            value={ementa}
                            onChange={(e) => setEmenta(e.target.value)}
                            placeholder="Descreve o teor ou objetivo da norma..."
                            rows={3}
                            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none resize-y"
                            required
                        />
                    </div>
                </div>

                {/* Seção 2: Metadados do Diário Oficial FEMURN */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
                    <h2 className="text-base font-bold text-gray-800 border-b pb-2 flex items-center justify-between">
                        <span className="flex items-center gap-2">
                            <FiFileText className="text-indigo-600" />
                            Origem e Metadados do Diário Oficial (FEMURN)
                        </span>
                        <span className="text-xs font-normal text-gray-500">
                            Origem: <strong className="uppercase">{origemIntegracao}</strong>
                        </span>
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Código da Matéria na FEMURN
                            </label>
                            <input
                                type="text"
                                value={codigoFemurn}
                                onChange={(e) => setCodigoFemurn(e.target.value)}
                                placeholder="Ex: 8DF12A..."
                                className="w-full px-3 py-2 text-sm font-mono border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                            <span className="text-[11px] text-gray-500 mt-1 block">
                                Código único permanente da publicação no Diário.
                            </span>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Edição FEMURN
                            </label>
                            <input
                                type="text"
                                value={edicaoFemurn}
                                onChange={(e) => setEdicaoFemurn(e.target.value)}
                                placeholder="Ex: 3450 ou Edição Ordinária"
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Data de Publicação na FEMURN
                            </label>
                            <input
                                type="date"
                                value={publicadoEmFemurn}
                                onChange={(e) => setPublicadoEmFemurn(e.target.value)}
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                            <span className="text-[11px] text-gray-500 mt-1 block">
                                Data de veiculação na edição da FEMURN.
                            </span>
                        </div>
                    </div>

                    {linkMateriaFemurn && (
                        <div className="text-xs bg-gray-50 p-3 rounded-lg border border-gray-200 flex items-center justify-between">
                            <span className="text-gray-600 truncate max-w-lg">
                                <strong>Link original da matéria:</strong> {linkMateriaFemurn}
                            </span>
                            <a
                                href={linkMateriaFemurn}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1 text-blue-600 hover:text-blue-800 font-semibold"
                            >
                                <FiExternalLink /> Abrir no Diário
                            </a>
                        </div>
                    )}
                </div>

                {/* Seção 3: Arquivo PDF no Cloudflare R2 */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
                    <div className="flex items-center justify-between border-b pb-2">
                        <h2 className="text-base font-bold text-gray-800 flex items-center gap-2">
                            <FiUploadCloud className="text-emerald-600" />
                            Arquivo Digital (PDF) no Cloudflare R2
                        </h2>
                        {arquivo && (
                            <a
                                href={arquivo}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg hover:bg-blue-100 transition-colors"
                            >
                                <FiExternalLink size={14} />
                                Abrir PDF em Nova Aba
                            </a>
                        )}
                    </div>

                    {arquivo ? (
                        <div className="space-y-3">
                            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between text-xs">
                                <div className="truncate max-w-2xl">
                                    <span className="font-bold text-emerald-800">Arquivo vinculado:</span>{" "}
                                    <span className="font-mono text-emerald-900">{arquivo}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setArquivo("")}
                                    className="text-red-600 hover:text-red-800 font-bold ml-2"
                                >
                                    Alterar Arquivo
                                </button>
                            </div>

                            {/* Prévia do PDF embutida */}
                            <div className="border border-gray-200 rounded-xl overflow-hidden bg-gray-100 h-96">
                                <iframe
                                    src={`${arquivo}#toolbar=1`}
                                    title="Prévia do PDF"
                                    className="w-full h-full"
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="p-6 border-2 border-dashed border-gray-300 rounded-xl text-center space-y-3">
                            <p className="text-sm font-semibold text-gray-700">Nenhum arquivo PDF vinculado a este ato.</p>
                            <label className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg font-medium text-sm hover:bg-blue-700 cursor-pointer transition-colors shadow-sm">
                                <FiUploadCloud />
                                Fazer Upload de PDF para o R2
                                <input
                                    type="file"
                                    accept=".pdf"
                                    className="hidden"
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                            const formData = new FormData();
                                            formData.append("file", file);
                                            try {
                                                const res = await fetch("/api/upload", { method: "POST", body: formData });
                                                if (res.ok) {
                                                    const data = await res.json();
                                                    setArquivo(data.url);
                                                } else {
                                                    const errData = await res.json();
                                                    alert(`Erro no upload: ${errData.error || "Erro desconhecido"}`);
                                                }
                                            } catch (err: any) {
                                                alert(`Erro no upload: ${err.message}`);
                                            }
                                        }
                                    }}
                                />
                            </label>
                        </div>
                    )}
                </div>

                {/* Rodapé e Botões */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-gray-200">
                    <div className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            id="ativo-chk"
                            checked={ativo}
                            onChange={(e) => setAtivo(e.target.checked)}
                            className="h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                        />
                        <label htmlFor="ativo-chk" className="text-xs text-gray-700 font-medium">
                            Ato ativo (visível publicamente após aprovação)
                        </label>
                    </div>

                    <div className="flex items-center gap-3">
                        <Link
                            href="/admin/legislacao"
                            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900 font-medium transition-colors"
                        >
                            Voltar
                        </Link>
                        {isDraft && (
                            <button
                                type="button"
                                onClick={() => handleSalvar(true)}
                                disabled={loading}
                                className="flex items-center gap-2 px-5 py-2.5 bg-green-600 hover:bg-green-700 text-white text-sm font-bold rounded-lg shadow transition-all disabled:opacity-50"
                            >
                                <FiCheckCircle size={18} />
                                Aprovar e Publicar
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => handleSalvar(false)}
                            disabled={loading}
                            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-lg shadow transition-all disabled:opacity-50"
                        >
                            <FiSave size={18} />
                            Salvar Alterações
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}
