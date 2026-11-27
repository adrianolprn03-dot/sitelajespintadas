import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { uploadBufferToR2 } from "@/lib/r2";

export const INSTAGRAM_PROFILE_URL = "https://www.instagram.com/prefeituralajespintadasrn/";
export const INSTAGRAM_HANDLE = "@prefeituralajespintadasrn";

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MiB

export interface InstagramGraphChild {
    id: string;
    media_type?: "IMAGE" | "VIDEO" | string;
    media_url?: string;
    thumbnail_url?: string;
}

export interface InstagramGraphMedia {
    id: string;
    caption?: string;
    media_type?: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM" | string;
    media_url?: string;
    thumbnail_url?: string;
    permalink?: string;
    timestamp?: string;
    username?: string;
    // Campos opcionais caso enviados já enriquecidos pelo n8n
    titulo?: string;
    resumo?: string;
    secretariaSlug?: string;
    children?: {
        data?: InstagramGraphChild[];
    };
}

export interface ImportInstagramResult {
    status: "criado" | "ja_importado" | "ignorado";
    id?: string;
    slug?: string;
    instagramId: string;
    motivo?: string;
}

function escapeHtml(raw: string): string {
    return raw
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function slugifyTitulo(titulo: string): string {
    const base = titulo
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 75)
        .replace(/-+$/, "");
    return base || "publicacao-oficial";
}

const LEADING_DECORATORS_RE = new RegExp("^[\\s\\p{Extended_Pictographic}\\uFE0F\\u200D•▪▸►—–\\-:|]+", "gu");
const TRAILING_DECORATORS_RE = new RegExp("[\\s\\p{Extended_Pictographic}\\uFE0F\\u200D]+$", "gu");
const HASHTAG_RE = /#([A-Za-zÀ-ÖØ-öø-ÿ0-9_]+)/g;
const TRAILING_HASHTAGS_RE = /(?:\s+#[A-Za-zÀ-ÖØ-öø-ÿ0-9_]+)+\s*$/g;

function stripLeadingDecorators(line: string): string {
    // Remove emojis, bullets e marcadores decorativos apenas do início/fim do título
    return line
        .replace(LEADING_DECORATORS_RE, "")
        .replace(TRAILING_DECORATORS_RE, "")
        .trim();
}

function truncateAtWord(text: string, maxLen: number): string {
    if (text.length <= maxLen) return text;
    const cut = text.slice(0, maxLen);
    const lastSpace = cut.lastIndexOf(" ");
    const clean = (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:\-–—\s]+$/, "");
    return `${clean}…`;
}

/**
 * Converte a legenda bruta do Instagram em Título, Resumo, Tags e Conteúdo HTML institucional.
 */
export function parseInstagramCaptionToNews(
    rawCaption: string | undefined | null,
    permalink: string,
    extraImageUrls: string[] = [],
    overrides?: { titulo?: string; resumo?: string }
): {
    titulo: string;
    resumo: string;
    conteudoHtml: string;
    tags: string[];
} {
    const normalized = (rawCaption || "").replace(/\r\n/g, "\n").trim();

    // Extrai hashtags (#saude, #educação, etc.)
    const hashtagMatches = normalized.match(HASHTAG_RE) || [];
    const tags = Array.from(
        new Set(
            hashtagMatches.map((h) =>
                h
                    .slice(1)
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
            )
        )
    ).slice(0, 12);

    // Divide em blocos/linhas e remove linhas compostas apenas por hashtags ou separadores
    const rawLines = normalized
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => {
            if (!l) return false;
            if (/^[.\-_•*✨—–\s]+$/.test(l)) return false;
            // Linha que só tem hashtags
            const withoutTags = l.replace(HASHTAG_RE, "").trim();
            return withoutTags.length > 0;
        })
        .map((l) =>
            // Substitui "#Palavra" no meio de frase por "Palavra" e limpa hashtags soltas no fim da linha
            l
                .replace(TRAILING_HASHTAGS_RE, "")
                .replace(HASHTAG_RE, "$1")
                .replace(/\s{2,}/g, " ")
                .trim()
        )
        .filter(Boolean);

    // 1. Título
    let titulo = overrides?.titulo?.trim() || "";
    if (!titulo && rawLines.length > 0) {
        const firstLine = stripLeadingDecorators(rawLines[0]);
        // Se a primeira linha tiver múltiplas frases longas, pega a primeira frase significativa
        const sentenceMatch = firstLine.match(/^(.{15,110}?[.!?])(?:\s|$)/);
        const candidate = sentenceMatch ? sentenceMatch[1].replace(/[.]+$/, "") : firstLine;
        titulo = truncateAtWord(candidate || firstLine, 110);
    }
    if (!titulo || titulo.length < 4) {
        titulo = "Publicação Oficial – Prefeitura de Lajes Pintadas";
    }
    // Garante inicial maiúscula
    titulo = titulo.charAt(0).toUpperCase() + titulo.slice(1);

    // 2. Resumo
    let resumo = overrides?.resumo?.trim() || "";
    if (!resumo) {
        const bodyForSummary =
            rawLines.length > 1 ? rawLines.slice(1).join(" ") : rawLines[0] || titulo;
        resumo = truncateAtWord(stripLeadingDecorators(bodyForSummary) || titulo, 220);
    }

    // 3. Conteúdo HTML seguro e semântico
    const paragraphs =
        rawLines.length > 0
            ? rawLines.map((line) => {
                  const escaped = escapeHtml(line).replace(
                      /(https?:\/\/[^\s<]+)/g,
                      '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
                  );
                  return `<p>${escaped}</p>`;
              })
            : [`<p>Confira o registro oficial publicado nos canais de comunicação da Prefeitura Municipal de Lajes Pintadas/RN.</p>`];

    let galleryHtml = "";
    if (extraImageUrls.length > 0) {
        const imgs = extraImageUrls
            .map(
                (url, i) =>
                    `<figure class="my-2"><img src="${escapeHtml(url)}" alt="${escapeHtml(titulo)} - Foto ${i + 2}" loading="lazy" class="w-full rounded-2xl object-cover shadow-md" /></figure>`
            )
            .join("");
        galleryHtml = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-4 my-6">${imgs}</div>`;
    }

    const safeLink = escapeHtml(permalink || INSTAGRAM_PROFILE_URL);
    const footerHtml = `<div class="mt-8 p-4 rounded-2xl bg-slate-50 border border-slate-200 text-sm text-slate-600"><p class="mb-0">📱 Publicado também no Instagram oficial da Prefeitura (<a href="${safeLink}" target="_blank" rel="noopener noreferrer">${INSTAGRAM_HANDLE}</a>).</p></div>`;

    const conteudoHtml = [...paragraphs, galleryHtml, footerHtml].filter(Boolean).join("\n");

    return { titulo, resumo, conteudoHtml, tags };
}

/**
 * Identifica automaticamente a Secretaria correspondente com base nas hashtags ou texto, se aplicável.
 */
async function inferirSecretariaId(caption: string, tags: string[], explicitSlug?: string): Promise<string | null> {
    try {
        const secretarias = await prisma.secretaria.findMany({
            where: { ativa: true },
            select: { id: true, nome: true, slug: true },
        });
        if (!secretarias.length) return null;

        if (explicitSlug) {
            const exact = secretarias.find((s) => s.slug.toLowerCase() === explicitSlug.toLowerCase());
            if (exact) return exact.id;
        }

        const texto = `${tags.join(" ")} ${caption}`
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

        const rules: Array<{ keywords: string[]; slugMatch: RegExp }> = [
            { keywords: ["saude", "ubs", "vacina", "sus", "medicamento", "hospital"], slugMatch: /saude/i },
            { keywords: ["educacao", "escola", "aluno", "professor", "creche", "merenda", "cultura"], slugMatch: /educacao/i },
            { keywords: ["obra", "pavimentacao", "iluminacao", "limpeza urbana", "infraestrutura"], slugMatch: /obra/i },
            { keywords: ["assistencia social", "cras", "cadunico", "bolsa familia", "servico de convivencia"], slugMatch: /assistencia/i },
            { keywords: ["agricultura", "produtor rural", "corte de terra", "meio ambiente", "recursos hidricos"], slugMatch: /agricultura/i },
        ];

        for (const rule of rules) {
            if (rule.keywords.some((kw) => texto.includes(kw))) {
                const matched = secretarias.find((s) => rule.slugMatch.test(s.slug) || rule.slugMatch.test(s.nome));
                if (matched) return matched.id;
            }
        }
    } catch {
        // Fallback silencioso para Geral (null)
    }
    return null;
}

/**
 * Baixa uma imagem temporária da CDN do Instagram, otimiza para WebP com sharp e grava permanentemente no Cloudflare R2.
 */
export async function persistInstagramImageToR2(
    imageUrl: string,
    instagramId: string,
    ano: number,
    suffix: string = "capa"
): Promise<string | null> {
    if (!imageUrl || !/^https?:\/\//i.test(imageUrl)) return null;

    // Se já estiver hospedada no nosso próprio R2 público, reaproveita sem baixar novamente
    const r2PublicBase = (process.env.R2_PUBLIC_URL || "").replace(/\/$/, "");
    if (r2PublicBase && imageUrl.startsWith(r2PublicBase)) {
        return imageUrl;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    try {
        const res = await fetch(imageUrl, {
            headers: {
                Accept: "image/*,*/*;q=0.8",
                "User-Agent": "Mozilla/5.0 (compatible; PortalLajesPintadasBot/1.0)",
            },
            signal: controller.signal,
        });
        clearTimeout(timer);

        if (!res.ok) {
            console.warn(`[INSTAGRAM_R2] Falha ao baixar mídia (${res.status}): ${instagramId}`);
            return null;
        }

        const arrayBuf = await res.arrayBuffer();
        if (!arrayBuf.byteLength || arrayBuf.byteLength > MAX_IMAGE_BYTES) {
            console.warn(`[INSTAGRAM_R2] Tamanho de imagem inválido (${arrayBuf.byteLength} bytes): ${instagramId}`);
            return null;
        }

        const rawBuffer = Buffer.from(arrayBuf);
        const safeId = instagramId.replace(/[^a-zA-Z0-9_-]/g, "");

        try {
            const webpBuffer = await sharp(rawBuffer)
                .rotate()
                .resize({ width: 1600, withoutEnlargement: true })
                .webp({ quality: 85 })
                .toBuffer();

            const key = `noticias/instagram/${ano}/${safeId}-${suffix}.webp`;
            return await uploadBufferToR2(webpBuffer, key, "image/webp");
        } catch {
            // Fallback para o formato original caso sharp não processe o container específico
            const contentType = res.headers.get("content-type") || "image/jpeg";
            const ext = contentType.includes("png") ? "png" : "jpg";
            const key = `noticias/instagram/${ano}/${safeId}-${suffix}.${ext}`;
            return await uploadBufferToR2(rawBuffer, key, contentType);
        }
    } catch (error) {
        clearTimeout(timer);
        console.error(`[INSTAGRAM_R2] Erro ao persistir imagem ${instagramId}:`, error);
        return null;
    }
}

/**
 * Seleciona a URL da imagem de capa e imagens extras (carrossel) de uma mídia do Instagram.
 */
function resolveMediaImageUrls(media: InstagramGraphMedia): { coverUrl: string | null; extraUrls: string[] } {
    const mediaType = (media.media_type || "IMAGE").toUpperCase();

    if (mediaType === "VIDEO" || mediaType === "REELS") {
        return {
            coverUrl: media.thumbnail_url || media.media_url || null,
            extraUrls: [],
        };
    }

    if (mediaType === "CAROUSEL_ALBUM") {
        const children = media.children?.data || [];
        const urls: string[] = [];

        for (const child of children) {
            const cType = (child.media_type || "IMAGE").toUpperCase();
            const candidate = cType === "VIDEO" ? child.thumbnail_url : child.media_url || child.thumbnail_url;
            if (candidate) urls.push(candidate);
        }

        const coverUrl = urls[0] || media.media_url || media.thumbnail_url || null;
        const extraUrls = urls.slice(1, 7); // Até 6 imagens adicionais na galeria da matéria
        return { coverUrl, extraUrls };
    }

    return {
        coverUrl: media.media_url || media.thumbnail_url || null,
        extraUrls: [],
    };
}

/**
 * Importa de forma idempotente um post do Instagram para a tabela Noticia.
 * Preserva integralmente edições ou ocultações manuais já feitas no Painel Admin.
 */
export async function importInstagramPost(
    media: InstagramGraphMedia,
    options?: { binaryCoverBuffer?: Buffer; binaryContentType?: string }
): Promise<ImportInstagramResult> {
    const instagramId = String(media.id || "").trim();
    if (!instagramId) {
        return { status: "ignorado", instagramId: "", motivo: "ID da publicação ausente." };
    }

    const permalink = (media.permalink || INSTAGRAM_PROFILE_URL).trim();

    // 1. Verificação de idempotência (por instagramId ou permalink)
    const existing = await prisma.noticia.findFirst({
        where: {
            OR: [
                { instagramId },
                ...(media.permalink ? [{ instagramUrl: permalink }] : []),
            ],
        },
        select: { id: true, slug: true },
    });

    if (existing) {
        return {
            status: "ja_importado",
            id: existing.id,
            slug: existing.slug,
            instagramId,
        };
    }

    const publishedDate = media.timestamp && !isNaN(new Date(media.timestamp).getTime())
        ? new Date(media.timestamp)
        : new Date();
    const ano = publishedDate.getUTCFullYear();

    // 2. Persistência das imagens no Cloudflare R2 (evita expiração dos links CDN da Meta)
    const { coverUrl, extraUrls } = resolveMediaImageUrls(media);
    let r2CoverUrl: string | null = null;

    if (options?.binaryCoverBuffer && options.binaryCoverBuffer.length > 0) {
        const safeId = instagramId.replace(/[^a-zA-Z0-9_-]/g, "");
        try {
            const webpBuf = await sharp(options.binaryCoverBuffer)
                .rotate()
                .resize({ width: 1600, withoutEnlargement: true })
                .webp({ quality: 85 })
                .toBuffer();
            r2CoverUrl = await uploadBufferToR2(webpBuf, `noticias/instagram/${ano}/${safeId}-capa.webp`, "image/webp");
        } catch {
            r2CoverUrl = await uploadBufferToR2(
                options.binaryCoverBuffer,
                `noticias/instagram/${ano}/${safeId}-capa.jpg`,
                options.binaryContentType || "image/jpeg"
            );
        }
    } else if (coverUrl) {
        r2CoverUrl = await persistInstagramImageToR2(coverUrl, instagramId, ano, "capa");
    }

    // Se a publicação for um vídeo/post sem nenhuma miniatura acessível e sem texto, ignora com segurança
    if (!r2CoverUrl && !(media.caption && media.caption.trim().length > 10)) {
        return {
            status: "ignorado",
            instagramId,
            motivo: "Publicação sem imagem/miniatura disponível e sem texto suficiente.",
        };
    }

    const r2ExtraUrls: string[] = [];
    for (let i = 0; i < extraUrls.length; i++) {
        const uploaded = await persistInstagramImageToR2(extraUrls[i], instagramId, ano, `galeria-${i + 1}`);
        if (uploaded) r2ExtraUrls.push(uploaded);
    }

    // 3. Formatação editorial e classificação de secretaria
    const { titulo, resumo, conteudoHtml, tags } = parseInstagramCaptionToNews(
        media.caption,
        permalink,
        r2ExtraUrls,
        { titulo: media.titulo, resumo: media.resumo }
    );

    const secretariaId = await inferirSecretariaId(media.caption || "", tags, media.secretariaSlug);
    const shortSuffix = instagramId.slice(-6).toLowerCase();
    const slug = `${slugifyTitulo(titulo)}-${shortSuffix}`;

    // 4. Criação com tratamento de corrida concorrente (P2002 unique constraint)
    try {
        const created = await prisma.noticia.create({
            data: {
                titulo,
                slug,
                resumo,
                conteudo: conteudoHtml,
                imagem: r2CoverUrl,
                publicada: true,
                destaque: false,
                publicadoEm: publishedDate,
                secretariaId,
                tags: JSON.stringify(tags),
                instagramId,
                instagramUrl: permalink,
                instagramTipoMidia: (media.media_type || "IMAGE").toUpperCase(),
                origemIntegracao: "instagram",
            },
        });

        return {
            status: "criado",
            id: created.id,
            slug: created.slug,
            instagramId,
        };
    } catch (error: any) {
        if (error?.code === "P2002") {
            const concurrent = await prisma.noticia.findUnique({
                where: { instagramId },
                select: { id: true, slug: true },
            });
            if (concurrent) {
                return {
                    status: "ja_importado",
                    id: concurrent.id,
                    slug: concurrent.slug,
                    instagramId,
                };
            }
        }
        throw error;
    }
}

/**
 * Consulta a API Oficial da Meta (Instagram Graph API) e importa as publicações recentes.
 * Suporta tanto Instagram Login (graph.instagram.com/me/media) quanto Business Login (graph.facebook.com/{INSTAGRAM_USER_ID}/media).
 */
export async function syncInstagramFromGraphApi(limit: number = 12): Promise<{
    totalRecebidos: number;
    criados: number;
    jaImportados: number;
    ignorados: number;
    resultados: ImportInstagramResult[];
}> {
    const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
    if (!accessToken) {
        throw new Error(
            "Variável INSTAGRAM_ACCESS_TOKEN não configurada no servidor. Configure o token da API Oficial da Meta no EasyPanel ou envie os posts via n8n."
        );
    }

    const igUserId = process.env.INSTAGRAM_USER_ID?.trim();
    const safeLimit = Math.min(Math.max(limit, 1), 25);
    const fields =
        "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,username,children{id,media_type,media_url,thumbnail_url}";

    const baseEndpoint = igUserId
        ? `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media`
        : "https://graph.instagram.com/v21.0/me/media";

    const url = `${baseEndpoint}?fields=${encodeURIComponent(fields)}&limit=${safeLimit}&access_token=${encodeURIComponent(accessToken)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    let payload: { data?: InstagramGraphMedia[]; error?: { message?: string; code?: number } };
    try {
        const res = await fetch(url, {
            headers: { Accept: "application/json" },
            cache: "no-store",
            signal: controller.signal,
        });
        clearTimeout(timer);
        payload = await res.json();

        if (!res.ok || payload.error) {
            throw new Error(
                payload.error?.message || `Meta Graph API retornou status ${res.status}. Verifique a validade do INSTAGRAM_ACCESS_TOKEN.`
            );
        }
    } catch (err: any) {
        clearTimeout(timer);
        throw new Error(err?.message || "Falha de rede ao consultar a API Oficial do Instagram.");
    }

    // Ordena do mais antigo para o mais recente ao inserir, mantendo a cronologia limpa
    const items = [...(payload.data || [])].sort((a, b) => {
        const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return ta - tb;
    });

    const resultados: ImportInstagramResult[] = [];
    for (const media of items) {
        const result = await importInstagramPost(media);
        resultados.push(result);
    }

    return {
        totalRecebidos: items.length,
        criados: resultados.filter((r) => r.status === "criado").length,
        jaImportados: resultados.filter((r) => r.status === "ja_importado").length,
        ignorados: resultados.filter((r) => r.status === "ignorado").length,
        resultados,
    };
}
