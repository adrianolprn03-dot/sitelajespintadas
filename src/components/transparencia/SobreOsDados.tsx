"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, ExternalLink, RefreshCw } from "lucide-react";

export interface SobreOsDadosProps {
    fonte?: string;
    ultimaAtualizacao?: string | null;
    dataConferencia?: string | null;
    criterio?: string;
    requisito?: string;
    status?: string;
    contained?: boolean;
    exibirDataConsulta?: boolean;
    className?: string;
}

export default function SobreOsDados({
    fonte = "Prefeitura Municipal de Lajes Pintadas/RN — Portal da Transparência (LAI nº 12.527/2011 e PNTP 2026)",
    ultimaAtualizacao,
    dataConferencia,
    criterio,
    contained = false,
    exibirDataConsulta = true,
    className = "",
}: SobreOsDadosProps) {
    const [dataConsulta, setDataConsulta] = useState<string>("");

    useEffect(() => {
        if (!exibirDataConsulta) return;
        setDataConsulta(
            new Date().toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
            })
        );
    }, [exibirDataConsulta]);

    const atualizacaoEfetiva = ultimaAtualizacao || dataConferencia || null;
    const wrapperClass = contained ? `site-container ${className}`.trim() : `w-full ${className}`.trim();

    return (
        <section
            aria-label="Sobre os dados"
            className={`${wrapperClass} mt-10`}
        >
            <div className="bg-slate-50/80 border border-slate-200 border-t-2 border-t-slate-300 rounded-2xl p-5 sm:p-6 text-left">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                        <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                            Sobre os dados
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed break-words">
                            <span className="font-semibold text-slate-700">Fonte:</span>{" "}
                            {fonte}
                            {criterio ? ` • Critério PNTP ${criterio}` : ""}
                        </p>

                        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-y-1.5 gap-x-5 pt-1 text-xs text-slate-600">
                            {atualizacaoEfetiva && (
                                <span className="inline-flex items-center gap-1.5">
                                    <RefreshCw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    <span>
                                        Última atualização efetiva:{" "}
                                        <strong className="font-semibold text-slate-800">
                                            {atualizacaoEfetiva}
                                        </strong>
                                    </span>
                                </span>
                            )}
                            {exibirDataConsulta && dataConsulta && (
                                <span className="inline-flex items-center gap-1.5">
                                    <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    <span>
                                        Data da consulta:{" "}
                                        <strong className="font-semibold text-slate-800">
                                            {dataConsulta}
                                        </strong>
                                    </span>
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 shrink-0">
                        <Link
                            href="/servicos/esic"
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 transition-colors"
                        >
                            Solicitar informação via e-SIC
                            <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        </Link>
                        <Link
                            href="/transparencia/radar"
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-semibold text-slate-800 transition-colors"
                        >
                            Consultar Radar PNTP
                            <ExternalLink className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        </Link>
                    </div>
                </div>
            </div>
        </section>
    );
}
