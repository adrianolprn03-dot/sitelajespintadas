export interface DivergenciaExercicioDeclaracao {
    divergente: boolean;
    anosMencionadosNoTexto: number[];
    mensagem: string | null;
}

const REGEX_CONTEXTO_EXERCICIO: RegExp[] = [
    /\bexerc[íi]cio(?:s)?(?:\s+financeiro(?:s)?)?(?:\s+de)?\s+((?:20\d{2})(?:\s*(?:,|e|a|à|até|\/|-)\s*20\d{2})*)/gi,
    /\bno\s+ano\s+(?:de\s+)?(20\d{2})\b/gi,
    /\breferente(?:s)?\s+a(?:o|os)?\s+(?:exerc[íi]cio(?:s)?\s+de\s+)?((?:20\d{2})(?:\s*(?:,|e|a|à|até|\/|-)\s*20\d{2})*)/gi,
    /\bper[íi]odo\s+de\s+(?:\d{2}\/\d{2}\/)?(20\d{2})\s*(?:a|à|até|-)\s*(?:\d{2}\/\d{2}\/)?(20\d{2})\b/gi,
];

function extrairAnosIntervalo(trecho: string): number[] {
    const anos: number[] = [];
    const faixaMatch = trecho.match(/^\s*(20\d{2})\s*(?:a|à|até|-)\s*(20\d{2})\s*$/i);
    if (faixaMatch) {
        const inicio = parseInt(faixaMatch[1], 10);
        const fim = parseInt(faixaMatch[2], 10);
        if (!Number.isNaN(inicio) && !Number.isNaN(fim) && fim >= inicio && fim - inicio <= 15) {
            for (let a = inicio; a <= fim; a++) {
                anos.push(a);
            }
            return anos;
        }
    }

    const matches = trecho.match(/20\d{2}/g) || [];
    for (const m of matches) {
        const ano = parseInt(m, 10);
        if (ano >= 2000 && ano <= 2099) {
            anos.push(ano);
        }
    }
    return anos;
}

/**
 * Verifica se o exercício cadastrado na declaração diverge dos anos de exercício
 * explicitamente citados no corpo oficial do documento, preservando intactos o
 * texto e o PDF assinado originais.
 */
export function detectarDivergenciaExercicioDeclaracao(declaracao: {
    exercicio: number;
    textoDeclaracao: string;
}): DivergenciaExercicioDeclaracao {
    const exercicio = Number(declaracao.exercicio);
    const texto = String(declaracao.textoDeclaracao || "");

    if (!texto.trim() || Number.isNaN(exercicio)) {
        return {
            divergente: false,
            anosMencionadosNoTexto: [],
            mensagem: null,
        };
    }

    const conjunto = new Set<number>();

    for (const regex of REGEX_CONTEXTO_EXERCICIO) {
        regex.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(texto)) !== null) {
            for (let i = 1; i < match.length; i++) {
                if (!match[i]) continue;
                for (const ano of extrairAnosIntervalo(match[i])) {
                    conjunto.add(ano);
                }
            }
        }
    }

    const anosMencionadosNoTexto = Array.from(conjunto).sort((a, b) => a - b);

    if (anosMencionadosNoTexto.length === 0 || anosMencionadosNoTexto.includes(exercicio)) {
        return {
            divergente: false,
            anosMencionadosNoTexto,
            mensagem: null,
        };
    }

    const anosFormatados = anosMencionadosNoTexto.join(", ");
    return {
        divergente: true,
        anosMencionadosNoTexto,
        mensagem: `Divergência identificada no cadastro: o registro está vinculado ao exercício ${exercicio}, mas o texto oficial menciona ${anosFormatados}. O texto e o documento originais foram preservados; recomenda-se revisão no cadastro administrativo.`,
    };
}
