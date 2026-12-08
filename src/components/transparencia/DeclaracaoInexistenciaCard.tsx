"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ChevronDown, FileDown } from "lucide-react";
import { obterModeloDeclaracao } from "@/lib/declaracoes-catalogo";
import { detectarDivergenciaExercicioDeclaracao } from "@/lib/declaracao-validacao";
import { exportToPDF } from "@/lib/exportUtils";
import { MUNICIPIO } from "@/config/municipio";

export interface DeclaracaoPublica {
    id: string;
    modulo: string;
    criterioPntp: string | null;
    orgaoResponsavel: string;
    exercicio: number;
    competencia: string | null;
    tipoSituacao: string;
    textoDeclaracao: string;
    fundamentoLegal: string | null;
    responsavelNome: string;
    responsavelCargo: string | null;
    arquivoAssinadoUrl: string | null;
    dataEmissao: string;
    dataConferencia: string;
    ativa: boolean;
}

export interface DeclaracaoStatus {
    loading: boolean;
    error: boolean;
    hasDeclaracao: boolean;
    declaracao: DeclaracaoPublica | null;
}

export interface DeclaracaoInexistenciaCardProps {
    modulo: string;
    criterioPntp?: string;
    exercicio?: number | string;
    declaracaoInicial?: DeclaracaoPublica | null;
    titulo?: string;
    escopo?: string;
    tituloFallback?: string;
    textoFallback?: string;
    ocultarSeVazio?: boolean;
    ocultarQuandoBuscaAtiva?: boolean;
    buscaAtiva?: boolean;
    compacto?: boolean;
    onStatusChange?: (status: DeclaracaoStatus) => void;
}

function normalizarExercicio(exercicio?: number | string): string {
    if (exercicio === undefined || exercicio === null) return "";
    const valor = String(exercicio).trim();
    if (!valor || valor.toUpperCase() === "TODOS") return "";
    return valor;
}

export default function DeclaracaoInexistenciaCard({
    modulo,
    criterioPntp,
    exercicio,
    declaracaoInicial = null,
    titulo,
    escopo,
    tituloFallback,
    ocultarSeVazio = true,
    ocultarQuandoBuscaAtiva = true,
    buscaAtiva = false,
    compacto = false,
    onStatusChange,
}: DeclaracaoInexistenciaCardProps) {
    const modelo = obterModeloDeclaracao(modulo || criterioPntp);
    const exercicioNormalizado = normalizarExercicio(exercicio);

    const [declaracao, setDeclaracao] = useState<DeclaracaoPublica | null>(declaracaoInicial);
    const [carregando, setCarregando] = useState<boolean>(!declaracaoInicial);
    const [erro, setErro] = useState<boolean>(false);

    const notificarStatus = useCallback(
        (status: DeclaracaoStatus) => {
            onStatusChange?.(status);
        },
        [onStatusChange]
    );

    const carregarDeclaracao = useCallback(async () => {
        if (declaracaoInicial) {
            setDeclaracao(declaracaoInicial);
            setCarregando(false);
            setErro(false);
            notificarStatus({
                loading: false,
                error: false,
                hasDeclaracao: true,
                declaracao: declaracaoInicial,
            });
            return;
        }

        setDeclaracao(null);
        setCarregando(true);
        setErro(false);
        notificarStatus({
            loading: true,
            error: false,
            hasDeclaracao: false,
            declaracao: null,
        });

        try {
            const params = new URLSearchParams();
            params.set("modulo", modulo);
            params.set("apenasAtivas", "true");
            if (criterioPntp) params.set("criterioPntp", criterioPntp);
            if (exercicioNormalizado) {
                params.set("exercicio", exercicioNormalizado);
            }

            const res = await fetch(`/api/declaracoes?${params.toString()}`, {
                cache: "no-store",
            });

            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`);
            }

            const data = await res.json();
            const registro: DeclaracaoPublica | null = data.items?.[0] || null;
            setDeclaracao(registro);
            setErro(false);
            setCarregando(false);
            notificarStatus({
                loading: false,
                error: false,
                hasDeclaracao: Boolean(registro),
                declaracao: registro,
            });
        } catch {
            setDeclaracao(null);
            setErro(true);
            setCarregando(false);
            notificarStatus({
                loading: false,
                error: true,
                hasDeclaracao: false,
                declaracao: null,
            });
        }
    }, [modulo, criterioPntp, exercicioNormalizado, declaracaoInicial, notificarStatus]);

    useEffect(() => {
        void carregarDeclaracao();
    }, [carregarDeclaracao]);

    if (ocultarQuandoBuscaAtiva && buscaAtiva) {
        return null;
    }

    if (erro) {
        return (
            <section
                aria-label="Erro ao consultar declaração oficial"
                className="bg-white rounded-2xl border border-rose-200 p-5 text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
                <p className="text-xs sm:text-sm font-medium text-slate-700">
                    Não foi possível consultar a declaração oficial para o período selecionado.
                </p>
                <button
                    type="button"
                    onClick={() => void carregarDeclaracao()}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                >
                    Tentar novamente
                </button>
            </section>
        );
    }

    if (carregando) {
        if (ocultarSeVazio) return null;
        return (
            <section
                aria-label="Carregando declaração oficial"
                className="bg-white rounded-2xl border border-slate-200 p-5 text-left"
            >
                <p className="text-xs sm:text-sm text-slate-500 font-medium">
                    Consultando declaração oficial do período...
                </p>
            </section>
        );
    }

    if (!declaracao) {
        return null;
    }

    const anoRef = declaracao.exercicio;
    const competenciaRef = declaracao.competencia || "Exercício Anual";
    const periodoCoberto =
        competenciaRef && competenciaRef !== String(anoRef)
            ? `Exercício ${anoRef} (${competenciaRef})`
            : `Exercício ${anoRef}`;
    const criterioEfetivo = declaracao.criterioPntp || criterioPntp || modelo.criterioPntp;
    const orgaoRef = declaracao.orgaoResponsavel || modelo.orgaoResponsavelPadrao;
    const responsavelRef = declaracao.responsavelNome || modelo.responsavelNomePadrao;
    const cargoRef = declaracao.responsavelCargo || modelo.responsavelCargoPadrao;
    const fundamentoRef = declaracao.fundamentoLegal || modelo.fundamentoLegalPadrao;
    const assuntoTitulo = titulo || tituloFallback || modelo.titulo;
    const tipoLabel =
        declaracao.tipoSituacao === "nao_aplicavel"
            ? "Declaração de Não Aplicabilidade Legal"
            : "Declaração Oficial de Inexistência";

    const dataEmissaoFormatada = declaracao.dataEmissao
        ? new Date(declaracao.dataEmissao).toLocaleDateString("pt-BR")
        : new Date().toLocaleDateString("pt-BR");
    const dataConferenciaFormatada = declaracao.dataConferencia
        ? new Date(declaracao.dataConferencia).toLocaleDateString("pt-BR")
        : dataEmissaoFormatada;

    const divergencia = detectarDivergenciaExercicioDeclaracao(declaracao);

    const handleDownloadPDF = () => {
        const rows = [
            {
                "Referência": "Ente Público",
                "Informação Oficial": `${MUNICIPIO.nomeCompleto} (${MUNICIPIO.uf}) — CNPJ ${MUNICIPIO.cnpj}`,
            },
            {
                "Referência": "Identificador do Registro",
                "Informação Oficial": declaracao.id,
            },
            {
                "Referência": "Tipo de Ato",
                "Informação Oficial": tipoLabel,
            },
            {
                "Referência": "Assunto",
                "Informação Oficial": assuntoTitulo,
            },
            ...(escopo
                ? [
                      {
                          "Referência": "Alcance / Recorte",
                          "Informação Oficial": escopo,
                      },
                  ]
                : []),
            {
                "Referência": "Período Coberto",
                "Informação Oficial": periodoCoberto,
            },
            {
                "Referência": "Critério PNTP 2026",
                "Informação Oficial": criterioEfetivo ? `Critério ${criterioEfetivo}` : "PNTP 2026",
            },
            {
                "Referência": "Texto Oficial da Declaração",
                "Informação Oficial": declaracao.textoDeclaracao,
            },
            {
                "Referência": "Fundamento Legal",
                "Informação Oficial": fundamentoRef,
            },
            {
                "Referência": "Órgão Emissor",
                "Informação Oficial": orgaoRef,
            },
            {
                "Referência": "Responsável pela Emissão",
                "Informação Oficial": `${responsavelRef}${cargoRef ? ` — ${cargoRef}` : ""}`,
            },
            {
                "Referência": "Data de Emissão",
                "Informação Oficial": dataEmissaoFormatada,
            },
            {
                "Referência": "Data de Conferência",
                "Informação Oficial": dataConferenciaFormatada,
            },
        ];

        exportToPDF(
            rows,
            `declaracao_${declaracao.modulo || modulo}_${anoRef}_${declaracao.id.slice(-6)}`,
            `${tipoLabel} — ${assuntoTitulo}`,
            {
                orgao: orgaoRef,
                periodo: periodoCoberto,
                fonte: "Portal da Transparência — Prefeitura Municipal de Lajes Pintadas/RN",
            }
        );
    };

    return (
        <section
            aria-label={`${tipoLabel} — ${assuntoTitulo}`}
            data-declaracao-id={declaracao.id}
            data-declaracao-exercicio={anoRef}
            className="bg-white rounded-2xl border border-slate-200 shadow-xs text-left w-full overflow-hidden"
        >
            <div className={compacto ? "p-5 space-y-4" : "p-5 sm:p-6 space-y-5"}>
                {/* Cabeçalho: título e período à esquerda; botão à direita no desktop e abaixo no celular */}
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-100 pb-4">
                    <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                {tipoLabel}
                            </span>
                            {escopo && (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium">
                                    Alcance: {escopo}
                                </span>
                            )}
                        </div>

                        <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug break-words">
                            {assuntoTitulo}
                        </h3>

                        <p className="text-xs sm:text-sm font-semibold text-[#0072CE]">
                            Período coberto: {periodoCoberto}
                        </p>
                    </div>

                    <div className="shrink-0 w-full sm:w-auto">
                        {declaracao.arquivoAssinadoUrl ? (
                            <a
                                href={declaracao.arquivoAssinadoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0072CE] hover:bg-[#005ba6] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                            >
                                <FileDown className="w-4 h-4 shrink-0" />
                                Baixar declaração (PDF)
                            </a>
                        ) : (
                            <button
                                type="button"
                                onClick={handleDownloadPDF}
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0072CE] hover:bg-[#005ba6] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                            >
                                <FileDown className="w-4 h-4 shrink-0" />
                                Baixar declaração (PDF)
                            </button>
                        )}
                    </div>
                </div>

                {/* Aviso discreto quando houver divergência entre o exercício cadastrado e o texto oficial */}
                {divergencia.divergente && divergencia.mensagem && (
                    <div
                        role="note"
                        className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900"
                    >
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <p className="leading-relaxed">{divergencia.mensagem}</p>
                    </div>
                )}

                {/* Texto oficial */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 sm:p-5">
                    <p className="text-sm sm:text-[15px] text-slate-800 leading-relaxed break-words">
                        {declaracao.textoDeclaracao}
                    </p>
                </div>

                {/* Metadados principais */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-700">
                    <div>
                        <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Órgão emissor
                        </span>
                        <span className="font-semibold text-slate-900 break-words">{orgaoRef}</span>
                    </div>
                    <div>
                        <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Data de emissão
                        </span>
                        <span className="font-semibold text-slate-900">{dataEmissaoFormatada}</span>
                    </div>
                </div>

                {/* Detalhes agrupados do documento */}
                <details className="group border border-slate-200 rounded-xl bg-slate-50/50">
                    <summary className="list-none cursor-pointer px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-slate-900 select-none">
                        <span>Detalhes do documento</span>
                        <ChevronDown className="w-4 h-4 text-slate-500 transition-transform group-open:rotate-180" />
                    </summary>
                    <dl className="px-4 pb-4 pt-2 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
                        <div>
                            <dt className="font-semibold text-slate-700">CNPJ</dt>
                            <dd className="break-words">
                                {MUNICIPIO.cnpj} — {MUNICIPIO.nomeCompleto} ({MUNICIPIO.uf})
                            </dd>
                        </div>
                        <div>
                            <dt className="font-semibold text-slate-700">Critério PNTP</dt>
                            <dd>{criterioEfetivo ? `Critério ${criterioEfetivo} — PNTP 2026` : "PNTP 2026"}</dd>
                        </div>
                        <div className="sm:col-span-2">
                            <dt className="font-semibold text-slate-700">Fundamento legal</dt>
                            <dd className="break-words">{fundamentoRef}</dd>
                        </div>
                        <div>
                            <dt className="font-semibold text-slate-700">Responsável</dt>
                            <dd className="break-words">
                                {responsavelRef}
                                {cargoRef ? ` (${cargoRef})` : ""}
                            </dd>
                        </div>
                        <div>
                            <dt className="font-semibold text-slate-700">Conferência / Registro</dt>
                            <dd className="break-words">
                                {dataConferenciaFormatada} • ID {declaracao.id}
                            </dd>
                        </div>
                    </dl>
                </details>
            </div>
        </section>
    );
}
