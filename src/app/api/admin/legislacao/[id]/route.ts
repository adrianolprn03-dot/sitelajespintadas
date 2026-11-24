export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { jsonNoStore, revalidatePaths, REVALIDATE_GROUPS } from "@/lib/revalidate-site";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
    const session = await getServerSession(authOptions);
    if (!session) return jsonNoStore({ error: "Não autorizado" }, { status: 401 });

    const item = await prisma.legislacao.findUnique({ where: { id: params.id } });
    if (!item) return jsonNoStore({ error: "Não encontrado" }, { status: 404 });
    return jsonNoStore(item);
}

export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
    const session = await getServerSession(authOptions);
    if (!session) return jsonNoStore({ error: "Não autorizado" }, { status: 401 });

    try {
        const body = await request.json();
        const { tipo, numero, ano, ementa, arquivo, ativo, situacaoPublicacao } = body;

        const data: any = {
            dataAtualizacaoEfetiva: new Date(),
        };

        if (tipo !== undefined) data.tipo = tipo;
        if (numero !== undefined) data.numero = numero;
        if (ano !== undefined) data.ano = parseInt(String(ano), 10);
        if (ementa !== undefined) data.ementa = ementa;
        if (arquivo !== undefined) data.arquivo = arquivo || null;
        if (body.categoria !== undefined) data.categoria = body.categoria || null;
        if (body.dataAto !== undefined) data.dataAto = body.dataAto ? new Date(body.dataAto) : null;
        if (body.documentUrl !== undefined) data.documentUrl = body.documentUrl || null;
        if (body.arquivoEditavelUrl !== undefined) data.arquivoEditavelUrl = body.arquivoEditavelUrl || null;
        if (body.situacaoVigencia !== undefined) data.situacaoVigencia = body.situacaoVigencia;
        if (body.atoRelacionado !== undefined) data.atoRelacionado = body.atoRelacionado || null;
        if (body.orgaoResponsavel !== undefined) data.orgaoResponsavel = body.orgaoResponsavel || null;

        // Metadados FEMURN
        if (body.codigoFemurn !== undefined) data.codigoFemurn = body.codigoFemurn || null;
        if (body.edicaoFemurn !== undefined) data.edicaoFemurn = body.edicaoFemurn || null;
        if (body.publicadoEmFemurn !== undefined) data.publicadoEmFemurn = body.publicadoEmFemurn ? new Date(body.publicadoEmFemurn) : null;
        if (body.linkMateriaFemurn !== undefined) data.linkMateriaFemurn = body.linkMateriaFemurn || null;
        if (body.origemIntegracao !== undefined) data.origemIntegracao = body.origemIntegracao;

        // Gestão de publicação e aprovação
        if (situacaoPublicacao !== undefined) {
            data.situacaoPublicacao = situacaoPublicacao;
            if (situacaoPublicacao === "publicado") {
                data.ativo = ativo !== undefined ? Boolean(ativo) : true;
                if (body.necessitaRevisao === undefined || body.necessitaRevisao === false) {
                    data.necessitaRevisao = false;
                    data.pendenciasRevisao = null;
                }
            } else if (situacaoPublicacao === "rascunho") {
                data.ativo = ativo !== undefined ? Boolean(ativo) : false;
            }
        } else if (ativo !== undefined) {
            data.ativo = Boolean(ativo);
        }

        if (body.necessitaRevisao !== undefined) {
            data.necessitaRevisao = Boolean(body.necessitaRevisao);
        }
        if (body.pendenciasRevisao !== undefined) {
            data.pendenciasRevisao = body.pendenciasRevisao ? (typeof body.pendenciasRevisao === "string" ? body.pendenciasRevisao : JSON.stringify(body.pendenciasRevisao)) : null;
        }

        const item = await prisma.legislacao.update({
            where: { id: params.id },
            data,
        });

        revalidatePaths(REVALIDATE_GROUPS.legislacao);
        return jsonNoStore(item);
    } catch (err: any) {
        console.error("Erro ao atualizar legislação:", err);
        return jsonNoStore({ error: "Erro ao atualizar legislação", details: err.message }, { status: 500 });
    }
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
    const session = await getServerSession(authOptions);
    if (!session) return jsonNoStore({ error: "Não autorizado" }, { status: 401 });

    try {
        const item = await prisma.legislacao.findUnique({ where: { id: params.id } });
        if (item?.arquivo) {
            const { deleteFileFromR2 } = await import("@/lib/r2");
            await deleteFileFromR2(item.arquivo).catch(() => null);
        }
        await prisma.legislacao.delete({ where: { id: params.id } });
        revalidatePaths(REVALIDATE_GROUPS.legislacao);
        return jsonNoStore({ success: true });
    } catch (err: any) {
        console.error("Erro ao deletar legislação:", err);
        return jsonNoStore({ error: "Erro ao deletar legislação", details: err.message }, { status: 500 });
    }
}
