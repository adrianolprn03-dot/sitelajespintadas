"use client";

import { AlertCircle, Loader2, SearchX } from "lucide-react";

export type TipoEstadoConsulta = "carregando" | "erro" | "vazio-filtros" | "vazio-periodo";

interface EstadoConsultaProps {
    tipo: TipoEstadoConsulta;
    mensagem?: string;
    descricao?: string;
    onLimparFiltros?: () => void;
    onTentarNovamente?: () => void;
    className?: string;
}

export default function EstadoConsulta({
    tipo,
    mensagem,
    descricao,
    onLimparFiltros,
    onTentarNovamente,
    className = "",
}: EstadoConsultaProps) {
    if (tipo === "carregando") {
        return (
            <div
                role="status"
                aria-live="polite"
                className={`bg-white border border-slate-200 rounded-2xl p-10 text-center flex flex-col items-center justify-center gap-3 ${className}`}
            >
                <Loader2 className="w-6 h-6 text-[#0072CE] animate-spin" />
                <p className="text-sm font-semibold text-slate-600">
                    {mensagem || "Carregando registros..."}
                </p>
            </div>
        );
    }

    if (tipo === "erro") {
        return (
            <div
                role="alert"
                className={`bg-white border border-rose-200 rounded-2xl p-8 text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${className}`}
            >
                <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <p className="text-sm font-bold text-slate-900">
                            {mensagem || "Não foi possível carregar os registros. Tente novamente."}
                        </p>
                        {descricao && (
                            <p className="text-xs text-slate-600">{descricao}</p>
                        )}
                    </div>
                </div>
                {onTentarNovamente && (
                    <button
                        type="button"
                        onClick={onTentarNovamente}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                    >
                        Tentar novamente
                    </button>
                )}
            </div>
        );
    }

    const isFiltros = tipo === "vazio-filtros";
    const tituloFinal = isFiltros
        ? mensagem || "Nenhum resultado para os filtros selecionados"
        : mensagem || "Nenhum registro publicado para o período selecionado.";
    const descricaoFinal =
        descricao ||
        (isFiltros
            ? "Ajuste os termos de busca ou limpe os filtros para visualizar os registros disponíveis."
            : "Consulte outro exercício nos filtros acima ou acompanhe novas publicações.");

    return (
        <div
            className={`bg-white border border-slate-200 rounded-2xl p-8 text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${className}`}
        >
            <div className="flex items-start gap-3">
                <SearchX className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-900">{tituloFinal}</p>
                    <p className="text-xs text-slate-600">{descricaoFinal}</p>
                </div>
            </div>
            {onLimparFiltros && (
                <button
                    type="button"
                    onClick={onLimparFiltros}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                >
                    Limpar filtros
                </button>
            )}
        </div>
    );
}
