export interface NoticiaFormatInput {
    titulo?: string | null;
    resumo?: string | null;
    conteudo?: string | null;
    tags?: string | null;
    instagramUrl?: string | null;
}

export interface NoticiaFormatResult {
    resumoLimpo: string | null;
    conteudoHtml: string;
    tags: string[];
}

const DECORATOR_LEADING_RE = new RegExp(
    "^[\\s\\p{Extended_Pictographic}\\uFE0F\\u200D•▪▸►—–\\-:|]+",
    "gu"
);
const DECORATOR_TRAILING_RE = new RegExp(
    "[\\s\\p{Extended_Pictographic}\\uFE0F\\u200D]+$",
    "gu"
);
const ALL_EMOJI_RE = new RegExp("[\\p{Extended_Pictographic}\\uFE0F\\u200D]", "gu");
const HASHTAG_TOKEN_RE = /#([A-Za-zÀ-ÖØ-öø-ÿ0-9_]{2,})/g;
const TRAILING_HASHTAGS_RE = /(?:\s+#[A-Za-zÀ-ÖØ-öø-ÿ0-9_]{2,})+\s*$/g;
const SERVICE_LINE_START_RE = new RegExp(
    "^(?:📅|🗓️?|☕|🚴(?:‍♂️|‍♀️)?|📍|📌|⏰|🕒|📝|📧|📖|▶️|📞|🔗|🏆|🎶|✅|⚠️|📢|👉|•|-\\s+|\\*\\s+)",
    "u"
);
const ALLOWED_INLINE_TAG_RE = /<\/?(?:a\b[^>]*|b|strong|i|em|u|br\s*\/?)>/gi;
const BLOCK_HTML_RE = /<(?:p|div|h[1-6]|ul|ol|figure|blockquote|table|section)\b/i;

function decodeBasicEntities(text: string): string {
    return text
        .replace(/&nbsp;/gi, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">");
}

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function stripAllHtml(html: string): string {
    return decodeBasicEntities(html.replace(/<[^>]*>/g, " "))
        .replace(/\s+/g, " ")
        .trim();
}

function normalizeForComparison(text: string): string {
    return stripAllHtml(text)
        .replace(ALL_EMOJI_RE, "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

function sanitizeRawHtml(html: string): string {
    return html
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
        .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
        .replace(/href\s*=\s*(["'])\s*javascript:[^"']*\1/gi, 'href="#"');
}

function repairLinksAndInlineTags(html: string): string {
    let out = html;

    // Corrige <a href="/">https://...</a> ou href="" / href="#" contendo URL no texto
    out = out.replace(
        /<a\b([^>]*?)href\s*=\s*(["'])\s*(?:\/|#)?\s*\2([^>]*)>\s*(https?:\/\/[^<\s]+)\s*<\/a>/gi,
        (_m, before, _q, after, innerUrl) => {
            const safeUrl = innerUrl.trim().replace(/"/g, "&quot;");
            const attrs = `${before} ${after}`.trim();
            const hasTarget = /target\s*=/i.test(attrs);
            const hasRel = /rel\s*=/i.test(attrs);
            const extra = [
                attrs,
                hasTarget ? "" : 'target="_blank"',
                hasRel ? "" : 'rel="noopener noreferrer"',
            ]
                .filter(Boolean)
                .join(" ");
            return `<a ${extra} href="${safeUrl}">${innerUrl.trim()}</a>`;
        }
    );

    // Normaliza <b><b>...</b></b> -> <strong>...</strong> e <i><i>...</i></i> -> <em>...</em>
    out = out
        .replace(/<b>\s*<b>([\s\S]*?)<\/b>\s*<\/b>/gi, "<strong>$1</strong>")
        .replace(/<i>\s*<i>([\s\S]*?)<\/i>\s*<\/i>/gi, "<em>$1</em>");

    return out;
}

function parseTagsInput(rawTags?: string | null): string[] {
    if (!rawTags) return [];
    const trimmed = rawTags.trim();
    if (!trimmed) return [];
    try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
            return parsed.map((t) => String(t).replace(/^#/, "").trim()).filter(Boolean);
        }
    } catch {
        // Fallback para string separada por vírgula
    }
    return trimmed
        .split(/[,;\n]+/)
        .map((t) => t.replace(/^#/, "").trim())
        .filter(Boolean);
}

function extractHashtags(text: string): string[] {
    const plain = stripAllHtml(text);
    const matches = plain.match(HASHTAG_TOKEN_RE) || [];
    return matches.map((m) => m.slice(1).trim()).filter(Boolean);
}

function mergeTags(lists: string[][]): string[] {
    const seen = new Set<string>();
    const result: string[] = [];

    for (const list of lists) {
        for (const raw of list) {
            const clean = raw.replace(/^#/, "").trim();
            if (!clean) continue;
            const key = clean
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");
            if (!seen.has(key)) {
                seen.add(key);
                result.push(clean);
            }
        }
    }

    return result.slice(0, 12);
}

function stripTrailingHashtagCluster(text: string): string {
    let out = text.replace(TRAILING_HASHTAGS_RE, "").trim();
    // Remove também pontuação/emoji órfão imediatamente antes do bloco de hashtags removido
    if (out.length !== text.trim().length) {
        out = out.replace(DECORATOR_TRAILING_RE, "").trim();
    }
    return out;
}

function escapeTextPreservingInlineTags(rawLine: string): string {
    const tokens: string[] = [];
    let lastIndex = 0;
    const re = new RegExp(ALLOWED_INLINE_TAG_RE.source, "gi");
    let match: RegExpExecArray | null;

    while ((match = re.exec(rawLine)) !== null) {
        if (match.index > lastIndex) {
            tokens.push(escapeHtml(rawLine.slice(lastIndex, match.index)));
        }
        tokens.push(match[0]);
        lastIndex = re.lastIndex;
    }
    if (lastIndex < rawLine.length) {
        tokens.push(escapeHtml(rawLine.slice(lastIndex)));
    }
    return tokens.join("");
}

function applyAutoLinksToPlainText(segment: string): string {
    let out = segment;

    // 1. URLs soltas (https:// ou http://)
    out = out.replace(/(https?:\/\/[^\s<>"']+)/gi, (rawUrl) => {
        let url = rawUrl;
        let suffix = "";
        while (url.length > 8 && /[.,;!?)\]]$/.test(url)) {
            const lastChar = url.slice(-1);
            if (lastChar === ")" && (url.match(/\(/g) || []).length >= (url.match(/\)/g) || []).length) {
                break;
            }
            suffix = lastChar + suffix;
            url = url.slice(0, -1);
        }
        return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>${suffix}`;
    });

    // 2. Evita rodar email/instagram dentro dos <a> recém-criados nesta etapa
    const subParts = out.split(/(<a\b[^>]*>[\s\S]*?<\/a>|<[^>]+>)/gi);
    return subParts
        .map((part) => {
            if (!part || part.startsWith("<")) return part;

            // E-mails soltos
            let p = part.replace(
                /\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g,
                '<a href="mailto:$1">$1</a>'
            );

            // Menções @perfil do Instagram (sem conflitar com e-mails)
            const mailParts = p.split(/(<a\b[^>]*>[\s\S]*?<\/a>|<[^>]+>)/gi);
            p = mailParts
                .map((mp) => {
                    if (!mp || mp.startsWith("<")) return mp;
                    return mp.replace(
                        /(^|[\s(])@([a-zA-Z0-9._]{3,30})\b/g,
                        '$1<a href="https://www.instagram.com/$2/" target="_blank" rel="noopener noreferrer">@$2</a>'
                    );
                })
                .join("");

            return p;
        })
        .join("");
}

function applyAutoLinksSafely(html: string): string {
    const parts = html.split(/(<a\b[^>]*>[\s\S]*?<\/a>|<[^>]+>)/gi);
    return parts
        .map((part) => {
            if (!part) return "";
            if (part.startsWith("<")) return part;
            return applyAutoLinksToPlainText(part);
        })
        .join("");
}

function isServiceLine(line: string): boolean {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (SERVICE_LINE_START_RE.test(trimmed)) return true;
    return false;
}

function isKeyValueShortLine(line: string): boolean {
    const plain = stripAllHtml(line).replace(DECORATOR_LEADING_RE, "").trim();
    return /^[A-Za-zÀ-ÖØ-öø-ÿ0-9\s/]{2,32}:\s+.{1,120}$/.test(plain) && plain.length <= 140;
}

function isActionLinkLine(line: string): boolean {
    const trimmed = line.trim();
    const plain = stripAllHtml(trimmed);
    if (/^link\s*(?:para|de)?\s*[^:]{0,30}:\s*(?:https?:\/\/|<a\b)/i.test(trimmed)) {
        return true;
    }
    if (/^<a\b[^>]*>[^<]{2,50}<\/a>$/i.test(trimmed) && plain.length <= 50) {
        return true;
    }
    if (/^https?:\/\/(?:forms\.gle|docs\.google\.com\/forms|drive\.google\.com)\S*$/i.test(plain)) {
        return true;
    }
    return false;
}

function isSubheadingLine(line: string, hasFollowingLines: boolean): boolean {
    if (!hasFollowingLines) return false;
    const plain = stripAllHtml(line).replace(DECORATOR_LEADING_RE, "").trim();
    if (!plain || plain.length > 65 || /https?:\/\//i.test(plain)) return false;
    return /[:?]$/.test(plain) && !isKeyValueShortLine(line);
}

function formatServiceItemHtml(line: string): string {
    const safe = escapeTextPreservingInlineTags(line.trim());
    // Limpa marcador de lista puro (-, *, •) para não duplicar marcador no card de serviço
    const cleaned = safe.replace(/^(?:•|-|\*)\s+/, "");
    // Destaca rótulo curto "Chave: Valor" (ignorando emojis iniciais) quando não há "http:" / "https:"
    const match = cleaned.match(
        new RegExp(
            "^((?:[\\p{Extended_Pictographic}\\uFE0F\\u200D]+\\s*)?)([A-Za-zÀ-ÖØ-öø-ÿ0-9][A-Za-zÀ-ÖØ-öø-ÿ0-9\\s/]{1,30}):\\s+(.+)$",
            "u"
        )
    );
    if (match && !/^https?$/i.test(match[2].trim())) {
        const prefixEmoji = match[1] ? `${match[1].trim()} ` : "";
        return `<li>${prefixEmoji}<strong>${match[2].trim()}:</strong> ${match[3]}</li>`;
    }
    return `<li>${cleaned}</li>`;
}

function formatActionBoxHtml(line: string): string {
    const safe = applyAutoLinksSafely(escapeTextPreservingInlineTags(line.trim()));
    const match = safe.match(/^([^:<]{2,45}):\s*(<a\b[\s\S]*?<\/a>)$/i);
    if (match) {
        const label = match[1].replace(DECORATOR_LEADING_RE, "").trim();
        const anchor = match[2].replace(/<a\b/i, '<a class="noticia-cta-link"');
        return `<div class="noticia-cta-box"><span class="noticia-cta-label">${label}:</span> ${anchor}</div>`;
    }
    const styledAnchor = safe.replace(/<a\b/i, '<a class="noticia-cta-link"');
    return `<div class="noticia-cta-box">${styledAnchor}</div>`;
}

function formatPlainTextBlocks(rawContent: string, titulo: string): string[] {
    const blocks = rawContent
        .replace(/\r\n/g, "\n")
        .split(/\n\s*\n+/)
        .map((b) => b.trim())
        .filter(Boolean);

    const outputHtmlBlocks: string[] = [];
    const normTitulo = normalizeForComparison(titulo);

    blocks.forEach((rawBlock, blockIndex) => {
        let lines = rawBlock
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
            .filter((l) => {
                // Remove linhas que contêm exclusivamente hashtags
                const withoutTags = l.replace(HASHTAG_TOKEN_RE, "").replace(ALL_EMOJI_RE, "").trim();
                return withoutTags.length > 0;
            })
            .map((l) => stripTrailingHashtagCluster(l))
            .filter(Boolean);

        if (lines.length === 0) return;

        // Remove prefixo redundante "Secretaria Municipal de ... | " na primeira linha
        if (blockIndex === 0) {
            const pipeMatch = lines[0].match(/^Secretaria\s+[^|]{3,80}\|\s*(.*)$/i);
            if (pipeMatch) {
                const rest = pipeMatch[1].trim();
                if (!rest || (normTitulo && normalizeForComparison(rest) === normTitulo)) {
                    lines.shift();
                } else {
                    lines[0] = rest;
                }
            }
        }

        if (lines.length === 0) return;

        // Se o 1º bloco é apenas um slogan/chamada repetindo o título (ex: "🚴‍♂️ VEM AÍ O PEDAL DE EMANCIPAÇÃO!")
        if (blockIndex === 0 && lines.length === 1 && blocks.length > 1) {
            const normLine = normalizeForComparison(lines[0]);
            const strippedLine = lines[0].replace(DECORATOR_LEADING_RE, "").trim();
            const isUpperBanner =
                strippedLine.length <= 75 &&
                strippedLine === strippedLine.toUpperCase() &&
                normTitulo &&
                (normLine.includes(normTitulo) || normTitulo.includes(normLine));
            if (isUpperBanner || (normTitulo && normLine === normTitulo)) {
                return;
            }
        }

        // Agrupa linhas do bloco por papel editorial (parágrafo, lista de serviço, subtítulo, CTA)
        let i = 0;
        while (i < lines.length) {
            const current = lines[i];

            if (isActionLinkLine(current)) {
                outputHtmlBlocks.push(formatActionBoxHtml(current));
                i++;
                continue;
            }

            if (isSubheadingLine(current, i < lines.length - 1)) {
                const headingText = escapeTextPreservingInlineTags(
                    current.replace(DECORATOR_LEADING_RE, "").replace(/[:]+$/, "").trim()
                );
                outputHtmlBlocks.push(`<h3>${headingText}</h3>`);
                i++;
                continue;
            }

            const startsServiceList =
                isServiceLine(current) ||
                (isKeyValueShortLine(current) &&
                    i + 1 < lines.length &&
                    (isServiceLine(lines[i + 1]) || isKeyValueShortLine(lines[i + 1])));

            if (startsServiceList) {
                const listItems: string[] = [];
                while (
                    i < lines.length &&
                    !isActionLinkLine(lines[i]) &&
                    (isServiceLine(lines[i]) || isKeyValueShortLine(lines[i]))
                ) {
                    listItems.push(formatServiceItemHtml(lines[i]));
                    i++;
                }
                if (listItems.length > 0) {
                    outputHtmlBlocks.push(
                        `<ul class="noticia-lista-servico">${listItems.join("")}</ul>`
                    );
                }
                continue;
            }

            // Parágrafo normal: agrupa linhas textuais contíguas que não iniciam lista/CTA
            const paraLines: string[] = [];
            while (
                i < lines.length &&
                !isActionLinkLine(lines[i]) &&
                !isServiceLine(lines[i]) &&
                !isSubheadingLine(lines[i], i < lines.length - 1)
            ) {
                paraLines.push(escapeTextPreservingInlineTags(lines[i]));
                i++;
            }
            if (paraLines.length > 0) {
                outputHtmlBlocks.push(`<p>${paraLines.join("<br />")}</p>`);
            }
        }
    });

    return outputHtmlBlocks;
}

function cleanExistingHtmlBlocks(html: string): string {
    let out = html
        // Remove parágrafos vazios comuns do WordPress/Quill
        .replace(/<p[^>]*>\s*(?:&nbsp;|\u00a0|<br\s*\/?>)*\s*<\/p>/gi, "")
        // Remove parágrafos que possuem apenas hashtags
        .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (full, inner) => {
            const plain = stripAllHtml(inner);
            const withoutTags = plain.replace(HASHTAG_TOKEN_RE, "").replace(ALL_EMOJI_RE, "").trim();
            if (!withoutTags && plain.includes("#")) {
                return "";
            }
            const cleanedInner = stripTrailingHashtagCluster(inner);
            return cleanedInner ? `<p>${cleanedInner}</p>` : "";
        });

    // Converte \n soltos fora de blocos em quebras limpas quando um bloco único foi salvo sem múltiplos <p>
    return out.trim();
}

/**
 * Higieniza e resume o texto de abertura (lead) da notícia para cards e caixa de destaque.
 */
export function cleanResumoEditorial(
    resumo: string | null | undefined,
    titulo?: string | null,
    maxLength: number = 220
): string | null {
    if (!resumo) return null;

    let text = decodeBasicEntities(resumo.replace(/<[^>]*>/g, " "))
        .replace(/\r\n/g, "\n")
        .trim();

    // Remove prefixo redundante de secretaria antes de "|"
    text = text.replace(/^Secretaria\s+[^|\n]{3,80}\|\s*/i, "").trim();

    // Se houver marcação de itens de serviço/programação após a primeira frase (ex: "📅 ..."), corta antes deles
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    const introLines: string[] = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (i > 0 && (SERVICE_LINE_START_RE.test(line) || isActionLinkLine(line))) {
            break;
        }
        // Corta também se a linha tiver bloco de data/horário após emoji no meio da frase
        const serviceSplit = line.split(new RegExp("\\s+(?:📅|🗓️?|☕|🚴|📍|📌|⏰|▶️)\\s+", "u"));
        if (serviceSplit.length > 1 && serviceSplit[0].trim().length >= 30) {
            introLines.push(serviceSplit[0].trim());
            break;
        }
        introLines.push(line);
    }

    text = introLines
        .join(" ")
        .replace(HASHTAG_TOKEN_RE, "")
        .replace(DECORATOR_LEADING_RE, "")
        .replace(DECORATOR_TRAILING_RE, "")
        .replace(/\s+/g, " ")
        .trim();

    if (!text) return null;

    if (titulo && normalizeForComparison(text) === normalizeForComparison(titulo)) {
        return null;
    }

    if (text.length <= maxLength) {
        return text;
    }

    // Tenta encerrar no último fim de frase dentro do limite
    const slice = text.slice(0, maxLength);
    const lastSentenceEnd = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
    if (lastSentenceEnd > maxLength * 0.45) {
        return slice.slice(0, lastSentenceEnd + 1).trim();
    }

    const lastSpace = slice.lastIndexOf(" ");
    const trimmed = (lastSpace > maxLength * 0.5 ? slice.slice(0, lastSpace) : slice).replace(/[.,;:\-–—\s]+$/, "");
    return `${trimmed}…`;
}

/**
 * Formata e organiza completamente uma notícia para exibição pública:
 * - Limpa e limita o resumo (lead)
 * - Estrutura parágrafos, listas de serviço/programação e botões de link
 * - Converte URLs, e-mails e @perfis em links clicáveis sem quebrar HTML existente
 * - Extrai #hashtags para badges estruturados no rodapé
 */
export function formatNoticiaEditorial(input: NoticiaFormatInput): NoticiaFormatResult {
    const titulo = (input.titulo || "").trim();
    const rawConteudo = (input.conteudo || "").trim();

    const sanitized = repairLinksAndInlineTags(sanitizeRawHtml(rawConteudo));
    const resumoLimpo = cleanResumoEditorial(input.resumo, titulo, 220);

    // Extrai e consolida hashtags de tags salvas + corpo + resumo
    const tags = mergeTags([
        parseTagsInput(input.tags),
        extractHashtags(sanitized),
        extractHashtags(input.resumo || ""),
    ]);

    let conteudoHtml = "";

    if (BLOCK_HTML_RE.test(sanitized)) {
        conteudoHtml = applyAutoLinksSafely(cleanExistingHtmlBlocks(sanitized));
    } else {
        const blocks = formatPlainTextBlocks(sanitized, titulo);

        // Evita duplicar exatamente a mesma frase do lead (resumoLimpo) como 1º parágrafo isolado
        if (resumoLimpo && blocks.length > 1 && blocks[0].startsWith("<p>")) {
            const normFirst = normalizeForComparison(blocks[0]);
            const normResumo = normalizeForComparison(resumoLimpo);
            if (normFirst && normFirst === normResumo) {
                blocks.shift();
            }
        }

        conteudoHtml = applyAutoLinksSafely(blocks.join("\n"));
    }

    return {
        resumoLimpo,
        conteudoHtml,
        tags,
    };
}
