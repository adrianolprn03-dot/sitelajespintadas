export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";

const FETCH_TIMEOUT_MS = 45_000;

const CLEAN_FETCH_HEADERS: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (compatible; PortalLajesPintadas/1.0)",
    Accept: "application/pdf,image/*,*/*;q=0.8",
};

function safeDecodeURIComponent(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

function encodePathSegments(relPath: string): string {
    return relPath
        .split("/")
        .filter(Boolean)
        .map((seg) => encodeURIComponent(seg))
        .join("/");
}

/**
 * Resolve a origem pública real atrás de proxies reversos (Easypanel/Traefik/Nginx/Vercel),
 * evitando redirecionar o navegador para endereços internos do container como 0.0.0.0:3000.
 */
function resolvePublicOrigin(req: NextRequest): string {
    const reqUrl = new URL(req.url);
    const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    const rawHost = (
        req.headers.get("x-forwarded-host") ||
        req.headers.get("host") ||
        ""
    )
        .split(",")[0]
        .trim();

    const isInternalBindHost =
        !rawHost ||
        rawHost.startsWith("0.0.0.0") ||
        rawHost.startsWith("127.0.0.1") ||
        rawHost.startsWith("[::]");

    if (!isInternalBindHost) {
        const isLocalhost = rawHost.startsWith("localhost");
        const proto =
            forwardedProto === "http" || forwardedProto === "https"
                ? forwardedProto
                : isLocalhost
                ? "http"
                : "https";
        return `${proto}://${rawHost}`;
    }

    const envBase = (process.env.NEXT_PUBLIC_BASE_URL || process.env.NEXTAUTH_URL || "").trim();
    if (
        envBase &&
        !envBase.includes("0.0.0.0") &&
        !envBase.includes("127.0.0.1") &&
        !envBase.includes("localhost")
    ) {
        return envBase.replace(/\/$/, "");
    }

    return reqUrl.origin;
}

function extractGoogleDrivePreviewUrl(parsedUrl: URL): string | null {
    const host = parsedUrl.hostname.toLowerCase();
    if (host !== "drive.google.com" && host !== "docs.google.com") return null;

    const fileMatch = parsedUrl.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch?.[1]) {
        return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
    }
    const idParam = parsedUrl.searchParams.get("id");
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) {
        return `https://drive.google.com/file/d/${idParam}/preview`;
    }
    return null;
}

function guessMimeFromPath(filePath: string, buffer: Buffer): string {
    const lower = filePath.toLowerCase();
    if (lower.endsWith(".pdf")) return "application/pdf";
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
    if (lower.endsWith(".webp")) return "image/webp";
    if (lower.endsWith(".gif")) return "image/gif";
    if (buffer.byteLength >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
        return "application/pdf";
    }
    return "application/pdf";
}

/**
 * Tenta servir um arquivo estático diretamente de `public/` no disco local
 * (evita redirecionamentos e self-fetch em containers Docker standalone).
 */
async function tryServeFromPublicDir(publicRelPath: string): Promise<NextResponse | null> {
    const publicRoot = path.resolve(process.cwd(), "public");
    const candidates = Array.from(
        new Set([
            publicRelPath,
            publicRelPath.normalize("NFC"),
            publicRelPath.normalize("NFD"),
        ])
    );

    for (const candidate of candidates) {
        const safeRel = candidate.replace(/^[/\\]+/, "");
        const resolvedPath = path.resolve(publicRoot, safeRel);
        if (!resolvedPath.startsWith(publicRoot + path.sep)) {
            continue;
        }
        try {
            const stat = await fs.stat(resolvedPath);
            if (!stat.isFile()) continue;

            const fileBuffer = await fs.readFile(resolvedPath);
            const contentType = guessMimeFromPath(resolvedPath, fileBuffer);

            return new NextResponse(new Uint8Array(fileBuffer), {
                status: 200,
                headers: {
                    "Content-Type": contentType,
                    "Content-Length": String(fileBuffer.byteLength),
                    "Content-Disposition": "inline",
                    "X-Content-Type-Options": "nosniff",
                    "Cache-Control": "public, max-age=86400",
                },
            });
        } catch {
            // Arquivo não encontrado nessa variante; tenta a próxima
        }
    }

    return null;
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const url = searchParams.get("url")?.trim();

    if (!url) {
        return NextResponse.json({ error: "URL não fornecida" }, { status: 400 });
    }

    // Suporte para arquivos salvos em formato Base64 (data:application/pdf;base64,...)
    if (url.startsWith("data:")) {
        try {
            const commaIdx = url.indexOf(",");
            const header = commaIdx >= 0 ? url.slice(0, commaIdx) : "";
            const base64Data = commaIdx >= 0 ? url.slice(commaIdx + 1) : "";
            if (!base64Data) {
                return NextResponse.json({ error: "Dados do arquivo corrompidos" }, { status: 400 });
            }
            const contentType = header.split(";")[0].split(":")[1] || "application/pdf";
            const buffer = Buffer.from(base64Data, "base64");
            return new NextResponse(new Uint8Array(buffer), {
                status: 200,
                headers: {
                    "Content-Type": contentType,
                    "Content-Length": String(buffer.byteLength),
                    "Content-Disposition": "inline",
                    "X-Content-Type-Options": "nosniff",
                    "Cache-Control": "public, max-age=86400",
                },
            });
        } catch {
            return NextResponse.json({ error: "Erro ao decodificar arquivo base64" }, { status: 500 });
        }
    }

    const requestUrl = new URL(req.url);
    const publicOrigin = resolvePublicOrigin(req);

    // Validar formato básico da URL (resolvendo URLs relativas com a origem pública)
    let parsedUrl: URL;
    try {
        parsedUrl = new URL(url, publicOrigin);
    } catch {
        return NextResponse.json({ error: "URL inválida" }, { status: 400 });
    }

    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        return NextResponse.json({ error: "Protocolo não permitido" }, { status: 403 });
    }

    // Links do Google Drive redirecionam para o preview seguro
    const drivePreview = extractGoogleDrivePreviewUrl(parsedUrl);
    if (drivePreview) {
        return NextResponse.redirect(drivePreview);
    }

    const decodedPath = safeDecodeURIComponent(parsedUrl.pathname);
    const hostLower = parsedUrl.hostname.toLowerCase();
    const isOwnPortalHost =
        parsedUrl.origin === publicOrigin ||
        parsedUrl.origin === requestUrl.origin ||
        hostLower === "lajespintadas.rn.gov.br" ||
        hostLower.endsWith(".lajespintadas.rn.gov.br");

    // 1. Arquivos legados do WordPress (/wp-content/uploads/...) mapeados para public/legacy-uploads/...
    if (isOwnPortalHost && decodedPath.includes("wp-content/uploads/")) {
        const relativePath = decodedPath.substring(
            decodedPath.indexOf("wp-content/uploads/") + "wp-content/uploads/".length
        );
        const publicRelPath = `legacy-uploads/${relativePath}`;

        const localResponse = await tryServeFromPublicDir(publicRelPath);
        if (localResponse) return localResponse;

        const fallbackStaticUrl = new URL(
            `/legacy-uploads/${encodePathSegments(relativePath)}`,
            publicOrigin
        );
        return NextResponse.redirect(fallbackStaticUrl.toString());
    }

    // 2. Arquivos estáticos locais (/legacy-uploads/..., /uploads/..., /docs/...) na mesma origem
    if (
        isOwnPortalHost &&
        (decodedPath.startsWith("/legacy-uploads/") ||
            decodedPath.startsWith("/uploads/") ||
            decodedPath.startsWith("/docs/"))
    ) {
        const publicRelPath = decodedPath.replace(/^\/+/, "");
        const localResponse = await tryServeFromPublicDir(publicRelPath);
        if (localResponse) return localResponse;

        const fallbackStaticUrl = new URL(
            `/${encodePathSegments(publicRelPath)}`,
            publicOrigin
        );
        return NextResponse.redirect(fallbackStaticUrl.toString());
    }

    // 3. Qualquer outra rota na mesma origem redireciona usando publicOrigin (nunca 0.0.0.0:3000)
    if (parsedUrl.origin === publicOrigin || parsedUrl.origin === requestUrl.origin) {
        const safeSameOriginUrl = new URL(
            parsedUrl.pathname + parsedUrl.search,
            publicOrigin
        );
        return NextResponse.redirect(safeSameOriginUrl.toString());
    }

    // 4. Arquivos externos (Cloudflare R2, TopSolutions, FEMURN, PNCP, Vercel Blob, etc.)
    try {
        const response = await fetch(parsedUrl.toString(), {
            headers: CLEAN_FETCH_HEADERS,
            redirect: "follow",
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });

        if (!response.ok) {
            return NextResponse.json(
                { error: "Arquivo não encontrado ou inacessível" },
                { status: response.status }
            );
        }

        const rawContentType = response.headers.get("content-type")?.toLowerCase() || "";
        const mimeOnly = rawContentType.split(";")[0].trim();
        const isPdf = mimeOnly === "application/pdf";
        const isImage = mimeOnly.startsWith("image/");
        const isOctetStream =
            mimeOnly === "application/octet-stream" ||
            mimeOnly === "binary/octet-stream" ||
            mimeOnly === "application/force-download" ||
            mimeOnly === "application/download";

        const upstreamLength = Number(response.headers.get("content-length") || "0");
        const upstreamDisposition = (response.headers.get("content-disposition") || "").toLowerCase();

        // Na Vercel Serverless (limite de 4.5MB por resposta), redireciona PDFs grandes já públicos e inline
        if (
            process.env.VERCEL === "1" &&
            upstreamLength > 4_000_000 &&
            isPdf &&
            !upstreamDisposition.includes("attachment")
        ) {
            return NextResponse.redirect(parsedUrl.toString());
        }

        if (!response.body) {
            return NextResponse.json(
                { error: "Resposta vazia do servidor de origem" },
                { status: 502 }
            );
        }

        // Lê apenas o primeiro chunk para inspecionar magic bytes (%PDF-) sem carregar arquivos grandes inteiros em RAM
        const reader = response.body.getReader();
        const firstRead = await reader.read();
        const firstChunk = firstRead.value;
        const startsWithPdfMagic =
            Boolean(firstChunk && firstChunk.byteLength >= 5) &&
            Buffer.from(firstChunk!.subarray(0, 5)).toString("ascii") === "%PDF-";

        if (!isPdf && !isImage && !isOctetStream && !startsWithPdfMagic) {
            await reader.cancel().catch(() => {});
            console.warn(
                `[PDF Proxy] Tipo de conteúdo alternativo (${rawContentType}) para ${parsedUrl.toString()}. Redirecionando.`
            );
            return NextResponse.redirect(parsedUrl.toString());
        }

        const outContentType =
            isPdf || startsWithPdfMagic
                ? "application/pdf"
                : isImage
                ? mimeOnly
                : "application/pdf";

        const stream = new ReadableStream<Uint8Array>({
            start(controller) {
                if (firstChunk && firstChunk.byteLength > 0) {
                    controller.enqueue(firstChunk);
                }
                if (firstRead.done) {
                    controller.close();
                }
            },
            async pull(controller) {
                try {
                    const { done, value } = await reader.read();
                    if (done) {
                        controller.close();
                        return;
                    }
                    if (value) controller.enqueue(value);
                } catch (err) {
                    controller.error(err);
                }
            },
            cancel() {
                reader.cancel().catch(() => {});
            },
        });

        const outHeaders: Record<string, string> = {
            "Content-Type": outContentType,
            "Content-Disposition": "inline",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
        };
        if (upstreamLength > 0) {
            outHeaders["Content-Length"] = String(upstreamLength);
        }

        return new NextResponse(stream, {
            status: 200,
            headers: outHeaders,
        });
    } catch (error) {
        console.error("Erro ao fazer proxy do PDF:", error);
        return NextResponse.json({ error: "Erro ao carregar arquivo" }, { status: 502 });
    }
}
