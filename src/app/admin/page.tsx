import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { CATALOGO_CRITERIOS_PNTP_2026 } from "@/lib/pntp-catalog";
import {
    FaNewspaper,
    FaGavel,
    FaUsers,
    FaBullhorn,
    FaFileContract,
    FaChartBar,
    FaHammer,
    FaBuilding,
    FaPlus,
    FaArrowRight,
    FaHeartbeat,
    FaShieldAlt,
    FaExclamationTriangle,
    FaClock,
    FaUpload,
    FaFileAlt,
    FaLink,
    FaClipboardCheck,
    FaLayerGroup,
    FaCheckCircle,
    FaFileSignature,
    FaSuitcase,
    FaBalanceScale,
    FaFolderOpen,
} from "react-icons/fa";

export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
    const session = await getServerSession(authOptions);
    const role = (session?.user as any)?.role || "admin";
    const userName = session?.user?.name?.split(" ")[0] || "Gestor";

    const hour = new Date().getHours();
    let saudacao = "Bem-vindo(a)";
    if (hour >= 5 && hour < 12) saudacao = "Bom dia";
    else if (hour >= 12 && hour < 18) saudacao = "Boa tarde";
    else saudacao = "Boa noite";

    const dataFormatada = new Intl.DateTimeFormat("pt-BR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    }).format(new Date());

    let counts = {
        noticia: 0,
        licitacao: 0,
        contrato: 0,
        convenio: 0,
        diaria: 0,
        servidor: 0,
        ouvidoria: 0,
        contato: 0,
        obra: 0,
        faq: 0,
        glossario: 0,
        legislacao: 0,
        unidades: 0,
        regulacao: 0,
    };

    // Indicadores operacionais PNTP (Seção 4)
    let aguardandoRevisaoCount = 0;
    let prazosVencidosCount = 0;
    let docsObrigatoriosPendentes = 0;
    let lacunasExerciciosCount = 0;
    let falhasImportacaoCount = 0;
    let linksComErroCount = 0;
    let esicPendentesCount = 0;
    let esicRecursosCount = 0;
    let essenciaisPendentesCount = CATALOGO_CRITERIOS_PNTP_2026.filter(
        (c) => c.classificacao === "ESSENCIAL"
    ).length;
    let pendenciasPorSecretaria: Array<{ secretaria: string; pendentes: number }> = [];

    let ultimasNoticias: Array<{ id: string; titulo: string; criadoEm: Date; publicada: boolean }> = [];
    let ultimasObras: Array<{ id: string; titulo: string; criadoEm: Date; status: string }> = [];
    let ultimasImportacoes: Array<{
        id: string;
        tipo: string;
        nomeArquivo: string;
        status: string;
        registros: number;
        criadoEm: Date;
    }> = [];

    let femurnResumo = {
        totalGeral: 0,
        totalFemurn: 0,
        comPendenciasRevisao: 0,
        portarias: 0,
        diarias: 0,
        decretos: 0,
        leis: 0,
        outrosAtos: 0,
        documentosGerais: 0,
        outrosTotal: 0,
        ultimosItens: [] as Array<{
            id: string;
            categoriaLabel: string;
            titulo: string;
            resumo: string;
            edicaoFemurn: string | null;
            origemFemurn: boolean;
            necessitaRevisao: boolean;
            criadoEm: Date;
            href: string;
        }>,
    };

    try {
        const [
            noticia,
            licitacao,
            contrato,
            convenio,
            diaria,
            servidor,
            ouvidoria,
            contato,
            obra,
            faq,
            glossario,
            legislacao,
            unidades,
            regulacao,
            esicAbertos,
            esicRecursos,
            importacoesFalha,
            docsSemArquivo,
            relatoriosFiscaisCount,
            criteriosDb,
            receitasAnos,
            despesasAnos,
            noticiasRecentes,
            obrasRecentes,
            importacoesRecentes,
            rascunhosLegislacaoDb,
            rascunhosDocumentosDb,
        ] = await Promise.all([
            prisma.noticia.count(),
            prisma.licitacao.count(),
            prisma.contrato.count(),
            prisma.convenio.count(),
            prisma.diaria.count(),
            prisma.servidor.count(),
            prisma.ouvidoria.count({ where: { status: "aberto" } }),
            prisma.contato.count({ where: { respondido: false } }),
            prisma.obra.count(),
            prisma.fAQ.count(),
            prisma.glossario.count(),
            prisma.legislacao.count(),
            prisma.unidadeAtendimento.count(),
            prisma.centralRegulacaoItem.count(),
            prisma.esic.count({ where: { status: { in: ["aberto", "em_analise", "prorrogado"] } } }),
            prisma.esic.count({ where: { status: { in: ["recurso", "recurso_1", "recurso_2"] } } }),
            prisma.importacaoCSV.count({ where: { status: { in: ["erro", "parcial"] } } }),
            prisma.documento.count({ where: { OR: [{ arquivo: null }, { arquivo: "" }] } }),
            prisma.relatorioFiscal.count(),
            prisma.criterioPNTP.findMany(),
            prisma.receita.groupBy({ by: ["ano"] }),
            prisma.despesa.groupBy({ by: ["ano"] }),
            prisma.noticia.findMany({
                take: 4,
                orderBy: { criadoEm: "desc" },
                select: { id: true, titulo: true, criadoEm: true, publicada: true },
            }),
            prisma.obra.findMany({
                take: 4,
                orderBy: { criadoEm: "desc" },
                select: { id: true, titulo: true, criadoEm: true, status: true },
            }),
            prisma.importacaoCSV.findMany({
                take: 4,
                orderBy: { criadoEm: "desc" },
                select: { id: true, modulo: true, arquivo: true, status: true, total: true, criadoEm: true },
            }),
            prisma.legislacao.findMany({
                where: { situacaoPublicacao: "rascunho" },
                orderBy: { criadoEm: "desc" },
                select: {
                    id: true,
                    tipo: true,
                    numero: true,
                    ano: true,
                    ementa: true,
                    codigoFemurn: true,
                    edicaoFemurn: true,
                    origemIntegracao: true,
                    necessitaRevisao: true,
                    criadoEm: true,
                },
            }),
            prisma.documento.findMany({
                where: { situacaoPublicacao: "rascunho" },
                orderBy: { criadoEm: "desc" },
                select: {
                    id: true,
                    titulo: true,
                    tipo: true,
                    ano: true,
                    criadoEm: true,
                },
            }),
        ]);

        counts = {
            noticia,
            licitacao,
            contrato,
            convenio,
            diaria,
            servidor,
            ouvidoria,
            contato,
            obra,
            faq,
            glossario,
            legislacao,
            unidades,
            regulacao,
        };

        esicPendentesCount = esicAbertos;
        esicRecursosCount = esicRecursos;
        falhasImportacaoCount = importacoesFalha;
        linksComErroCount = docsSemArquivo;
        docsObrigatoriosPendentes = Math.max(0, 6 - relatoriosFiscaisCount); // PPA, LDO, LOA, RGF, RREO, Balanço

        const anosCiclo = [2023, 2024, 2025, 2026];
        const rSet = new Set(receitasAnos.map((r) => r.ano));
        const dSet = new Set(despesasAnos.map((d) => d.ano));
        lacunasExerciciosCount =
            anosCiclo.filter((a) => !rSet.has(a)).length +
            anosCiclo.filter((a) => !dSet.has(a)).length;

        const dbMap = new Map(criteriosDb.map((c) => [c.codigo, c]));
        const now = Date.now();
        const secMap = new Map<string, number>();

        let rev = 0;
        let venc = 0;
        let essPend = 0;

        for (const cat of CATALOGO_CRITERIOS_PNTP_2026) {
            const saved = dbMap.get(cat.codigo);
            const stVal = saved?.statusValidacao || "pendente";
            const stCont = saved?.statusConteudo || "pendente";
            const sec = saved?.secretariaResponsavel || cat.secretariaResponsavel;

            if (stVal === "aguardando_revisao") rev++;

            const refDate = saved?.dataUltimaVerificacao || saved?.atualizadoEm;
            const dias = refDate
                ? Math.floor((now - new Date(refDate).getTime()) / (1000 * 60 * 60 * 24))
                : null;
            if (cat.periodicidadeDias > 0 && (dias === null || dias > cat.periodicidadeDias)) {
                venc++;
            }

            const validado =
                ["atualizado", "nao_ocorrencia", "nao_aplicavel"].includes(stCont) &&
                stVal === "validado";

            if (!validado) {
                secMap.set(sec, (secMap.get(sec) || 0) + 1);
                if (cat.classificacao === "ESSENCIAL") essPend++;
            }
        }

        aguardandoRevisaoCount = rev;
        prazosVencidosCount = venc;
        essenciaisPendentesCount = essPend;
        pendenciasPorSecretaria = Array.from(secMap.entries())
            .map(([secretaria, pendentes]) => ({ secretaria, pendentes }))
            .sort((a, b) => b.pendentes - a.pendentes);

        ultimasNoticias = noticiasRecentes;
        ultimasObras = obrasRecentes;
        ultimasImportacoes = importacoesRecentes.map((imp) => ({
            id: imp.id,
            tipo: imp.modulo,
            nomeArquivo: imp.arquivo,
            status: imp.status,
            registros: imp.total,
            criadoEm: imp.criadoEm,
        }));

        let portarias = 0;
        let diarias = 0;
        let decretos = 0;
        let leis = 0;
        let outrosAtos = 0;
        let totalFemurn = 0;
        let comPendenciasRevisao = 0;

        const formatarTipoAto = (rawTipo: string) => {
            const t = (rawTipo || "").trim().toLowerCase();
            if (t.includes("diaria")) return "Portaria de Diária";
            if (t === "portaria") return "Portaria";
            if (t === "decreto") return "Decreto";
            if (t === "lei" || t === "lei-complementar" || t === "lei_complementar") return "Lei";
            if (t === "lei-organica" || t === "lei_organica") return "Lei Orgânica";
            if (t === "resolucao") return "Resolução";
            return rawTipo.toUpperCase() || "Ato Oficial";
        };

        for (const r of rascunhosLegislacaoDb) {
            const t = (r.tipo || "").trim().toLowerCase();
            if (t.includes("diaria")) {
                diarias++;
            } else if (t === "portaria") {
                portarias++;
            } else if (t === "decreto") {
                decretos++;
            } else if (
                t === "lei" ||
                t === "lei-complementar" ||
                t === "lei_complementar" ||
                t === "lei-organica" ||
                t === "lei_organica"
            ) {
                leis++;
            } else {
                outrosAtos++;
            }

            if (r.origemIntegracao === "femurn" || Boolean(r.codigoFemurn)) {
                totalFemurn++;
            }
            if (r.necessitaRevisao) {
                comPendenciasRevisao++;
            }
        }

        const documentosGerais = rascunhosDocumentosDb.length;
        const itensCombinados = [
            ...rascunhosLegislacaoDb.map((r) => ({
                id: r.id,
                categoriaLabel: formatarTipoAto(r.tipo),
                titulo: `${formatarTipoAto(r.tipo)} nº ${r.numero}/${r.ano}`,
                resumo: r.ementa || "Sem ementa informada",
                edicaoFemurn: r.edicaoFemurn,
                origemFemurn: r.origemIntegracao === "femurn" || Boolean(r.codigoFemurn),
                necessitaRevisao: Boolean(r.necessitaRevisao),
                criadoEm: r.criadoEm,
                href: `/admin/legislacao/editar/${r.id}`,
            })),
            ...rascunhosDocumentosDb.map((d) => ({
                id: d.id,
                categoriaLabel: d.tipo || "Documento",
                titulo: d.titulo,
                resumo: `Documento institucional${d.ano ? ` · Exercício ${d.ano}` : ""}`,
                edicaoFemurn: null,
                origemFemurn: false,
                necessitaRevisao: false,
                criadoEm: d.criadoEm,
                href: `/admin/documentos/editar/${d.id}`,
            })),
        ]
            .sort((a, b) => new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime())
            .slice(0, 4);

        femurnResumo = {
            totalGeral: rascunhosLegislacaoDb.length + documentosGerais,
            totalFemurn,
            comPendenciasRevisao,
            portarias,
            diarias,
            decretos,
            leis,
            outrosAtos,
            documentosGerais,
            outrosTotal: outrosAtos + documentosGerais,
            ultimosItens: itensCombinados,
        };
    } catch {
        // Fallback seguro quando o banco está offline no ambiente de teste
        const secMap = new Map<string, number>();
        for (const cat of CATALOGO_CRITERIOS_PNTP_2026) {
            secMap.set(cat.secretariaResponsavel, (secMap.get(cat.secretariaResponsavel) || 0) + 1);
        }
        pendenciasPorSecretaria = Array.from(secMap.entries()).map(([secretaria, pendentes]) => ({
            secretaria,
            pendentes,
        }));
        prazosVencidosCount = CATALOGO_CRITERIOS_PNTP_2026.length;
    }

    const operationalAlerts = [
        {
            title: "1. Conteúdos Aguardando Revisão",
            value: aguardandoRevisaoCount,
            subtitle: "Encaminhados para homologação da Controladoria",
            href: "/admin/pntp?filtro=aguardando_revisao",
            icon: FaClipboardCheck,
            color: "text-indigo-700 bg-indigo-50 border-indigo-200",
        },
        {
            title: "2. Prazos de Atualização Vencidos/Próximos",
            value: prazosVencidosCount,
            subtitle: "Critérios sem conferência dentro da periodicidade PNTP",
            href: "/admin/pntp?filtro=vencidos",
            icon: FaClock,
            color: "text-amber-800 bg-amber-50 border-amber-200",
        },
        {
            title: "3. Documentos Obrigatórios Pendentes",
            value: docsObrigatoriosPendentes,
            subtitle: "Instrumentos de planejamento e relatórios LRF",
            href: "/admin/relatorios-fiscais",
            icon: FaFileAlt,
            color: "text-blue-700 bg-blue-50 border-blue-200",
        },
        {
            title: "4. Lacunas de Exercícios (2023–2026)",
            value: lacunasExerciciosCount,
            subtitle: "Exercícios sem registros em Receitas ou Despesas",
            href: "/admin/receitas",
            icon: FaLayerGroup,
            color: "text-orange-700 bg-orange-50 border-orange-200",
        },
        {
            title: "5. Últimas Importações e Falhas",
            value: falhasImportacaoCount,
            subtitle: "Execuções CSV com alerta ou falha parcial",
            href: "/admin/importacao",
            icon: FaUpload,
            color: "text-purple-700 bg-purple-50 border-purple-200",
        },
        {
            title: "6. Links e Arquivos com Erro Detectado",
            value: linksComErroCount,
            subtitle: "Documentos com URL ausente ou falha de integridade",
            href: "/admin/documentos",
            icon: FaLink,
            color: "text-rose-700 bg-rose-50 border-rose-200",
        },
        {
            title: "7. Pedidos e-SIC e Recursos Pendentes",
            value: esicPendentesCount + esicRecursosCount,
            subtitle: `${esicPendentesCount} pedidos abertos · ${esicRecursosCount} recursos em instância`,
            href: "/admin/esic",
            icon: FaBullhorn,
            color: "text-cyan-800 bg-cyan-50 border-cyan-200",
        },
        {
            title: "8. Pendências dos Critérios Essenciais",
            value: essenciaisPendentesCount,
            subtitle: "Critérios eliminatórios (100% exigidos p/ certificação)",
            href: "/admin/pntp?filtro=essenciais_pendentes",
            icon: FaShieldAlt,
            color: "text-red-800 bg-red-50 border-red-200",
        },
    ];

    const metrics = [
        { icon: FaNewspaper, bgLight: "bg-blue-50/80", text: "text-blue-600", border: "border-blue-100", href: "/admin/noticias", label: "Notícias", value: counts.noticia, subtext: "Cadastradas", roles: ["admin", "controladoria", "editor", "comunicacao"] },
        { icon: FaHammer, bgLight: "bg-orange-50/80", text: "text-orange-600", border: "border-orange-100", href: "/admin/obras", label: "Obras", value: counts.obra, subtext: "Acompanhamento", roles: ["admin", "controladoria", "editor"] },
        { icon: FaBuilding, bgLight: "bg-teal-50/80", text: "text-teal-600", border: "border-teal-100", href: "/admin/unidades", label: "Unidades", value: counts.unidades, subtext: "Atendimento", roles: ["admin", "controladoria", "editor"] },
        { icon: FaHeartbeat, bgLight: "bg-rose-50/80", text: "text-rose-600", border: "border-rose-100", href: "/admin/central-regulacao", label: "Regulação", value: counts.regulacao, subtext: "Filas de Saúde", roles: ["admin", "controladoria", "editor"] },
        { icon: FaGavel, bgLight: "bg-amber-50/80", text: "text-amber-600", border: "border-amber-100", href: "/admin/licitacoes", label: "Licitações", value: counts.licitacao, subtext: "Processos", roles: ["admin", "controladoria", "editor"] },
        { icon: FaFileContract, bgLight: "bg-indigo-50/80", text: "text-indigo-600", border: "border-indigo-100", href: "/admin/contratos", label: "Contratos", value: counts.contrato, subtext: "Vigentes/Registrados", roles: ["admin", "controladoria", "editor"] },
        { icon: FaUsers, bgLight: "bg-cyan-50/80", text: "text-cyan-600", border: "border-cyan-100", href: "/admin/servidores", label: "Servidores", value: counts.servidor, subtext: "Quadro de Pessoal", roles: ["admin", "controladoria", "editor"] },
        { icon: FaBullhorn, bgLight: "bg-purple-50/80", text: "text-purple-600", border: "border-purple-100", href: "/admin/ouvidoria", label: "Ouvidoria", value: counts.ouvidoria, subtext: "Manifestações Abertas", roles: ["admin", "controladoria", "esic", "editor"] },
    ].filter((c) => c.roles.includes(role));

    const quickActions = [
        { label: "Painel PNTP 2026", href: "/admin/pntp", icon: FaShieldAlt, bg: "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20" },
        { label: "Importar CSV", href: "/admin/importacao", icon: FaUpload, bg: "bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20" },
        { label: "Nova Licitação", href: "/admin/licitacoes/nova", icon: FaGavel, bg: "bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20" },
        { label: "Novo Contrato", href: "/admin/contratos/novo", icon: FaFileContract, bg: "bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20" },
        { label: "Atender e-SIC", href: "/admin/esic", icon: FaBullhorn, bg: "bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20" },
    ];

    return (
        <div className="max-w-[1440px] mx-auto space-y-8 pb-12">
            {/* HERO WELCOME BANNER */}
            <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 p-8 sm:p-10 text-white shadow-2xl shadow-slate-950/20 border border-slate-700/50">
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 backdrop-blur-md text-blue-200 text-xs font-bold mb-4 border border-white/10 uppercase tracking-widest">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                            {dataFormatada} · Perfil: {role.toUpperCase()}
                        </div>

                        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight mb-3">
                            {saudacao},{" "}
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-300 via-primary-300 to-teal-200">
                                {userName}!
                            </span>
                        </h1>

                        <p className="text-slate-300 text-sm sm:text-base max-w-2xl font-medium leading-relaxed">
                            Visão geral de governança e transparência pública de Lajes Pintadas/RN (Cartilha PNTP 2026). Clique em qualquer indicador abaixo para abrir a lista correspondente já filtrada.
                        </p>
                    </div>

                    <div className="shrink-0 flex flex-wrap items-center gap-3">
                        {quickActions.slice(0, 3).map((act, idx) => (
                            <Link
                                key={idx}
                                href={act.href}
                                className={`px-5 py-3 rounded-2xl font-bold text-xs uppercase tracking-wider shadow-lg hover:scale-105 transition-all flex items-center gap-2 ${act.bg}`}
                            >
                                <act.icon size={13} /> {act.label}
                            </Link>
                        ))}
                    </div>
                </div>
            </div>

            {/* CARD DE RASCUNHOS FEMURN E DOCUMENTOS AGUARDANDO PUBLICAÇÃO */}
            {["admin", "controladoria", "editor", "integracao", "comunicacao"].includes(role) && (
                <section
                    aria-label="Fila de rascunhos da FEMURN e documentos oficiais"
                    className={`rounded-[2rem] p-6 sm:p-8 border transition-all ${
                        femurnResumo.totalGeral > 0
                            ? "bg-gradient-to-br from-amber-50/90 via-white to-orange-50/70 border-amber-300 shadow-lg shadow-amber-900/5"
                            : "bg-white border-emerald-200/80 shadow-sm"
                    }`}
                >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-6 border-b border-slate-200/70">
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                                {femurnResumo.totalGeral > 0 ? (
                                    <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-black uppercase tracking-wider">
                                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                                        Ação Necessária · Diário Oficial FEMURN & Documentos
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-black uppercase tracking-wider">
                                        <FaCheckCircle className="text-emerald-600" size={12} />
                                        Integração FEMURN & Documentos em Dia
                                    </span>
                                )}

                                {femurnResumo.totalFemurn > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold">
                                        {femurnResumo.totalFemurn} importado(s) via FEMURN/n8n
                                    </span>
                                )}

                                {femurnResumo.comPendenciasRevisao > 0 && (
                                    <Link
                                        href="/admin/legislacao?status=pendencias"
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 hover:bg-red-200 text-red-800 border border-red-200 text-[11px] font-bold transition-colors"
                                    >
                                        <FaExclamationTriangle size={10} />
                                        {femurnResumo.comPendenciasRevisao} com pendência de dados
                                    </Link>
                                )}
                            </div>

                            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                                {femurnResumo.totalGeral > 0
                                    ? `Existem ${femurnResumo.totalGeral} rascunho(s) aguardando conferência e publicação`
                                    : "Nenhum rascunho da FEMURN ou documento pendente no momento"}
                            </h2>

                            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
                                {femurnResumo.totalGeral > 0
                                    ? "Os atos recebidos automaticamente do Diário Oficial (FEMURN) e rascunhos permanecem ocultos do cidadão até serem revisados e aprovados. Clique em qualquer categoria abaixo para filtrar diretamente."
                                    : "Todas as portarias, diárias, decretos, leis e demais documentos importados já foram revisados e publicados no Portal da Transparência."}
                            </p>
                        </div>

                        <div className="shrink-0 flex flex-wrap items-center gap-3">
                            <Link
                                href={
                                    femurnResumo.totalGeral > 0
                                        ? "/admin/legislacao?status=rascunho"
                                        : "/admin/legislacao"
                                }
                                className={`px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider shadow-sm transition-all flex items-center gap-2 ${
                                    femurnResumo.totalGeral > 0
                                        ? "bg-amber-600 hover:bg-amber-700 text-white shadow-amber-600/20"
                                        : "bg-slate-900 hover:bg-slate-800 text-white"
                                }`}
                            >
                                <span>
                                    {femurnResumo.totalGeral > 0
                                        ? "Revisar Rascunhos Agora"
                                        : "Abrir Legislação e Atos"}
                                </span>
                                <FaArrowRight size={11} />
                            </Link>
                        </div>
                    </div>

                    {/* Contadores clicáveis por categoria documental */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 pt-6">
                        {[
                            {
                                label: "Portarias",
                                sub: "Atos administrativos",
                                count: femurnResumo.portarias,
                                href: "/admin/legislacao?status=rascunho&tipo=portaria",
                                icon: FaFileSignature,
                            },
                            {
                                label: "Diárias (Atos)",
                                sub: "Portarias de concessão",
                                count: femurnResumo.diarias,
                                href: "/admin/legislacao?status=rascunho&tipo=portaria_diaria",
                                icon: FaSuitcase,
                            },
                            {
                                label: "Decretos",
                                sub: "Executivo municipal",
                                count: femurnResumo.decretos,
                                href: "/admin/legislacao?status=rascunho&tipo=decreto",
                                icon: FaGavel,
                            },
                            {
                                label: "Leis",
                                sub: "Ordinárias e complementares",
                                count: femurnResumo.leis,
                                href: "/admin/legislacao?status=rascunho&tipo=lei",
                                icon: FaBalanceScale,
                            },
                            {
                                label: "Outros Documentos",
                                sub: "Resoluções, editais e anexos",
                                count: femurnResumo.outrosTotal,
                                href:
                                    femurnResumo.outrosAtos > 0 || femurnResumo.documentosGerais === 0
                                        ? "/admin/legislacao?status=rascunho&tipo=outros"
                                        : "/admin/documentos",
                                icon: FaFolderOpen,
                            },
                        ].map((cat) => {
                            const hasPending = cat.count > 0;
                            const Icon = cat.icon;
                            return (
                                <Link
                                    key={cat.label}
                                    href={cat.href}
                                    className={`group p-4 rounded-2xl border transition-all flex flex-col justify-between ${
                                        hasPending
                                            ? "bg-white border-amber-300 hover:border-amber-500 shadow-sm hover:shadow-md"
                                            : "bg-slate-50/70 border-slate-200/70 hover:bg-slate-100/70"
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2 mb-3">
                                        <div
                                            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                                                hasPending
                                                    ? "bg-amber-100 text-amber-800"
                                                    : "bg-slate-200/70 text-slate-500"
                                            }`}
                                        >
                                            <Icon size={15} />
                                        </div>
                                        <span
                                            className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                                hasPending
                                                    ? "bg-amber-500 text-white"
                                                    : "bg-slate-200/80 text-slate-500"
                                            }`}
                                        >
                                            {hasPending ? "Rascunho" : "Em dia"}
                                        </span>
                                    </div>

                                    <div>
                                        <div
                                            className={`text-2xl sm:text-3xl font-black leading-none mb-1 ${
                                                hasPending ? "text-slate-900" : "text-slate-400"
                                            }`}
                                        >
                                            {cat.count}
                                        </div>
                                        <div className="text-xs font-extrabold text-slate-800 group-hover:text-amber-700 transition-colors">
                                            {cat.label}
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between">
                                            <span className="truncate">{cat.sub}</span>
                                            {hasPending && (
                                                <span className="font-bold text-amber-700 ml-1 shrink-0">
                                                    Filtrar →
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>

                    {/* Prévia rápida dos últimos rascunhos aguardando revisão */}
                    {femurnResumo.ultimosItens.length > 0 && (
                        <div className="mt-6 pt-5 border-t border-amber-200/60">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                                    <FaClock className="text-amber-600" /> Últimos rascunhos recebidos para homologação
                                </h3>
                                <Link
                                    href="/admin/legislacao?status=rascunho"
                                    className="text-xs font-bold text-amber-800 hover:underline"
                                >
                                    Ver fila completa ({femurnResumo.totalGeral}) →
                                </Link>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {femurnResumo.ultimosItens.map((item) => (
                                    <Link
                                        key={item.id}
                                        href={item.href}
                                        className="group bg-white hover:bg-amber-50/40 p-4 rounded-2xl border border-slate-200 hover:border-amber-300 transition-all flex items-start justify-between gap-3 shadow-sm"
                                    >
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-xs font-black text-slate-900 group-hover:text-amber-800">
                                                    {item.titulo}
                                                </span>
                                                {item.origemFemurn && (
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                                                        FEMURN{item.edicaoFemurn ? ` · Ed. ${item.edicaoFemurn}` : ""}
                                                    </span>
                                                )}
                                                {item.necessitaRevisao && (
                                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200">
                                                        Conferir dados
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-slate-600 line-clamp-1">
                                                {item.resumo}
                                            </p>
                                        </div>

                                        <span className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-100 group-hover:bg-amber-600 text-amber-900 group-hover:text-white text-[11px] font-black transition-colors">
                                            Revisar →
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            )}

            {/* VISÃO GERAL ADMINISTRATIVA: 8 INDICADORES OPERACIONAIS + PENDÊNCIAS POR SECRETARIA */}
            <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                    <div>
                        <h2 className="text-lg font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                            <FaShieldAlt className="text-primary-600" /> Indicadores Operacionais de Governança PNTP 2026
                        </h2>
                        <p className="text-xs text-slate-500">
                            Origem dos dados: cruzamento em tempo real entre o catálogo Executivo Municipal PNTP 2026 ({CATALOGO_CRITERIOS_PNTP_2026.length} critérios) e os registros publicados no banco.
                        </p>
                    </div>
                    <Link
                        href="/admin/pntp"
                        className="text-xs font-bold text-primary-600 hover:underline flex items-center gap-1"
                    >
                        Abrir Matriz Completa PNTP <FaArrowRight size={10} />
                    </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {operationalAlerts.map((item) => (
                        <Link
                            key={item.title}
                            href={item.href}
                            className={`p-5 rounded-2xl border ${item.color} hover:shadow-md transition-all flex flex-col justify-between group`}
                        >
                            <div className="flex items-start justify-between gap-3 mb-3">
                                <span className="text-xs font-black uppercase tracking-tight leading-snug">
                                    {item.title}
                                </span>
                                <item.icon className="shrink-0 opacity-80 group-hover:scale-110 transition-transform" size={18} />
                            </div>
                            <div>
                                <div className="text-3xl font-black leading-none mb-1">{item.value}</div>
                                <div className="text-[11px] font-medium opacity-85 flex items-center justify-between">
                                    <span>{item.subtitle}</span>
                                    <span className="font-bold underline ml-2">Filtrar →</span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>

                {/* 9. Pendências por Secretaria (Clicáveis) */}
                <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
                            <FaExclamationTriangle className="text-amber-500" /> 9. Pendências de Validação por Secretaria / Unidade Responsável
                        </h3>
                        <span className="text-[11px] text-slate-400">
                            Clique na secretaria para abrir seus critérios pendentes
                        </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                        {pendenciasPorSecretaria.map((sec) => (
                            <Link
                                key={sec.secretaria}
                                href={`/admin/pntp?secretaria=${encodeURIComponent(sec.secretaria)}`}
                                className="p-3.5 rounded-xl bg-slate-50 hover:bg-primary-50 border border-slate-200/80 hover:border-primary-200 transition-all flex items-center justify-between gap-2"
                            >
                                <span className="text-xs font-bold text-slate-700 truncate" title={sec.secretaria}>
                                    {sec.secretaria}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 shrink-0">
                                    {sec.pendentes} pend.
                                </span>
                            </Link>
                        ))}
                    </div>
                </div>
            </div>

            {/* METRICS & KPIS GRID */}
            <div>
                <div className="flex items-center justify-between mb-4 px-1">
                    <h2 className="text-lg font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                        <FaChartBar className="text-primary-600" /> Cadastros por Assunto
                    </h2>
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Total de Registros no Banco</span>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                    {metrics.map((m) => (
                        <Link
                            key={m.href}
                            href={m.href}
                            className={`group relative bg-white p-6 rounded-[2rem] shadow-sm border ${m.border} hover:shadow-xl hover:shadow-slate-200/60 transition-all duration-300 hover:-translate-y-1 overflow-hidden isolate flex flex-col justify-between`}
                        >
                            <div className="flex items-start justify-between mb-4">
                                <div className={`w-12 h-12 rounded-2xl ${m.bgLight} ${m.text} flex items-center justify-center shrink-0`}>
                                    <m.icon size={20} />
                                </div>
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest group-hover:text-primary-600 transition-colors flex items-center gap-1">
                                    Acessar <FaArrowRight size={8} />
                                </span>
                            </div>

                            <div>
                                <div className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-none mb-1.5 group-hover:text-primary-600 transition-colors">
                                    {m.value.toLocaleString()}
                                </div>
                                <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">{m.label}</div>
                                <div className="text-[11px] font-medium text-slate-400 mt-0.5">{m.subtext}</div>
                            </div>
                        </Link>
                    ))}
                </div>
            </div>

            {/* FEED DE ATIVIDADES E IMPORTAÇÕES RECENTES */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Notícias Recentes */}
                <div className="bg-white rounded-[2.5rem] p-8 border border-slate-100 shadow-sm space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                        <h3 className="text-base font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                            <FaNewspaper className="text-blue-600" /> Publicações Recentes
                        </h3>
                        <Link href="/admin/noticias" className="text-xs font-bold text-primary-600 hover:underline">
                            Ver todas
                        </Link>
                    </div>

                    <div className="space-y-3">
                        {ultimasNoticias.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">Nenhuma notícia cadastrada.</p>
                        ) : (
                            ultimasNoticias.map((n) => (
                                <Link
                                    key={n.id}
                                    href={`/admin/noticias/editar/${n.id}`}
                                    className="group flex items-start justify-between p-3.5 rounded-2xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all gap-3"
                                >
                                    <div className="space-y-1 min-w-0">
                                        <p className="text-xs font-bold text-slate-700 line-clamp-1 group-hover:text-primary-700">
                                            {n.titulo}
                                        </p>
                                        <span className="text-[10px] font-medium text-slate-400 block">
                                            {new Date(n.criadoEm).toLocaleDateString("pt-BR")}
                                        </span>
                                    </div>
                                    <span
                                        className={`px-2 py-0.5 text-[9px] font-black uppercase rounded-md shrink-0 ${n.publicada
                                            ? "bg-emerald-100 text-emerald-800"
                                            : "bg-amber-100 text-amber-800"
                                            }`}
                                    >
                                        {n.publicada ? "Publicada" : "Rascunho"}
                                    </span>
                                </Link>
                            ))
                        )}
                    </div>
                </div>

                {/* Obras Recentes */}
                <div className="bg-white rounded-[2.5rem] p-8 border border-slate-100 shadow-sm space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                        <h3 className="text-base font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                            <FaHammer className="text-orange-600" /> Obras Públicas
                        </h3>
                        <Link href="/admin/obras" className="text-xs font-bold text-primary-600 hover:underline">
                            Ver todas
                        </Link>
                    </div>

                    <div className="space-y-3">
                        {ultimasObras.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">Nenhuma obra cadastrada.</p>
                        ) : (
                            ultimasObras.map((o) => (
                                <Link
                                    key={o.id}
                                    href={`/admin/obras/editar/${o.id}`}
                                    className="group flex items-start justify-between p-3.5 rounded-2xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all gap-3"
                                >
                                    <div className="space-y-1 min-w-0">
                                        <p className="text-xs font-bold text-slate-700 line-clamp-1 group-hover:text-primary-700">
                                            {o.titulo}
                                        </p>
                                        <span className="text-[10px] font-medium text-slate-400 block">
                                            {new Date(o.criadoEm).toLocaleDateString("pt-BR")}
                                        </span>
                                    </div>
                                    <span className="px-2 py-0.5 text-[9px] font-black uppercase rounded-md bg-blue-100 text-blue-800 shrink-0">
                                        {o.status || "Em Andamento"}
                                    </span>
                                </Link>
                            ))
                        )}
                    </div>
                </div>

                {/* Últimas Importações CSV */}
                <div className="bg-white rounded-[2.5rem] p-8 border border-slate-100 shadow-sm space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                        <h3 className="text-base font-black text-slate-800 uppercase tracking-tight flex items-center gap-2">
                            <FaUpload className="text-purple-600" /> Últimas Importações
                        </h3>
                        <Link href="/admin/importacao" className="text-xs font-bold text-primary-600 hover:underline">
                            Gerenciar
                        </Link>
                    </div>

                    <div className="space-y-3">
                        {ultimasImportacoes.length === 0 ? (
                            <p className="text-xs text-slate-400 italic">Nenhuma importação registrada.</p>
                        ) : (
                            ultimasImportacoes.map((imp) => (
                                <Link
                                    key={imp.id}
                                    href="/admin/importacao"
                                    className="group flex items-start justify-between p-3.5 rounded-2xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all gap-3"
                                >
                                    <div className="space-y-1 min-w-0">
                                        <p className="text-xs font-bold text-slate-700 line-clamp-1 group-hover:text-primary-700">
                                            {imp.tipo.toUpperCase()} — {imp.nomeArquivo}
                                        </p>
                                        <span className="text-[10px] font-medium text-slate-400 block">
                                            {imp.registros} registros · {new Date(imp.criadoEm).toLocaleDateString("pt-BR")}
                                        </span>
                                    </div>
                                    <span
                                        className={`px-2 py-0.5 text-[9px] font-black uppercase rounded-md shrink-0 ${imp.status === "concluido"
                                            ? "bg-emerald-100 text-emerald-800"
                                            : "bg-rose-100 text-rose-800"
                                            }`}
                                    >
                                        {imp.status}
                                    </span>
                                </Link>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
