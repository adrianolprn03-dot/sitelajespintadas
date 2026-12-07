import test from "node:test";
import assert from "node:assert/strict";
import { cleanResumoEditorial, formatNoticiaEditorial } from "../src/lib/noticia-formatter";

test("organiza texto de Pedal de Emancipação em blocos escaneáveis, corrige link quebrado e extrai hashtags", () => {
    const res = formatNoticiaEditorial({
        titulo: "Pedal de Emancipação",
        resumo:
            "Prepare sua bicicleta e venha celebrar os 68 anos de emancipação política de Lajes Pintadas com muita energia, esporte e alegria!\n\n📅  20 de dezembro (domingo)\n☕  Café da manhã: 06h\n🚴  Saída: 07h",
        conteudo:
            '🚴‍♂️  VEM AÍ O PEDAL DE EMANCIPAÇÃO! \n\nPrepare sua bicicleta e venha celebrar os 68 anos de emancipação política de Lajes Pintadas com muita energia, esporte e alegria!\n\n📅  20 de dezembro (domingo)\n☕  Café da manhã: 06h\n🚴  Saída: 07h\n\nLink para inscrição:<a href="/">https://forms.gle/aH6fq7jCFDGEtmLa6</a>\n\nSerá um momento especial de confraternização, saúde e valorização do esporte, reunindo ciclistas e amantes do pedal em uma grande celebração da nossa história!\n\nE tem mais: teremos pontos de apoio e um delicioso almoço para os participantes.\n\n📝 Faça sua inscrição pelo formulário disponível na bio do Instagram da Prefeitura: @prefeituralajespintadasrn.\n\nEsperamos por você! Vamos juntos pedalar e comemorar os 68 anos de Lajes Pintadas! 💙\n\n#PrefeituraDeLajesPintadas #LajesPintadas #68Anos #PedalDaEmancipação #EsporteELazer #NossaHistóriaNossoOrgulho',
        tags: "[]",
    });

    // Lead limpo sem os horários repetidos
    assert.equal(
        res.resumoLimpo,
        "Prepare sua bicicleta e venha celebrar os 68 anos de emancipação política de Lajes Pintadas com muita energia, esporte e alegria!"
    );

    // Bloco redundante "VEM AÍ O PEDAL DE EMANCIPAÇÃO!" e frase duplicada do lead removidos do corpo
    assert.ok(!res.conteudoHtml.includes("VEM AÍ O PEDAL DE EMANCIPAÇÃO"));

    // Lista estruturada de serviços/horários
    assert.ok(res.conteudoHtml.includes('<ul class="noticia-lista-servico">'));
    assert.ok(res.conteudoHtml.includes("<strong>Café da manhã:</strong> 06h"));
    assert.ok(res.conteudoHtml.includes("<strong>Saída:</strong> 07h"));

    // Link de inscrição corrigido (sem href="/") e em bloco CTA
    assert.ok(!res.conteudoHtml.includes('href="/"'));
    assert.ok(res.conteudoHtml.includes('href="https://forms.gle/aH6fq7jCFDGEtmLa6"'));
    assert.ok(res.conteudoHtml.includes('class="noticia-cta-box"'));

    // Menção @prefeituralajespintadasrn clicável
    assert.ok(
        res.conteudoHtml.includes(
            '<a href="https://www.instagram.com/prefeituralajespintadasrn/" target="_blank" rel="noopener noreferrer">@prefeituralajespintadasrn</a>'
        )
    );

    // Hashtags movidas para o array de tags e removidas do corpo
    assert.ok(!res.conteudoHtml.includes("#PrefeituraDeLajesPintadas"));
    assert.deepEqual(res.tags, [
        "PrefeituraDeLajesPintadas",
        "LajesPintadas",
        "68Anos",
        "PedalDaEmancipação",
        "EsporteELazer",
        "NossaHistóriaNossoOrgulho",
    ]);
});

test("limpa resumos longos e converte e-mail e tags inline duplicadas com segurança", () => {
    const res = formatNoticiaEditorial({
        titulo: "Resultado Preliminar - PNAB CICLO 2",
        resumo:
            "Secretaria Municipal de Educação e Cultura | 📢 RESULTADO PRELIMINAR — PNAB CICLO 2\nA Prefeitura de Lajes Pintadas, por meio da Secretaria Municipal de Educação e Cultura, informa que já está disponível o resultado preliminar da análise de mérito cultural da PNAB – Ciclo 2.\nA relação de projetos habilitados e inabilitados já pode ser consultada na aba PNAB do site oficial do município.",
        conteudo:
            'Secretaria Municipal de Educação e Cultura | 📢 RESULTADO PRELIMINAR — PNAB CICLO 2\n\nA Prefeitura de Lajes Pintadas informa o resultado preliminar.\n\n<b><b><a href="https://drive.google.com/file/d/1V8/view" target="_blank" rel="noopener noreferrer">Baixar Resultado</a></b></b>\n\nDúvidas: culturalajespintadas@gmail.com',
    });

    assert.ok(res.resumoLimpo !== null && res.resumoLimpo.length <= 220);
    assert.ok(!res.resumoLimpo!.startsWith("Secretaria Municipal"));
    assert.ok(!res.conteudoHtml.includes("<b><b>"));
    assert.ok(res.conteudoHtml.includes('<a href="mailto:culturalajespintadas@gmail.com">culturalajespintadas@gmail.com</a>'));
});

test("preserva HTML legado com imagens sem corromper atributos src ou href e bloqueia scripts XSS", () => {
    const res = formatNoticiaEditorial({
        titulo: "Obra inaugurada no município",
        resumo: "Texto curto de abertura",
        conteudo:
            '<p>Confira o registro da inauguração em https://lajespintadas.rn.gov.br/obras.<script>alert("xss")</script></p><p>&nbsp;</p><figure><img src="https://pub-xxx.r2.dev/uploads/foto-obra.webp" alt="Obra" /></figure><p>Acompanhe! #Obras #LajesPintadas</p>',
    });

    assert.ok(!res.conteudoHtml.includes("<script>"));
    assert.ok(!res.conteudoHtml.includes("&nbsp;</p>"));
    assert.ok(
        res.conteudoHtml.includes(
            '<img src="https://pub-xxx.r2.dev/uploads/foto-obra.webp" alt="Obra" />'
        )
    );
    assert.ok(
        res.conteudoHtml.includes(
            '<a href="https://lajespintadas.rn.gov.br/obras" target="_blank" rel="noopener noreferrer">https://lajespintadas.rn.gov.br/obras</a>'
        )
    );
    assert.deepEqual(res.tags, ["Obras", "LajesPintadas"]);
});

test("cleanResumoEditorial retorna null quando resumo apenas repete o título", () => {
    assert.equal(cleanResumoEditorial("Pedal de Emancipação!", "Pedal de Emancipação"), null);
});
