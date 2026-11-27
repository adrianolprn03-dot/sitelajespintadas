export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { jsonNoStore, revalidatePaths, REVALIDATE_GROUPS } from "@/lib/revalidate-site";
import {
    importInstagramPost,
    syncInstagramFromGraphApi,
    InstagramGraphMedia,
} from "@/lib/instagram-service";

/**
 * Verifica autorização por Sessão Administrativa (Painel Admin) OU Bearer Token (Cron / n8n).
 * Mantém todos os tokens estritamente em variáveis de ambiente do servidor.
 */
async function isAuthorizedRequest(req: NextRequest): Promise<{
    authorized: boolean;
    mode?: "session" | "bearer";
    errorResponse?: NextResponse;
}> {
    const authHeader = req.headers.get("authorization");

    // 1. Se enviou Bearer Token (n8n, Cron externo ou Vercel Cron)
    if (authHeader && authHeader.startsWith("Bearer ")) {
        const provided = authHeader.slice(7).trim();
        const allowedTokens = [
            process.env.INSTAGRAM_INTEGRATION_TOKEN?.trim(),
            process.env.CRON_SECRET?.trim(),
        ].filter(Boolean) as string[];

        if (allowedTokens.length === 0) {
            return {
                authorized: false,
                errorResponse: jsonNoStore(
                    {
                        ok: false,
                        error: "Variável INSTAGRAM_INTEGRATION_TOKEN não configurada no servidor.",
                    },
                    { status: 500 }
                ),
            };
        }

        if (allowedTokens.includes(provided)) {
            return { authorized: true, mode: "bearer" };
        }

        return {
            authorized: false,
            errorResponse: jsonNoStore(
                { ok: false, error: "Não autorizado: token de integração inválido." },
                { status: 401 }
            ),
        };
    }

    // 2. Caso contrário, verifica sessão autenticada do Painel Admin
    try {
        const session = await getServerSession(authOptions);
        if (session) {
            return { authorized: true, mode: "session" };
        }
    } catch {
        // Sem escopo de cookies/headers (ex.: chamada externa sem cookie de sessão)
    }

    return {
        authorized: false,
        errorResponse: jsonNoStore(
            {
                ok: false,
                error: "Não autorizado: informe 'Authorization: Bearer <token>' ou autentique-se no painel administrativo.",
            },
            { status: 401 }
        ),
    };
}

/**
 * GET /api/integracao/instagram
 *
 * 1) Verificação oficial de Webhook da Meta (?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...)
 * 2) Consulta de idempotência rápida para o n8n (?id=179...)
 * 3) Disparo de sincronização via Cron / Admin (?sync=true ou chamada GET padrão autenticada)
 */
export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);

    // 1. Handshake oficial de Webhook da Meta for Developers
    const hubMode = searchParams.get("hub.mode");
    const hubVerifyToken = searchParams.get("hub.verify_token");
    const hubChallenge = searchParams.get("hub.challenge");

    if (hubMode === "subscribe" && hubChallenge !== null) {
        const expectedVerifyToken = process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN?.trim();
        if (expectedVerifyToken && hubVerifyToken === expectedVerifyToken) {
            return new NextResponse(hubChallenge, {
                status: 200,
                headers: { "Content-Type": "text/plain" },
            });
        }
        return jsonNoStore({ ok: false, error: "hub.verify_token inválido." }, { status: 403 });
    }

    // 2. Demais chamadas exigem autenticação (Bearer ou Sessão Admin)
    const auth = await isAuthorizedRequest(req);
    if (!auth.authorized) return auth.errorResponse!;

    // Checagem individual de idempotência para fluxos n8n (?id=...)
    const checkId = searchParams.get("id")?.trim();
    if (checkId) {
        const { prisma } = await import("@/lib/prisma");
        const existing = await prisma.noticia.findUnique({
            where: { instagramId: checkId },
            select: { id: true, slug: true, publicada: true },
        });
        return jsonNoStore({
            ok: true,
            processar: !existing,
            ...(existing ? { resultado: "ja_importado", id: existing.id, slug: existing.slug } : {}),
        });
    }

    // 3. Sincronização ativa via API Oficial da Meta
    try {
        const limit = parseInt(searchParams.get("limit") || "12", 10);
        const summary = await syncInstagramFromGraphApi(isNaN(limit) ? 12 : limit);

        if (summary.criados > 0) {
            revalidatePaths(REVALIDATE_GROUPS.noticias);
        }

        return jsonNoStore({
            ok: true,
            ...summary,
        });
    } catch (error: any) {
        console.error("[INSTAGRAM_GET_SYNC_ERROR]", error?.message || error);
        return jsonNoStore(
            {
                ok: false,
                error: error?.message || "Erro ao sincronizar publicações do Instagram.",
            },
            { status: 500 }
        );
    }
}

/**
 * POST /api/integracao/instagram
 *
 * Suporta 3 modos:
 * A) Disparo de sincronização ativa via Graph API (body vazio ou { "action": "sync" })
 * B) Recebimento de payload JSON do n8n (um post único { id, caption, media_url, ... } ou { items: [...] })
 * C) Recebimento multipart/form-data do n8n (campo 'publicacao' JSON + campo 'imagem' binário opcional)
 */
export async function POST(req: NextRequest) {
    const auth = await isAuthorizedRequest(req);
    if (!auth.authorized) return auth.errorResponse!;

    try {
        const contentType = req.headers.get("content-type") || "";

        // Modo C: multipart/form-data (ex.: n8n enviando binário da imagem já baixada)
        if (contentType.includes("multipart/form-data")) {
            const formData = await req.formData();
            const rawMeta = formData.get("publicacao") || formData.get("documento");
            const file = (formData.get("imagem") || formData.get("arquivo")) as File | null;

            if (!rawMeta) {
                return jsonNoStore(
                    { ok: false, error: "Campo 'publicacao' (JSON) é obrigatório no multipart/form-data." },
                    { status: 400 }
                );
            }

            let parsed: InstagramGraphMedia;
            try {
                parsed = typeof rawMeta === "string" ? JSON.parse(rawMeta) : (rawMeta as any);
            } catch {
                return jsonNoStore({ ok: false, error: "JSON inválido no campo 'publicacao'." }, { status: 400 });
            }

            let binaryCoverBuffer: Buffer | undefined;
            let binaryContentType: string | undefined;
            if (file && file.size > 0) {
                binaryCoverBuffer = Buffer.from(await file.arrayBuffer());
                binaryContentType = file.type || "image/jpeg";
            }

            const result = await importInstagramPost(parsed, { binaryCoverBuffer, binaryContentType });
            if (result.status === "criado") {
                revalidatePaths(REVALIDATE_GROUPS.noticias);
            }

            return jsonNoStore(
                { ok: true, ...result },
                { status: result.status === "criado" ? 201 : 200 }
            );
        }

        // Modo A ou B: JSON ou body vazio
        let body: any = {};
        const rawText = await req.text();
        if (rawText && rawText.trim()) {
            try {
                body = JSON.parse(rawText);
            } catch {
                return jsonNoStore({ ok: false, error: "Corpo da requisição não é um JSON válido." }, { status: 400 });
            }
        }

        // Modo A: { action: "sync" } ou body vazio -> puxa direto da Meta Graph API
        if (!rawText.trim() || body.action === "sync") {
            const limit = typeof body.limit === "number" ? body.limit : 12;
            const summary = await syncInstagramFromGraphApi(limit);
            if (summary.criados > 0) {
                revalidatePaths(REVALIDATE_GROUPS.noticias);
            }
            return jsonNoStore({ ok: true, ...summary });
        }

        // Modo B: Lote de itens ({ items: [...] } ou { data: [...] }) ou item único ({ id, caption, ... })
        const list: InstagramGraphMedia[] = Array.isArray(body)
            ? body
            : Array.isArray(body.items)
            ? body.items
            : Array.isArray(body.data)
            ? body.data
            : body.id
            ? [body]
            : [];

        if (list.length === 0) {
            return jsonNoStore(
                {
                    ok: false,
                    error: "Informe um objeto de publicação com 'id', uma lista em 'items', ou '{ \"action\": \"sync\" }'.",
                },
                { status: 400 }
            );
        }

        const resultados = [];
        for (const item of list) {
            resultados.push(await importInstagramPost(item));
        }

        const criados = resultados.filter((r) => r.status === "criado").length;
        if (criados > 0) {
            revalidatePaths(REVALIDATE_GROUPS.noticias);
        }

        // Se foi enviado um único item, devolve resposta enxuta compatível com n8n item-a-item
        if (list.length === 1 && !Array.isArray(body) && !body.items && !body.data) {
            const unico = resultados[0];
            return jsonNoStore(
                { ok: true, ...unico },
                { status: unico.status === "criado" ? 201 : 200 }
            );
        }

        return jsonNoStore({
            ok: true,
            totalRecebidos: list.length,
            criados,
            jaImportados: resultados.filter((r) => r.status === "ja_importado").length,
            ignorados: resultados.filter((r) => r.status === "ignorado").length,
            resultados,
        });
    } catch (error: any) {
        console.error("[INSTAGRAM_POST_ERROR]", error?.message || error);
        return jsonNoStore(
            { ok: false, error: error?.message || "Erro interno ao processar integração do Instagram." },
            { status: 500 }
        );
    }
}
