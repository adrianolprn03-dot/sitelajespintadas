# Guia de Componentes — Portal da Transparência (Lajes Pintadas/RN)

Este guia define a convenção oficial para construção e manutenção das páginas públicas de consulta do site e do Portal da Transparência. Toda página atual ou futura que exiba **Declaração Oficial de Inexistência / Não Ocorrência** ou informações sobre os dados (**Sobre os dados**, antigo bloco “Transparência Ativa”) deve seguir este padrão.

---

## 1. Ordem Padrão das Páginas de Consulta

Toda página de consulta pública deve seguir estritamente esta sequência vertical, dentro do contêiner compartilhado (`.site-container`):

1. **Título e descrição breve** (`PageHeader`)
2. **Busca textual, exercício e demais filtros** (`TransparencyFilters` ou bloco equivalente no início do conteúdo)
3. **Área de resultados**:
   - **Card da Declaração Oficial aplicável** (`DeclaracaoInexistenciaCard`), posicionado **imediatamente após o conjunto completo de filtros** (ou no início da área de resultados quando não houver filtros), compartilhando a mesma largura e margens laterais da lista/tabela.
   - **Registros** (tabela, cartões ou gráficos) ou **Estado da consulta** (`EstadoConsulta`).
4. **Seção compacta “Sobre os dados”** (`SobreOsDados`), posicionada antes do rodapé.

> **Alcance em consultas mistas:** quando houver registros publicados e uma declaração referente apenas a um recorte específico (ex.: *Diárias Internacionais* em `/transparencia/diarias` ou *Obras Paralisadas* em `/transparencia/obras`), identifique o recorte na prop `escopo` de `DeclaracaoInexistenciaCard` e mantenha os demais registros visíveis logo abaixo.

---

## 2. Criando uma Nova Página de Consulta (`ConsultaTransparenciaTemplate`)

Novas páginas devem utilizar `src/components/transparencia/ConsultaTransparenciaTemplate.tsx`, garantindo automaticamente ordem, espaçamento, alinhamento, card oficial, estados da consulta e seção “Sobre os dados”.

```tsx
"use client";

import { useState } from "react";
import ConsultaTransparenciaTemplate from "@/components/transparencia/ConsultaTransparenciaTemplate";
import TransparencyFilters from "@/components/transparencia/TransparencyFilters";
import type { DeclaracaoStatus } from "@/components/transparencia/DeclaracaoInexistenciaCard";

export default function NovaConsultaPage() {
    const [busca, setBusca] = useState("");
    const [ano, setAno] = useState("2026");
    const [declaracaoStatus, setDeclaracaoStatus] = useState<DeclaracaoStatus>({
        loading: true,
        error: false,
        hasDeclaracao: false,
        declaracao: null,
    });

    const items: any[] = []; // resultado da API

    return (
        <ConsultaTransparenciaTemplate
            titulo="Título da Consulta"
            descricao="Descrição breve do assunto e finalidade pública."
            breadcrumbs={[
                { label: "Início", href: "/" },
                { label: "Transparência", href: "/transparencia" },
                { label: "Título da Consulta" },
            ]}
            filtros={
                <TransparencyFilters
                    searchValue={busca}
                    onSearch={setBusca}
                    currentYear={ano}
                    onYearChange={setAno}
                    hideMonthFilter
                    onClear={() => {
                        setBusca("");
                        setAno("2026");
                    }}
                    onExport={() => {}}
                />
            }
            declaracao={{
                modulo: "slug_do_modulo",
                criterioPntp: "0.0",
                exercicio: ano,
                buscaAtiva: Boolean(busca.trim()),
                ocultarSeVazio: true,
                onStatusChange: setDeclaracaoStatus,
            }}
            estadoConsulta={{
                carregando: false,
                erro: false,
                vazio: items.length === 0,
                buscaOuFiltrosAtivos: Boolean(busca.trim()),
                onLimparFiltros: () => setBusca(""),
            }}
            ocultarEstadoVazioQuandoDeclaracaoAtiva={true}
            hasDeclaracaoAtiva={declaracaoStatus.hasDeclaracao}
            sobreOsDados={{
                fonte: "Secretaria / Órgão Responsável",
                criterio: "0.0",
                ultimaAtualizacao: null, // informar apenas quando conhecida
            }}
        >
            {/* Tabela ou lista de registros quando items.length > 0 */}
        </ConsultaTransparenciaTemplate>
    );
}
```

### Outros modelos já padronizados
- **Acervos documentais** (`/api/documentos`): usar `ListaDocumentosClient` (aceita `declaracaoModulo`, `declaracaoCriterio`, `declaracaoEscopo` e `fonteDados`).
- **Relatórios fiscais / LRF**: usar `RelatoriosFiscaisTemplate`.

---

## 3. Regras dos Componentes Compartilhados

### 3.1 `DeclaracaoInexistenciaCard` (`src/components/transparencia/DeclaracaoInexistenciaCard.tsx`)
- Card branco com borda discreta (`border-slate-200`), texto alinhado à esquerda, sem faixa decorativa colorida nem degradê escuro.
- Destaca **assunto**, **período coberto** e o botão **`Baixar declaração (PDF)`** (à direita no desktop e abaixo do título no celular).
- Exibe **texto oficial**, **órgão emissor** e **data de emissão**, agrupando **CNPJ**, **fundamento legal**, **critério PNTP**, **responsável** e **identificador do registro** no painel recolhível **`Detalhes do documento`**.
- **Vinculação estrita:** título, exercício, texto e download pertencem ao mesmo registro retornado para o assunto e período selecionados. Ao trocar o exercício, o card e o link PDF são recarregados imediatamente.
- **Proibido fabricar texto sintético:** só é exibido quando existir documento oficial cadastrado para o assunto e período selecionados (`ocultarSeVazio={true}` por padrão), e deve ficar oculto durante busca textual sem correspondência (`buscaAtiva={true}`).
- **Integridade de documento e divergência:** o texto original e o PDF assinado nunca são adulterados. Quando `exercicio` cadastrado divergir dos anos citados no texto, `detectarDivergenciaExercicioDeclaracao` (`src/lib/declaracao-validacao.ts`) exibe aviso discreto para revisão cadastral no painel `/admin/declaracoes`.

### 3.2 `SobreOsDados` (`src/components/transparencia/SobreOsDados.tsx`)
- Substitui o antigo banner escuro **Transparência Ativa** (`BannerPNTP` delega para `SobreOsDados` mantendo compatibilidade de props).
- Deve ficar **antes do rodapé**, com visual compacto, fundo claro e borda superior discreta.
- Exibe **fonte**, **última atualização efetiva** (somente quando conhecida), **data da consulta** identificada separadamente e os links **`Solicitar informação via e-SIC`** e **`Consultar Radar PNTP`** (em coluna no celular).

### 3.3 `EstadoConsulta` (`src/components/transparencia/EstadoConsulta.tsx`)
Diferencia visualmente os estados da consulta:
- `carregando`: indicador de carregamento.
- `erro`: mensagem de falha com ação `"Tentar novamente"`.
- `vazio-filtros`: exibe exatamente **`Nenhum resultado para os filtros selecionados`** e o botão **`Limpar filtros`**.
- `vazio-periodo`: estado neutro quando não há registros nem declaração cadastrada para o período.
