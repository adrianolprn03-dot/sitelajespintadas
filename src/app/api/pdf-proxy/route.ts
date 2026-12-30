export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";

const FETCH_TIMEOUT_MS = 20_000;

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
            return new NextResponse(buffer, {
                status: 200,
                headers: {
                    "Content-Type": contentType,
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
    const origin = requestUrl.origin;

    // Validar formato básico da URL (resolvendo URLs relativas com o origin do site)
    let parsedUrl: URL;
    try {
        parsedUrl = new URL(url, origin);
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

    // 1. Arquivos legados do WordPress (/wp-content/uploads/...) são servidos estaticamente em /legacy-uploads/...
    if (decodedPath.includes("wp-content/uploads/")) {
        const relativePath = decodedPath.substring(
            decodedPath.indexOf("wp-content/uploads/") + "wp-content/uploads/".length
        );
        const encodedSegments = relativePath
            .split("/")
            .filter(Boolean)
            .map((seg) => encodeURIComponent(seg))
            .join("/");
        const localTargetUrl = new URL(`/legacy-uploads/${encodedSegments}`, origin);

        // Redireciona diretamente para o arquivo estático na CDN/mesma origem (evita self-fetch e limite de 4.5MB)
        if (
            parsedUrl.origin === origin ||
            parsedUrl.hostname.toLowerCase().endsWith("lajespintadas.rn.gov.br")
        ) {
            return NextResponse.redirect(localTargetUrl.toString());
        }
    }

    // 2. Qualquer arquivo na mesma origem (ex: /legacy-uploads/..., /uploads/..., /api/...) redireciona direto
    if (parsedUrl.origin === origin) {
        return NextResponse.redirect(parsedUrl.toString());
    }

    // 3. Arquivos externos (Cloudflare R2, Vercel Blob, FEMURN, PNCP, etc.): busca com headers limpos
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
            mimeOnly === "application/force-download" ||
            mimeOnly === "application/download";

        const buffer = await response.arrayBuffer();
        const startsWithPdfMagic =
            buffer.byteLength >= 5 &&
            Buffer.from(buffer.slice(0, 5)).toString("ascii") === "%PDF-";

        if (!isPdf && !isImage && !isOctetStream && !startsWithPdfMagic) {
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

        return new NextResponse(buffer, {
            status: 200,
            headers: {
                "Content-Type": outContentType,
                "Content-Disposition": "inline",
                "X-Content-Type-Options": "nosniff",
                "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
            },
        });
    } catch (error) {
        console.error("Erro ao fazer proxy do PDF:", error);
        return NextResponse.json({ error: "Erro ao carregar arquivo" }, { status: 502 });
    }
}
