"use client";

import { useState, useEffect, useMemo } from "react";
import { FaFilePdf, FaDownload, FaTimes, FaExclamationTriangle } from "react-icons/fa";
import { motion } from "framer-motion";

interface PDFViewerProps {
    url: string;
    titulo: string;
    onClose: () => void;
}

function safeDecode(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

function encodeSegments(relPath: string): string {
    return relPath
        .split("/")
        .filter(Boolean)
        .map((seg) => encodeURIComponent(seg))
        .join("/");
}

function extractDriveId(rawUrl: string): string | null {
    if (!rawUrl.includes("drive.google.com") && !rawUrl.includes("docs.google.com")) {
        return null;
    }
    const fileMatch = rawUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idMatch = rawUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    return fileMatch?.[1] || idMatch?.[1] || null;
}

function resolveDocumentUrls(rawUrl: string, currentOrigin: string): {
    viewerTarget: string;
    downloadTarget: string;
    isInvalid: boolean;
} {
    const trimmed = (rawUrl || "").trim();
    if (!trimmed) {
        return { viewerTarget: "", downloadTarget: "", isInvalid: true };
    }

    if (trimmed.startsWith("data:")) {
        return { viewerTarget: trimmed, downloadTarget: trimmed, isInvalid: false };
    }

    const driveId = extractDriveId(trimmed);
    if (driveId) {
        return {
            viewerTarget: `https://drive.google.com/file/d/${driveId}/preview`,
            downloadTarget: `https://drive.google.com/uc?export=download&id=${driveId}`,
            isInvalid: false,
        };
    }

    let parsed: URL;
    try {
        parsed = new URL(trimmed, currentOrigin || "https://lajespintadas.rn.gov.br");
    } catch {
        return { viewerTarget: "", downloadTarget: trimmed, isInvalid: true };
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { viewerTarget: "", downloadTarget: trimmed, isInvalid: true };
    }

    const decodedPath = safeDecode(parsed.pathname);
    const hostLower = parsed.hostname.toLowerCase();
    const isSameOrigin = Boolean(currentOrigin) && parsed.origin === currentOrigin;
    const isLajesHost =
        hostLower === "lajespintadas.rn.gov.br" ||
        hostLower.endsWith(".lajespintadas.rn.gov.br");

    // 1. Arquivos legados do WordPress (/wp-content/uploads/...) servidos diretamente de /legacy-uploads/...
    if ((isSameOrigin || isLajesHost) && decodedPath.includes("wp-content/uploads/")) {
        const rel = decodedPath.substring(
            decodedPath.indexOf("wp-content/uploads/") + "wp-content/uploads/".length
        );
        const directPath = `/legacy-uploads/${encodeSegments(rel)}`;
        return {
            viewerTarget: directPath,
            downloadTarget: directPath,
            isInvalid: false,
        };
    }

    // 2. Arquivos estáticos em /legacy-uploads/...
    if ((isSameOrigin || isLajesHost) && decodedPath.startsWith("/legacy-uploads/")) {
        const rel = decodedPath.slice("/legacy-uploads/".length);
        const directPath = `/legacy-uploads/${encodeSegments(rel)}`;
        return {
            viewerTarget: directPath,
            downloadTarget: directPath,
            isInvalid: false,
        };
    }

    // 3. Arquivos estáticos na mesma origem (/uploads/..., /docs/...)
    if (
        isSameOrigin &&
        (decodedPath.startsWith("/uploads/") || decodedPath.startsWith("/docs/"))
    ) {
        const directPath = `/${encodeSegments(decodedPath)}`;
        return {
            viewerTarget: directPath,
            downloadTarget: directPath,
            isInvalid: false,
        };
    }

    // 4. Arquivos externos (Cloudflare R2, TopSolutions, FEMURN, PNCP, etc.) via proxy inline
    const fullExternalUrl = parsed.toString();
    return {
        viewerTarget: `/api/pdf-proxy?url=${encodeURIComponent(fullExternalUrl)}`,
        downloadTarget: fullExternalUrl,
        isInvalid: false,
    };
}

export default function PDFViewer({ url, titulo, onClose }: PDFViewerProps) {
    const [viewerUrl, setViewerUrl] = useState<string>("");
    const [isInvalidUrl, setIsInvalidUrl] = useState<boolean>(false);

    const downloadHref = useMemo(() => {
        if (url.startsWith("data:")) return viewerUrl;
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        return resolveDocumentUrls(url, origin).downloadTarget || url;
    }, [url, viewerUrl]);

    useEffect(() => {
        let objectUrl = "";
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const resolved = resolveDocumentUrls(url, origin);

        setIsInvalidUrl(resolved.isInvalid);
        if (resolved.isInvalid) {
            setViewerUrl("");
            return;
        }

        if (resolved.viewerTarget.startsWith("data:")) {
            fetch(resolved.viewerTarget)
                .then((res) => res.blob())
                .then((blob) => {
                    objectUrl = URL.createObjectURL(blob);
                    setViewerUrl(objectUrl);
                })
                .catch((error) => {
                    console.error("Erro ao converter data URI para Blob:", error);
                    try {
                        const parts = resolved.viewerTarget.split(",");
                        const base64Clean = parts[1].replace(/\s/g, "");
                        const byteString = atob(base64Clean);
                        const mimeString = parts[0].match(/:(.*?);/)?.[1] || "application/pdf";

                        const ab = new ArrayBuffer(byteString.length);
                        const ia = new Uint8Array(ab);
                        for (let i = 0; i < byteString.length; i++) {
                            ia[i] = byteString.charCodeAt(i);
                        }

                        const blob = new Blob([ab], { type: mimeString });
                        objectUrl = URL.createObjectURL(blob);
                        setViewerUrl(objectUrl);
                    } catch (fallbackError) {
                        console.error("Erro no fallback do atob:", fallbackError);
                        setViewerUrl(resolved.viewerTarget);
                    }
                });
        } else {
            setViewerUrl(resolved.viewerTarget);
        }

        return () => {
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [url]);

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", handler);
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", handler);
            document.body.style.overflow = "";
        };
    }, [onClose]);

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[40] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 md:p-8 pt-24 md:pt-32"
            onClick={onClose}
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
                className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-full flex flex-col overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Barra superior */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/80">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 bg-red-100 text-red-500 rounded-xl flex items-center justify-center shrink-0">
                            <FaFilePdf size={16} />
                        </div>
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-800 truncate">{titulo}</h3>
                            <p className="text-[11px] text-slate-400">Visualizador de Documento</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {!isInvalidUrl && (
                            <a
                                href={downloadHref}
                                download={url.startsWith("data:") ? `${titulo}.pdf` : undefined}
                                target={url.startsWith("data:") ? undefined : "_blank"}
                                rel={url.startsWith("data:") ? undefined : "noopener noreferrer"}
                                className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white rounded-xl text-xs font-bold hover:bg-primary-700 transition-colors shadow-lg shadow-primary-600/20"
                            >
                                <FaDownload size={12} />
                                <span className="hidden sm:inline">Baixar PDF</span>
                            </a>
                        )}
                        <button
                            onClick={onClose}
                            className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-red-100 hover:text-red-500 transition-colors"
                        >
                            <FaTimes size={14} />
                        </button>
                    </div>
                </div>

                {/* Área do documento */}
                <div className="flex-1 relative bg-slate-200">
                    {isInvalidUrl ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-slate-50">
                            <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mb-3">
                                <FaExclamationTriangle size={20} />
                            </div>
                            <p className="text-sm font-bold text-slate-800 mb-1">
                                Documento indisponível para visualização
                            </p>
                            <p className="text-xs text-slate-500 max-w-md">
                                O endereço do arquivo cadastrado para este registro está incompleto ou inválido.
                            </p>
                        </div>
                    ) : viewerUrl ? (
                        <iframe
                            src={viewerUrl}
                            className="absolute inset-0 w-full h-full border-0"
                            title={titulo}
                            allowFullScreen
                        />
                    ) : null}
                </div>
            </motion.div>
        </motion.div>
    );
}
