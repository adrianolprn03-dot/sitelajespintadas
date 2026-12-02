import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { PNCP_ORGAO_PADRAO, PNCP_MODALIDADES, pertenceAoOrgaoAutorizado } from "../src/lib/pncp-config";
import { mapModalidadePncp, mesmoObjetoContratacao, upsertContratacaoPncp } from "../src/lib/pncp-sync";
import { pncpFetchJson } from "../src/lib/pncp-client";
import { prisma } from "../src/lib/prisma";
import { NextRequest } from "next/server";
import { GET as listarLicitacoes } from "../src/app/api/licitacoes/route";
import { GET as listarArquivos } from "../src/app/api/integracao/pncp/arquivos/route";
import { POST as sincronizar } from "../src/app/api/integracao/pncp/sincronizar/route";

const workflow = JSON.parse(readFileSync("n8n/workflow-pncp-lajes-pintadas.json", "utf8"));
const orgao = { ...PNCP_ORGAO_PADRAO, unidadesJson: "[]" };

test("isola o CNPJ e o código IBGE e descobre unidades próprias", () => {
    assert.equal(orgao.cnpj, "08159394000137");
    assert.equal(orgao.codigoIbge, "2406809");
    assert.deepEqual(orgao.unidades, []);
    assert.equal(pertenceAoOrgaoAutorizado(orgao, { cnpjOrgao: "08080210000149" }), false);
    assert.equal(pertenceAoOrgaoAutorizado(orgao, { cnpjOrgao: orgao.cnpj, codigoIbge: "2406601" }), false);
    assert.equal(pertenceAoOrgaoAutorizado(orgao, { cnpjOrgao: orgao.cnpj, codigoIbge: orgao.codigoIbge, ufSigla: "RN" }), true);
    assert.equal(mapModalidadePncp(8), "dispensa");
    assert.equal(mapModalidadePncp(9), "inexigibilidade");
    assert.equal(new Set(PNCP_MODALIDADES.map((m) => m.id)).size, 13);
});

test("workflow encerra em exatamente 15 lotes e respeita conclusão antecipada", () => {
    const code = workflow.nodes.find((n: any) => n.name === "Avaliar Continuidade do Lote").parameters.jsCode;
    const avaliar = new Function("$input", "$runIndex", code);
    for (const terminaEm of [3, 15, 100]) {
        const tentativas: number[] = [];
        for (let run = 0; run < 20; run++) {
            const resposta = { execucaoId: `exec-${run}`, temMais: run + 1 < terminaEm };
            const out = avaliar({ first: () => ({ json: resposta }) }, run)[0].json;
            tentativas.push(out.tentativaLote);
            assert.equal(out.execucaoId, resposta.execucaoId);
            if (!out.deveContinuar) {
                assert.equal(out.motivoParada, terminaEm > 15 ? "limite_lotes_atingido" : "concluido");
                break;
            }
        }
        assert.deepEqual(tentativas, Array.from({ length: Math.min(terminaEm, 15) }, (_, i) => i + 1));
    }
    const agendamento = workflow.nodes.find((n: any) => n.type === "n8n-nodes-base.scheduleTrigger");
    assert.equal(agendamento.parameters.rule.interval[0].expression, "0 3 * * *");
    assert.equal(workflow.settings.timezone, "America/Sao_Paulo");
    for (const n of workflow.nodes.filter((n: any) => n.type === "n8n-nodes-base.httpRequest")) {
        assert.ok(n.parameters.url.includes("https://lajespintadas.rn.gov.br/"));
        if (n.parameters.method === "POST") assert.equal(n.parameters.options.timeout, 55000);
    }
    assert.equal(JSON.stringify(workflow).includes("$getWorkflowStaticData"), false);
});

test("números iguais com objetos distintos não mesclam documentos e itens", async () => {
    assert.equal(mesmoObjetoContratacao("Contratação de serviços artísticos para apresentação musical", "Contratação de serviços de folha de pagamento"), false);
    const texto = "Aquisição de materiais escolares para a rede municipal";
    assert.equal(mesmoObjetoContratacao(texto, texto.toUpperCase() + "."), true);
    const calls: string[] = [];
    const original = { findUnique: prisma.licitacao.findUnique, findMany: prisma.licitacao.findMany, update: prisma.licitacao.update, create: prisma.licitacao.create, correspondencia: prisma.pncpCorrespondencia.upsert };
    try {
        (prisma.licitacao as any).findUnique = async () => null;
        (prisma.licitacao as any).findMany = async () => [{ id: "historico", numero: "04/2026", modalidade: "inexigibilidade", objeto: "Contratação de serviços de folha de pagamento", codigoUnidade: null }];
        (prisma.licitacao as any).update = async () => { calls.push("update"); return { id: "historico" }; };
        (prisma.licitacao as any).create = async () => { calls.push("create"); return { id: "novo-pncp" }; };
        (prisma.pncpCorrespondencia as any).upsert = async () => { calls.push("revisao"); return {}; };
        const result = await upsertContratacaoPncp(orgao, { numeroControlePNCP: "08159394000137-1-000004/2026", orgaoEntidade: { cnpj: orgao.cnpj }, anoCompra: 2026, sequencialCompra: 4, numeroCompra: "04/2026", modalidadeId: 9, objetoCompra: "Contratação de serviços artísticos para apresentação musical" });
        assert.equal(result.licitacaoId, "novo-pncp");
        assert.deepEqual(calls, ["revisao", "create"]);
    } finally {
        Object.assign(prisma.licitacao, { findUnique: original.findUnique, findMany: original.findMany, update: original.update, create: original.create });
        prisma.pncpCorrespondencia.upsert = original.correspondencia;
    }
});

test("limita requisição lenta e Retry-After ao orçamento compartilhado", async () => {
    const original = globalThis.fetch;
    try {
        globalThis.fetch = async (_url, options) => new Promise((_resolve, reject) => {
            options?.signal?.addEventListener("abort", () => reject(new Error("timeout")), { once: true });
        });
        const start = Date.now();
        const slow = await pncpFetchJson("https://pncp.gov.br/teste", { deadlineMs: start + 650, timeoutMs: 38000 });
        assert.equal(slow.abortedByBudget, true);
        assert.ok(Date.now() - start < 2000);
        globalThis.fetch = async () => new Response(null, { status: 429, headers: { "Retry-After": "30" } });
        const limited = await pncpFetchJson("https://pncp.gov.br/teste", { deadlineMs: Date.now() + 1000 });
        assert.equal(limited.abortedByBudget, true);
        assert.equal(limited.status, 429);
    } finally { globalThis.fetch = original; }
});

test("API pública preserva filtros combinados, paginação e exportação completa", async () => {
    const original = { findMany: prisma.licitacao.findMany, findFirst: prisma.pncpSyncExecucao.findFirst };
    let filtro: any;
    const rows = [1, 2, 3].map((n) => ({ id: `lic-${n}`, numero: `${n}/2025`, ano: 2025, modalidade: "dispensa", objeto: `Objeto ${n}`, secretaria: "Prefeitura", nomeUnidade: "Compras", numeroControlePncp: `08159394000137-1-00000${n}/2025`, valor: 100, valorEstimado: 100, valorHomologado: null, criadoEm: new Date(), dataPublicacao: null, dataAbertura: null }));
    try {
        (prisma.licitacao as any).findMany = async (args: any) => {
            if (args.select?.ano) return [{ ano: 2025 }];
            if (args.select?.nomeUnidade) return [{ nomeUnidade: "Compras", secretaria: "Prefeitura" }];
            filtro = args.where;
            return rows;
        };
        (prisma.pncpSyncExecucao as any).findFirst = async () => null;
        const response = await listarLicitacoes(new NextRequest("https://lajespintadas.rn.gov.br/api/licitacoes?tipoContratacao=dispensa&ano=2025&origem=pncp&unidade=Compras&query=Objeto&limit=2&page=1"));
        const body = await response.json();
        assert.equal(response.status, 200);
        assert.equal(body.total, 3);
        assert.equal(body.items.length, 2);
        assert.equal(body.totalPaginas, 2);
        assert.equal(filtro.situacaoPublicacao, "publicado");
        assert.equal(filtro.modalidade, "dispensa");
        assert.equal(filtro.ano, 2025);
        assert.ok(filtro.OR.length > 0 && filtro.AND.length > 0);
        assert.deepEqual(filtro.numeroControlePncp, { not: null });
        const all = await listarLicitacoes(new NextRequest("https://lajespintadas.rn.gov.br/api/licitacoes?all=true"));
        assert.equal((await all.json()).items.length, 3);
        const csv = await listarLicitacoes(new NextRequest("https://lajespintadas.rn.gov.br/api/licitacoes?export=csv&all=true"));
        assert.ok(csv.headers.get("content-disposition")?.includes("lajes_pintadas"));
        assert.ok((await csv.text()).includes("Origem"));
    } finally {
        prisma.licitacao.findMany = original.findMany;
        prisma.pncpSyncExecucao.findFirst = original.findFirst;
    }
});

test("documentos rejeitam outro município e sincronização exige Bearer correto", async () => {
    const response = await listarArquivos(new NextRequest("https://lajespintadas.rn.gov.br/api/integracao/pncp/arquivos?numeroControlePncp=08080210000149-1-000013/2026"));
    assert.equal(response.status, 400);
    assert.equal((await response.json()).fonteConsultada, false);
    const original = process.env.PNCP_SYNC_TOKEN;
    process.env.PNCP_SYNC_TOKEN = "x".repeat(64);
    try {
        const denied = await sincronizar(new NextRequest("https://lajespintadas.rn.gov.br/api/integracao/pncp/sincronizar", { method: "POST", headers: { Authorization: "Bearer invalido" } }));
        assert.equal(denied.status, 401);
    } finally {
        if (original === undefined) delete process.env.PNCP_SYNC_TOKEN;
        else process.env.PNCP_SYNC_TOKEN = original;
    }
});
