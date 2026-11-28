export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { jsonNoStore, revalidatePaths, REVALIDATE_GROUPS } from "@/lib/revalidate-site";

const TIPOS_PRINCIPAIS = [
    "lei",
    "LEI",
    "lei-complementar",
    "LEI_COMPLEMENTAR",
    "lei-organica",
    "LEI_ORGANICA",
    "lei_organica",
    "decreto",
    "DECRETO",
    "portaria",
    "PORTARIA",
    "portaria_diaria",
    "portaria-diaria",
    "PORTARIA_DIARIA",
    "Portaria de Diária",
];

/**
 * Normaliza os tipos para busca flexível
 */
function expandTipo(t: string): string[] {
    const raw = t.trim();
    const lower = raw.toLowerCase();
    const set = new Set<string>([raw, lower, raw.toUpperCase()]);

    if (lower === "portaria_diaria" || lower === "portaria-diaria") {
        set.add("PORTARIA_DIARIA");
        set.add("portaria_diaria");
        set.add("portaria-diaria");
        set.add("Portaria de Diária");
    } else if (lower === "lei") {
        set.add("LEI");
        set.add("lei");
        set.add("lei-complementar");
        set.add("LEI_COMPLEMENTAR");
        set.add("lei-organica");
        set.add("lei_organica");
        set.add("LEI_ORGANICA");
    }
    return Array.from(set);
}

export async function GET(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session) {
        return jsonNoStore({ error: "Não autorizado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const tipo = searchParams.get("tipo");
    const ano = searchParams.get("ano");
    const situacao = searchParams.get("situacaoPublicacao") || searchParams.get("status");
    const origem = searchParams.get("origemIntegracao");
    const pendencia = searchParams.get("pendencia");
    const busca = searchParams.get("busca");
    const page = parseInt(searchParams.get("page") || "1", 10);
    const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);
    const skip = (page - 1) * limit;

    const where: any = {};

    if (tipo && tipo !== "todos") {
        if (tipo.toLowerCase() === "outros") {
            where.tipo = { notIn: TIPOS_PRINCIPAIS };
        } else {
            where.tipo = { in: expandTipo(tipo) };
        }
    }

    if (ano) {
        const anoNum = parseInt(ano, 10);
        if (!isNaN(anoNum)) where.ano = anoNum;
    }

    if (situacao && situacao !== "todos") {
        if (situacao === "rascunho") {
            where.situacaoPublicacao = "rascunho";
        } else if (situacao === "publicado") {
            where.situacaoPublicacao = "publicado";
        }
    }

    if (origem && origem !== "todos") {
        where.origemIntegracao = origem;
    }

    if (pendencia === "true") {
        where.necessitaRevisao = true;
    }

    if (busca) {
        where.OR = [
            { numero: { contains: busca, mode: "insensitive" } },
            { ementa: { contains: busca, mode: "insensitive" } },
            { codigoFemurn: { contains: busca, mode: "insensitive" } },
            { orgaoResponsavel: { contains: busca, mode: "insensitive" } },
        ];
    }

    const [items, total, countRascunhos, countPendencias] = await Promise.all([
        prisma.legislacao.findMany({
            where,
            orderBy: [
                { situacaoPublicacao: "asc" }, // rascunhos primeiro
                { criadoEm: "desc" },
            ],
            skip,
            take: limit,
        }),
        prisma.legislacao.count({ where }),
        prisma.legislacao.count({ where: { situacaoPublicacao: "rascunho" } }),
        prisma.legislacao.count({ where: { necessitaRevisao: true } }),
    ]);

    return jsonNoStore({
        items,
        total,
        page,
        limit,
        counts: {
            rascunhos: countRascunhos,
            pendencias: countPendencias,
        },
    });
}

export async function POST(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session) return jsonNoStore({ error: "Não autorizado" }, { status: 401 });

    const body = await request.json();
    const { tipo, numero, ano, ementa, arquivo } = body;

    if (!tipo || !numero || !ano || !ementa) {
        return jsonNoStore({ error: "Campos obrigatórios: tipo, numero, ano, ementa" }, { status: 400 });
    }

    const situacaoPublicacao = body.situacaoPublicacao || "publicado";
    const ativo = body.ativo !== undefined ? Boolean(body.ativo) : (situacaoPublicacao === "publicado");

    const item = await prisma.legislacao.create({
        data: {
            tipo: String(tipo).trim(),
            numero: String(numero).trim(),
            ano: parseInt(String(ano), 10),
            ementa: String(ementa).trim(),
            arquivo: arquivo || null,
            categoria: body.categoria || null,
            dataAto: body.dataAto ? new Date(body.dataAto) : null,
            documentUrl: body.documentUrl || null,
            arquivoEditavelUrl: body.arquivoEditavelUrl || null,
            situacaoVigencia: body.situacaoVigencia || "vigente",
            atoRelacionado: body.atoRelacionado || null,
            orgaoResponsavel: body.orgaoResponsavel || "Gabinete do Prefeito",
            situacaoPublicacao,
            ativo,
            codigoFemurn: body.codigoFemurn || null,
            codigoPermanente: body.codigoFemurn || null,
            checksumMd5: body.checksumMd5 || null,
            edicaoFemurn: body.edicaoFemurn || null,
            publicadoEmFemurn: body.publicadoEmFemurn ? new Date(body.publicadoEmFemurn) : null,
            linkMateriaFemurn: body.linkMateriaFemurn || null,
            origemIntegracao: body.origemIntegracao || "manual",
            necessitaRevisao: body.necessitaRevisao ? Boolean(body.necessitaRevisao) : false,
            pendenciasRevisao: body.pendenciasRevisao || null,
            dataAtualizacaoEfetiva: new Date(),
        },
    });

    revalidatePaths(REVALIDATE_GROUPS.legislacao);
    return jsonNoStore(item, { status: 201 });
}
