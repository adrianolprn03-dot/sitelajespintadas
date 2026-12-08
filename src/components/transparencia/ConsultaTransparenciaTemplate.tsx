import React from "react";
import PageHeader from "@/components/PageHeader";
import DeclaracaoInexistenciaCard, {
    type DeclaracaoInexistenciaCardProps,
} from "@/components/transparencia/DeclaracaoInexistenciaCard";
import EstadoConsulta from "@/components/transparencia/EstadoConsulta";
import SobreOsDados, { type SobreOsDadosProps } from "@/components/transparencia/SobreOsDados";

export interface ConsultaBreadcrumbItem {
    label: string;
    href?: string;
}

export interface ConsultaEstadoConfig {
    carregando?: boolean;
    erro?: boolean;
    vazio?: boolean;
    buscaOuFiltrosAtivos?: boolean;
    mensagemCarregando?: string;
    mensagemErro?: string;
    mensagemVazio?: string;
    descricaoVazio?: string;
    onLimparFiltros?: () => void;
    onTentarNovamente?: () => void;
}

export interface ConsultaTransparenciaTemplateProps {
    titulo: string;
    descricao?: string;
    breadcrumbs: ConsultaBreadcrumbItem[];
    icon?: React.ReactNode;
    variantHeader?: "default" | "premium";
    filtros?: React.ReactNode;
    declaracao?: DeclaracaoInexistenciaCardProps | null;
    estadoConsulta?: ConsultaEstadoConfig;
    ocultarEstadoVazioQuandoDeclaracaoAtiva?: boolean;
    hasDeclaracaoAtiva?: boolean;
    sobreOsDados?: SobreOsDadosProps | false;
    className?: string;
    children?: React.ReactNode;
}

/**
 * Modelo canônico para páginas públicas de consulta do Portal da Transparência.
 * Garante automaticamente a ordem padrão:
 * 1. Título e descrição breve (PageHeader)
 * 2. Busca textual, exercício e demais filtros
 * 3. Área de resultados (Declaração Oficial aplicável + registros ou estado da consulta)
 * 4. Seção compacta "Sobre os dados" antes do rodapé
 */
export default function ConsultaTransparenciaTemplate({
    titulo,
    descricao,
    breadcrumbs,
    icon,
    variantHeader = "premium",
    filtros,
    declaracao,
    estadoConsulta,
    ocultarEstadoVazioQuandoDeclaracaoAtiva = false,
    hasDeclaracaoAtiva = false,
    sobreOsDados,
    className = "",
    children,
}: ConsultaTransparenciaTemplateProps) {
    const carregando = Boolean(estadoConsulta?.carregando);
    const erro = Boolean(estadoConsulta?.erro);
    const vazio = Boolean(estadoConsulta?.vazio);
    const filtrosAtivos = Boolean(estadoConsulta?.buscaOuFiltrosAtivos);
    const mostrarDeclaracao = Boolean(declaracao && !declaracao.buscaAtiva);

    const deveOcultarVazio =
        vazio &&
        !filtrosAtivos &&
        ocultarEstadoVazioQuandoDeclaracaoAtiva &&
        hasDeclaracaoAtiva;

    return (
        <div className={`min-h-screen bg-[#F5F7FA] ${className}`.trim()}>
            <PageHeader
                title={titulo}
                subtitle={descricao}
                breadcrumbs={breadcrumbs}
                variant={variantHeader}
                icon={icon}
            />

            <main className="site-container py-8 sm:py-10 space-y-6">
                {filtros && (
                    <section aria-label="Filtros da consulta">
                        {filtros}
                    </section>
                )}

                <section aria-label="Resultados da consulta" className="space-y-6">
                    {mostrarDeclaracao && declaracao && (
                        <DeclaracaoInexistenciaCard {...declaracao} />
                    )}

                    {carregando ? (
                        <EstadoConsulta
                            tipo="carregando"
                            mensagem={estadoConsulta?.mensagemCarregando}
                        />
                    ) : erro ? (
                        <EstadoConsulta
                            tipo="erro"
                            mensagem={estadoConsulta?.mensagemErro}
                            onTentarNovamente={estadoConsulta?.onTentarNovamente}
                        />
                    ) : vazio ? (
                        !deveOcultarVazio && (
                            <EstadoConsulta
                                tipo={filtrosAtivos ? "vazio-filtros" : "vazio-periodo"}
                                mensagem={estadoConsulta?.mensagemVazio}
                                descricao={estadoConsulta?.descricaoVazio}
                                onLimparFiltros={estadoConsulta?.onLimparFiltros}
                            />
                        )
                    ) : (
                        children
                    )}
                </section>

                {sobreOsDados !== false && (
                    <SobreOsDados {...(sobreOsDados || {})} />
                )}
            </main>
        </div>
    );
}
