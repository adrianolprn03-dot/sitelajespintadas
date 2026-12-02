# PNCP de Lajes Pintadas — implantação

Implementação adaptada do módulo de São Tomé, referência `723fb9f`.
Destino: repositório `adrianolprn03-dot/sitelajespintadas`, base `6784437`.

## O que foi preparado

- Base Única: acervo municipal e PNCP, tabela/cartões/gráficos, anos, modalidades, dispensas, inexigibilidades, origem, unidades, busca, paginação e exportações completas.
- Consulta dos documentos locais, fallback ao PNCP e distinção entre ausência confirmada e erro da fonte.
- Página pública de detalhe com documentos, itens, resultados e vínculos.
- Painel `/admin/pncp` para consulta, configuração, execução e pendências.
- Sincronização histórica desde 2021 e incremental, atas, contratos, PCA e fila de documentos, com checkpoints por página/registro/item e deadline compartilhado.
- CNPJ `08159394000137`, IBGE `2406809` e descoberta das unidades de Lajes Pintadas pelo PNCP. Nenhum dado ou unidade de São Tomé foi copiado.
- Conciliação automática apenas quando número, modalidade e objeto coincidem de forma inequívoca; correspondências incertas ficam para revisão, preservando o acervo local.
- Workflow próprio às 03h de Brasília, até 15 lotes. O contador usa `$runIndex`, sem estado global compartilhado.

## Estado da entrega

Os arquivos foram preparados localmente. O envio ao GitHub exige autenticação de escrita, indisponível nesta sessão. O acesso direto ao banco configurado também está indisponível neste ambiente. A migração não foi executada, o portal não foi publicado e o workflow não foi instalado no n8n por esta sessão.

## Publicar no projeto de Lajes Pintadas

1. Abra o projeto correto no Antigravity e aplique o patch desta entrega. Se `git apply --check` apontar conflito, concilie com os arquivos atuais sem substituir alterações de outras funcionalidades.
2. Faça o backup habitual do banco de Lajes Pintadas. Confirme que `DATABASE_URL` e `DIRECT_URL` apontam para ele, e não para São Tomé.
3. Execute a migração aditiva usando o ambiente de produção correto:

   ```sh
   npx prisma db execute --file prisma/migrations/20261202000100_pncp_integracao/migration.sql --schema prisma/schema.prisma
   npx prisma generate
   npm run test:pncp
   npx tsc --noEmit
   npm run build
   ```

   O SQL adiciona campos/tabelas PNCP. Não usa reset, exclusão de tabelas ou importação do banco de São Tomé. Não é necessário usar `db push --accept-data-loss`.

4. Configure `PNCP_SYNC_TOKEN` na hospedagem de Lajes Pintadas. Preserve o valor se já existir; caso contrário, gere um segredo aleatório com pelo menos 32 caracteres. Não use o token de São Tomé nem o token FEMURN. Não o grave no Git ou envie pelo chat.
5. Publique o código no projeto correto. A credencial precisa estar carregada no processo do portal após o deploy.
6. Confira a API pública `/api/licitacoes`, a listagem `/transparencia/licitacoes` e o painel `/admin/pncp`. Sem credencial, o POST de sincronização deve retornar 401 quando o token estiver configurado (503 indica token ausente/inválido na configuração).

## Instalar a automação na VPS existente

1. Acesse o n8n pelo túnel que você já utiliza. O n8n executa na VPS; a janela do navegador não precisa permanecer aberta após a publicação.
2. Crie um workflow novo e importe `workflow-pncp-lajes-pintadas.json`. Não importe sobre o fluxo de São Tomé nem sobre o fluxo FEMURN.
3. Crie a credencial Header Auth **Lajes Pintadas — PNCP Sync Bearer**, com `Name: Authorization` e `Value: Bearer <PNCP_SYNC_TOKEN de Lajes Pintadas>`.
4. Selecione essa credencial nos nós **Disparar Sincronização PNCP** e **Consultar Status Final**. O placeholder do arquivo não é uma credencial real.
5. Execute o workflow manualmente. Os checkpoints são novos e a primeira execução inicia a carga histórica. Se o resultado for parcial por limite de lotes, execute novamente para retomar, sem apagar checkpoints.
6. Confirme os resultados, exemplos com anexos e a comparação do acervo com o PNCP por ano, modalidade e unidade. Não presuma cobertura integral pela quantidade de lotes ou pelo status verde do n8n.
7. Publique o workflow e confirme `America/Sao_Paulo`, cron `0 3 * * *`. São Tomé permanece em seu horário próprio.
8. Na primeira execução agendada, confira também o retorno de **Consultar Status Final**. `status: concluida` e `trabalhoRestante: []` indicam conclusão do ciclo. `parcial`/pendências devem ser acompanhados mesmo se o n8n não apresentar erro técnico.

## Limites e conteúdo local

Os limites são 45s de orçamento no servidor e 55s no HTTP do n8n, com reserva para finalização. Se a hospedagem impuser um limite menor, ajuste os dois de forma compatível antes da ativação.

O agendamento descrito na configuração do painel é informativo: alterar esse campo não reprograma sozinho o cron do n8n. O horário efetivo está no Schedule Trigger.

A rotina atualiza o que está disponível no PNCP. Complementos municipais, adesões, sanções e outros documentos ausentes na fonte continuam sendo geridos no painel. O número de processos, os documentos, as declarações de inexistência e a cobertura PNTP de Lajes Pintadas devem ser verificados com seus próprios dados.
