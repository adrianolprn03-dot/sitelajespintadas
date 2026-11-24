export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { uploadBufferToR2 } from "@/lib/r2";
import { revalidatePaths, REVALIDATE_GROUPS } from "@/lib/revalidate-site";
import crypto from "crypto";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MiB

/**
 * Valida o cabeçalho Authorization: Bearer <FEMURN_INTEGRATION_TOKEN>.
 * O valor do token permanece estritamente nas variáveis de ambiente do servidor,
 * sem vazar em logs, respostas de erro ou clientes.
 */
function validateBearerAuth(req: NextRequest): { authorized: boolean; response?: NextResponse } {
    const serverToken = process.env.FEMURN_INTEGRATION_TOKEN;
    if (!serverToken || !serverToken.trim()) {
        console.error("[FEMURN_AUTH] Variável de ambiente FEMURN_INTEGRATION_TOKEN não configurada no servidor.");
        return {
            authorized: false,
            response: NextResponse.json(
                { ok: false, error: "Serviço temporariamente indisponível: token de integração não configurado." },
                { status: 500 }
            ),
        };
    }

    const authHeader = req.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return {
            authorized: false,
            response: NextResponse.json(
                { ok: false, error: "Não autorizado: cabeçalho 'Authorization: Bearer <token>' ausente ou mal formatado." },
                { status: 401 }
            ),
        };
    }

    const providedToken = authHeader.slice(7).trim();
    if (providedToken !== serverToken.trim()) {
        return {
            authorized: false,
            response: NextResponse.json(
                { ok: false, error: "Não autorizado: token de integração inválido." },
                { status: 401 }
            ),
        };
    }

    return { authorized: true };
}

/**
 * Normaliza o tipo de ato garantindo consistência com as rotas de transparência e o banco:
 * - LEI
 * - DECRETO
 * - PORTARIA
 * - PORTARIA_DIARIA (destinada à seção Atos Oficiais de Concessão de /transparencia/diarias)
 */
function normalizarTipo(rawTipo: string, ementa: string): string {
    const t = (rawTipo || "").trim().toUpperCase();
    const e = (ementa || "").trim().toLowerCase();

    if (t.includes("DIARIA") || /di[aá]ria/i.test(t) || /concess[aã]o de di[aá]ria/i.test(e)) {
        return "PORTARIA_DIARIA";
    }
    if (t.startsWith("LEI")) return "LEI";
    if (t.startsWith("DECRETO")) return "DECRETO";
    if (t.startsWith("PORTARIA")) return "PORTARIA";
    return t || "PORTARIA";
}

/**
 * Extrai o ano do ato com base na data do ato, data de publicação ou número.
 */
function inferirAno(dataAtoStr?: string | null, publicadoEmStr?: string | null, numeroStr?: string | null): number {
    if (dataAtoStr && /^\d{4}/.test(dataAtoStr)) {
        const y = parseInt(dataAtoStr.slice(0, 4), 10);
        if (!isNaN(y) && y >= 1990 && y <= 2100) return y;
    }
    if (publicadoEmStr && /^\d{4}/.test(publicadoEmStr)) {
        const y = parseInt(publicadoEmStr.slice(0, 4), 10);
        if (!isNaN(y) && y >= 1990 && y <= 2100) return y;
    }
    if (numeroStr) {
        const match = numeroStr.match(/\/(\d{4})/);
        if (match) {
            const y = parseInt(match[1], 10);
            if (!isNaN(y) && y >= 1990 && y <= 2100) return y;
        }
    }
    return new Date().getFullYear();
}

/**
 * Converte string AAAA-MM-DD para Date UTC seguro sem deslocamento de timezone.
 */
function parseDateSafe(dateStr?: string | null): Date | null {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) return null;
    const [ano, mes, dia] = dateStr.trim().split("-").map(Number);
    return new Date(Date.UTC(ano, mes - 1, dia, 12, 0, 0));
}

/**
 * GET /api/integracao/femurn?codigo=...&checksum_md5=...
 *
 * Consulta se o ato já foi importado:
 * - Se não existe: {"processar": true}
 * - Se existe com o mesmo PDF: {"processar": false, "resultado": "ja_processado", "id": "..."}
 * - Se existe com outro PDF: conflito para revisão (ex: retificação ou republicação)
 */
export async function GET(req: NextRequest) {
    const auth = validateBearerAuth(req);
    if (!auth.authorized) return auth.response!;

    const { searchParams } = new URL(req.url);
    const codigo = searchParams.get("codigo")?.trim();
    const checksumMd5 = searchParams.get("checksum_md5")?.trim().toLowerCase();

    if (!codigo) {
        return NextResponse.json(
            { ok: false, error: "Parâmetro 'codigo' é obrigatório para consulta." },
            { status: 400 }
        );
    }

    try {
        const existing = await prisma.legislacao.findFirst({
            where: {
                OR: [
                    { codigoFemurn: codigo },
                    { codigoPermanente: codigo },
                ],
            },
            select: {
                id: true,
                codigoFemurn: true,
                checksumMd5: true,
                situacaoPublicacao: true,
                ativo: true,
                tipo: true,
                numero: true,
                ano: true,
            },
        });

        if (!existing) {
            return NextResponse.json({ processar: true });
        }

        // Se o registro existente tem checksum cadastrado e foi fornecido checksum_md5
        if (checksumMd5 && existing.checksumMd5) {
            const existingHash = existing.checksumMd5.toLowerCase();
            if (existingHash === checksumMd5) {
                return NextResponse.json({
                    processar: false,
                    resultado: "ja_processado",
                    id: existing.id,
                });
            }

            // Código existe mas o PDF é diferente (possível republicação ou alteração)
            return NextResponse.json({
                processar: false,
                conflito: true,
                resultado: "conflito_revisao",
                id: existing.id,
                mensagem: "Ato existente no sistema com checksum diferente. Encaminhado para revisão manual.",
                situacaoPublicacao: existing.situacaoPublicacao,
            });
        }

        // Caso sem checksum ou registro antigo sem hash
        return NextResponse.json({
            processar: false,
            resultado: "ja_processado",
            id: existing.id,
        });
    } catch (error: any) {
        console.error("[FEMURN_GET_ERROR]", error);
        return NextResponse.json(
            { ok: false, error: "Erro interno ao consultar ato FEMURN." },
            { status: 500 }
        );
    }
}

/**
 * POST /api/integracao/femurn
 *
 * Recebe multipart/form-data:
 * - documento: JSON string com metadados do ato
 * - arquivo: arquivo PDF binário
 *
 * Valida limites, assinatura mágica %PDF, integridade MD5,
 * armazena no R2 e cadastra como rascunho inativo para revisão administrativa.
 */
export async function POST(req: NextRequest) {
    const auth = validateBearerAuth(req);
    if (!auth.authorized) return auth.response!;

    try {
        const formData = await req.formData();
        const documentoRaw = formData.get("documento");
        const arquivo = formData.get("arquivo") as File | null;

        if (!documentoRaw) {
            return NextResponse.json(
                { ok: false, error: "Campo 'documento' (JSON) é obrigatório." },
                { status: 400 }
            );
        }

        if (!arquivo) {
            return NextResponse.json(
                { ok: false, error: "Campo 'arquivo' (PDF) é obrigatório." },
                { status: 400 }
            );
        }

        // 1. Parsing do JSON de metadados
        let documento: any;
        try {
            documento = typeof documentoRaw === "string" ? JSON.parse(documentoRaw) : documentoRaw;
        } catch {
            return NextResponse.json(
                { ok: false, error: "O campo 'documento' não contém um JSON válido." },
                { status: 400 }
            );
        }

        const codigo = String(documento.codigo || "").trim();
        const tipoInformado = String(documento.tipo || "").trim();
        const numero = String(documento.numero || "").trim();
        const dataAtoStr = documento.data_ato ? String(documento.data_ato).trim() : null;
        const publicadoEmStr = documento.publicado_em ? String(documento.publicado_em).trim() : null;
        const ementa = String(documento.ementa || "").trim();
        const orgao = String(documento.orgao || "").trim();
        const edicao = documento.edicao ? String(documento.edicao).trim() : null;
        const checksumInformado = String(documento.checksum_md5 || "").trim().toLowerCase();
        const linkOriginalMateria = documento.link_materia || documento.url_materia || documento.link_original || null;

        if (!codigo) {
            return NextResponse.json(
                { ok: false, error: "Metadado obrigatório ausente: 'codigo' da matéria FEMURN." },
                { status: 400 }
            );
        }

        // 2. Validação do arquivo binário e limite de 10 MiB
        if (arquivo.size > MAX_FILE_SIZE) {
            return NextResponse.json(
                {
                    ok: false,
                    error: `O arquivo PDF excede o limite máximo permitido de 10 MiB (${(arquivo.size / (1024 * 1024)).toFixed(2)} MiB).`,
                },
                { status: 413 }
            );
        }

        const buffer = Buffer.from(await arquivo.arrayBuffer());

        // Assinatura mágica de PDF (%PDF -> 0x25 0x50 0x44 0x46)
        if (buffer.length < 4 || buffer.toString("utf8", 0, 4) !== "%PDF") {
            return NextResponse.json(
                { ok: false, error: "Arquivo corrompido ou inválido: cabeçalho de assinatura mágica %PDF não encontrado." },
                { status: 400 }
            );
        }

        // Validação de integridade Checksum MD5
        const computedMd5 = crypto.createHash("md5").update(buffer).digest("hex").toLowerCase();
        if (checksumInformado && checksumInformado !== computedMd5) {
            return NextResponse.json(
                {
                    ok: false,
                    error: `Checksum MD5 inválido. Esperado pelo metadado: ${checksumInformado}, calculado do arquivo: ${computedMd5}`,
                },
                { status: 400 }
            );
        }

        // 3. Normalização e detecção de pendências
        const tipoFinal = normalizarTipo(tipoInformado, ementa);
        const anoFinal = inferirAno(dataAtoStr, publicadoEmStr, numero);
        const dataAto = parseDateSafe(dataAtoStr);
        const publicadoEm = parseDateSafe(publicadoEmStr);

        const pendencias: string[] = [];
        if (!numero || numero === "0" || /incert|pendente|s\/n/i.test(numero)) {
            pendencias.push("Número do ato ausente ou incerto");
        }
        if (!dataAto) {
            pendencias.push("Data do ato ausente ou em formato inválido (esperado AAAA-MM-DD)");
        }
        if (!ementa || ementa.length < 5 || /incert|sem ementa/i.test(ementa)) {
            pendencias.push("Ementa ausente ou incompleta");
        }

        // 4. Idempotência por código FEMURN
        const existingByCodigo = await prisma.legislacao.findFirst({
            where: {
                OR: [
                    { codigoFemurn: codigo },
                    { codigoPermanente: codigo },
                ],
            },
        });

        if (existingByCodigo) {
            // Se já processado com o mesmo PDF exato
            if (existingByCodigo.checksumMd5 && existingByCodigo.checksumMd5.toLowerCase() === computedMd5) {
                return NextResponse.json({
                    ok: true,
                    resultado: "ja_processado",
                    id: existingByCodigo.id,
                });
            }

            // Se o ato existente já foi aprovado e publicado, preservar intacto e criar rascunho de retificação/revisão
            if (existingByCodigo.situacaoPublicacao === "publicado") {
                pendencias.push(`Republicação/Retificação: PDF divergente para ato já publicado (Código: ${codigo}, ID anterior: ${existingByCodigo.id})`);
            } else {
                // Se ainda for rascunho, atualiza o arquivo do rascunho
                const safeCodigo = codigo.replace(/[^a-zA-Z0-9_-]/g, "");
                const safeNomeArquivo = (arquivo.name || "ato.pdf").replace(/[^a-zA-Z0-9_.-]/g, "_");
                const r2Key = `legislacao/femurn/${anoFinal}/${safeCodigo}-${Date.now()}-${safeNomeArquivo}`;
                const publicUrl = await uploadBufferToR2(buffer, r2Key, "application/pdf");

                const updatedDraft = await prisma.legislacao.update({
                    where: { id: existingByCodigo.id },
                    data: {
                        tipo: tipoFinal,
                        numero: numero || existingByCodigo.numero,
                        ano: anoFinal,
                        dataAto: dataAto || existingByCodigo.dataAto,
                        publicadoEmFemurn: publicadoEm || existingByCodigo.publicadoEmFemurn,
                        edicaoFemurn: edicao || existingByCodigo.edicaoFemurn,
                        ementa: ementa || existingByCodigo.ementa,
                        orgaoResponsavel: orgao || existingByCodigo.orgaoResponsavel,
                        arquivo: publicUrl,
                        checksumMd5: computedMd5,
                        linkMateriaFemurn: linkOriginalMateria || existingByCodigo.linkMateriaFemurn,
                        necessitaRevisao: pendencias.length > 0,
                        pendenciasRevisao: pendencias.length > 0 ? JSON.stringify(pendencias) : null,
                        dataAtualizacaoEfetiva: new Date(),
                    },
                });

                revalidatePaths(REVALIDATE_GROUPS.legislacao);
                return NextResponse.json({
                    ok: true,
                    resultado: "atualizado_revisao",
                    id: updatedDraft.id,
                });
            }
        }

        // 5. Verificação de conflito por Tipo, Número e Ano
        if (numero && numero !== "S/N") {
            const existingAtoNumero = await prisma.legislacao.findFirst({
                where: {
                    tipo: { equals: tipoFinal, mode: "insensitive" },
                    numero: { equals: numero, mode: "insensitive" },
                    ano: anoFinal,
                },
            });

            if (existingAtoNumero && existingAtoNumero.codigoFemurn !== codigo) {
                pendencias.push(`Possível duplicidade ou alteração: Já existe ato registrado com ${tipoFinal} nº ${numero}/${anoFinal} (ID: ${existingAtoNumero.id}).`);
            }
        }

        // 6. Upload seguro para o Cloudflare R2
        const safeCodigo = codigo.replace(/[^a-zA-Z0-9_-]/g, "");
        const safeNomeArquivo = (arquivo.name || "ato.pdf").replace(/[^a-zA-Z0-9_.-]/g, "_");
        const r2Key = `legislacao/femurn/${anoFinal}/${safeCodigo}-${Date.now()}-${safeNomeArquivo}`;
        const publicUrl = await uploadBufferToR2(buffer, r2Key, "application/pdf");

        // 7. Gravação como Rascunho inativo para conferência administrativa
        const novoAto = await prisma.legislacao.create({
            data: {
                tipo: tipoFinal,
                numero: numero || "S/N",
                ano: anoFinal,
                dataAto: dataAto,
                publicadoEmFemurn: publicadoEm,
                edicaoFemurn: edicao,
                linkMateriaFemurn: linkOriginalMateria,
                ementa: ementa,
                orgaoResponsavel: orgao || "Gabinete do Prefeito",
                arquivo: publicUrl,
                situacaoPublicacao: "rascunho",
                ativo: false,
                codigoFemurn: codigo,
                codigoPermanente: codigo,
                checksumMd5: computedMd5,
                origemIntegracao: "femurn",
                necessitaRevisao: pendencias.length > 0,
                pendenciasRevisao: pendencias.length > 0 ? JSON.stringify(pendencias) : null,
                dataAtualizacaoEfetiva: new Date(),
            },
        });

        revalidatePaths(REVALIDATE_GROUPS.legislacao);

        return NextResponse.json(
            {
                ok: true,
                resultado: "criado",
                id: novoAto.id,
            },
            { status: 201 }
        );
    } catch (error: any) {
        console.error("[FEMURN_POST_ERROR]", error);
        return NextResponse.json(
            { ok: false, error: "Erro interno no servidor ao processar ato FEMURN.", details: error.message },
            { status: 500 }
        );
    }
}
