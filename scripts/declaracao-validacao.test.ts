import assert from "node:assert/strict";
import { detectarDivergenciaExercicioDeclaracao } from "../src/lib/declaracao-validacao";

// 1. Deve detectar divergência quando exercício cadastrado (2022) difere do ano citado no texto (2026)
const div2022vs2026 = detectarDivergenciaExercicioDeclaracao({
    exercicio: 2022,
    textoDeclaracao:
        "A Prefeitura Municipal de Lajes Pintadas (RN), CNPJ nº 08.159.394/0001-37, DECLARA para cumprimento ao Critério 6.4 do PNTP 2026 que NÃO POSSUI concursos públicos no exercício financeiro de 2026.",
});
assert.equal(div2022vs2026.divergente, true);
assert.deepEqual(div2022vs2026.anosMencionadosNoTexto, [2026]);
assert.ok(div2022vs2026.mensagem?.includes("2022"));
assert.ok(div2022vs2026.mensagem?.includes("2026"));

// 2. Não deve sinalizar divergência quando texto cita o mesmo exercício cadastrado (2023)
// mesmo citando "PNTP 2026" ou "Lei nº 12.527/2011"
const semDivergencia2023 = detectarDivergenciaExercicioDeclaracao({
    exercicio: 2023,
    textoDeclaracao:
        "A Prefeitura Municipal de Lajes Pintadas (RN), em cumprimento à Lei nº 12.527/2011 e ao Critério 6.4 do PNTP 2026, DECLARA que não possui concursos no exercício financeiro de 2023.",
});
assert.equal(semDivergencia2023.divergente, false);
assert.deepEqual(semDivergencia2023.anosMencionadosNoTexto, [2023]);
assert.equal(semDivergencia2023.mensagem, null);

// 3. Não deve sinalizar divergência quando o texto cobre intervalo que inclui o exercício cadastrado
const intervalo = detectarDivergenciaExercicioDeclaracao({
    exercicio: 2024,
    textoDeclaracao:
        "Declara que nos exercícios de 2023, 2024, 2025 e 2026 não houve fila reprimida.",
});
assert.equal(intervalo.divergente, false);
assert.deepEqual(intervalo.anosMencionadosNoTexto, [2023, 2024, 2025, 2026]);

// 4. Não deve gerar falso positivo quando o texto não menciona ano de exercício específico
const semAnoExercicio = detectarDivergenciaExercicioDeclaracao({
    exercicio: 2026,
    textoDeclaracao:
        "Declara oficialmente que, até a presente competência, não há lista de espera reprimida nos termos da Lei 8.069/90 e Cartilha PNTP 2026.",
});
assert.equal(semAnoExercicio.divergente, false);
assert.deepEqual(semAnoExercicio.anosMencionadosNoTexto, []);

// 5. Deve detectar terceirizados 2023 citando 2026
const terceirizados = detectarDivergenciaExercicioDeclaracao({
    exercicio: 2023,
    textoDeclaracao:
        "DECLARA formalmente, para cumprimento ao Critério 6.6 do PNTP 2026, que não possui pessoal terceirizado vinculado no exercício financeiro de 2026.",
});
assert.equal(terceirizados.divergente, true);
assert.deepEqual(terceirizados.anosMencionadosNoTexto, [2026]);

console.log("declaracao-validacao.test.ts: todos os cenarios passaram com sucesso.");
