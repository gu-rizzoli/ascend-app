import { describe, expect, it } from "vitest";

import { paraDataCivil } from "@/domain/datas";
import {
  esquemaRascunhoMeta,
  esquemaTextoMeta,
  rascunhoParaCampos,
  TEXTO_MAXIMO,
  type RascunhoMeta,
} from "@/domain/meta-por-texto";
import { esquemaNovaMeta } from "@/domain/metas";

// Sábado.
const HOJE = paraDataCivil("2026-11-14");

const base: RascunhoMeta = {
  entendeu: true,
  titulo: "Ler",
  tipo: "binaria",
  valorAlvo: null,
  unidade: null,
  frequencia: "diaria",
  diasSemana: null,
  intervaloDias: null,
  horario: null,
  dataInicio: null,
};

function preencher(parcial: Partial<RascunhoMeta>) {
  const r = rascunhoParaCampos({ ...base, ...parcial }, HOJE);
  if (r.tipo !== "preenchido") throw new Error("esperava preenchido");
  return r;
}

describe("esquemaTextoMeta", () => {
  it("aceita uma frase comum e tira espaços", () => {
    expect(esquemaTextoMeta.parse("  beber 2L de água ")).toBe(
      "beber 2L de água",
    );
  });

  it("recusa vazio, curto demais e longo demais", () => {
    expect(esquemaTextoMeta.safeParse("   ").success).toBe(false);
    expect(esquemaTextoMeta.safeParse("ab").success).toBe(false);
    expect(esquemaTextoMeta.safeParse("a".repeat(TEXTO_MAXIMO)).success).toBe(
      true,
    );
    expect(
      esquemaTextoMeta.safeParse("a".repeat(TEXTO_MAXIMO + 1)).success,
    ).toBe(false);
  });
});

describe("esquemaRascunhoMeta", () => {
  it("lê a resposta do modelo e recusa campos com tipo errado", () => {
    expect(esquemaRascunhoMeta.safeParse(base).success).toBe(true);
    expect(
      esquemaRascunhoMeta.safeParse({ ...base, tipo: "contagem" }).success,
    ).toBe(false);
    expect(
      esquemaRascunhoMeta.safeParse({ ...base, frequencia: "mensal" }).success,
    ).toBe(false);
    expect(
      esquemaRascunhoMeta.safeParse({ ...base, diasSemana: [1.5] }).success,
    ).toBe(false);
  });

  it("gera um JSON Schema fechado, com todos os campos obrigatórios", () => {
    const schema = esquemaRascunhoMeta.toJSONSchema() as {
      required: string[];
      additionalProperties: boolean;
    };
    expect(schema.additionalProperties).toBe(false);
    expect([...schema.required].sort()).toEqual(
      Object.keys(esquemaRascunhoMeta.shape).sort(),
    );
  });
});

describe("rascunhoParaCampos", () => {
  it("numérica semanal: 'beber 2L de água de segunda a sexta'", () => {
    const r = preencher({
      titulo: "Beber água",
      tipo: "numerica",
      valorAlvo: 2,
      unidade: "L",
      frequencia: "semanal",
      diasSemana: [5, 1, 3, 2, 4],
    });
    expect(r.campos).toMatchObject({
      titulo: "Beber água",
      tipo: "numerica",
      valorAlvo: "2",
      unidade: "L",
      frequencia: "semanal",
      diasSemana: ["1", "2", "3", "4", "5"],
      dataInicio: HOJE,
      projeto: "",
    });
    expect(r.camposComProblema).toEqual([]);
  });

  it("o resultado passa pela regra do formulário manual", () => {
    const r = preencher({
      titulo: "Ler",
      tipo: "numerica",
      valorAlvo: 20,
      unidade: "páginas",
      horario: "22:00",
    });
    const nova = esquemaNovaMeta(HOJE).parse(r.campos);
    expect(nova.valorAlvo).toBe(20);
    expect(nova.horario).toBe("22:00");
    expect(nova.regra).toMatchObject({ frequencia: "diaria", vigenteDe: HOJE });
  });

  it("escreve decimais no formato brasileiro", () => {
    const r = preencher({
      tipo: "numerica",
      valorAlvo: 1.5,
      unidade: "L",
    });
    expect(r.campos.valorAlvo).toBe("1,5");
    expect(esquemaNovaMeta(HOJE).parse(r.campos).valorAlvo).toBe(1.5);
  });

  it("binária ignora alvo e unidade que o modelo tenha mandado", () => {
    const r = preencher({ tipo: "binaria", valorAlvo: 3, unidade: "x" });
    expect(r.campos.valorAlvo).toBe("");
    expect(r.campos.unidade).toBe("");
    expect(r.camposComProblema).toEqual([]);
  });

  it("intervalo: 'cortar o cabelo a cada 15 dias'", () => {
    const r = preencher({
      titulo: "Cortar o cabelo",
      frequencia: "intervalo",
      intervaloDias: 15,
    });
    expect(r.campos.intervaloDias).toBe("15");
    expect(r.camposComProblema).toEqual([]);
  });

  it("única com data futura: 'dentista dia 20'", () => {
    const r = preencher({
      titulo: "Ir ao dentista",
      frequencia: "unica",
      dataInicio: "2026-11-20",
    });
    expect(r.campos.dataInicio).toBe("2026-11-20");
    const nova = esquemaNovaMeta(HOJE).parse(r.campos);
    expect(nova.regra.vigenteAte).toBe("2026-11-20");
  });

  it("data no passado, inválida ou ausente vira hoje", () => {
    expect(preencher({ dataInicio: "2026-11-13" }).campos.dataInicio).toBe(
      HOJE,
    );
    expect(preencher({ dataInicio: "2026-02-30" }).campos.dataInicio).toBe(
      HOJE,
    );
    expect(preencher({ dataInicio: "amanhã" }).campos.dataInicio).toBe(HOJE);
    expect(preencher({ dataInicio: null }).campos.dataInicio).toBe(HOJE);
  });

  it("sem data na frase, usa a data aberta em Nova meta", () => {
    const futura = paraDataCivil("2026-11-18");
    const r = rascunhoParaCampos({ ...base, dataInicio: null }, HOJE, futura);
    expect(r.tipo === "preenchido" && r.campos.dataInicio).toBe(futura);
    const passada = paraDataCivil("2026-11-10");
    const p = rascunhoParaCampos({ ...base, dataInicio: null }, HOJE, passada);
    expect(p.tipo === "preenchido" && p.campos.dataInicio).toBe(HOJE);
  });

  it("normaliza o horário e descarta horários impossíveis", () => {
    expect(preencher({ horario: "7:30" }).campos.horario).toBe("07:30");
    expect(preencher({ horario: "25:00" }).campos.horario).toBe("");
    expect(preencher({ horario: "de manhã" }).campos.horario).toBe("");
  });

  it("descarta dias da semana fora de 0 a 6 e repetidos", () => {
    const r = preencher({ frequencia: "semanal", diasSemana: [1, 1, 7, -1] });
    expect(r.campos.diasSemana).toEqual(["1"]);
  });

  it("ignora dias e intervalo que não combinam com a frequência", () => {
    const r = preencher({
      frequencia: "diaria",
      diasSemana: [1],
      intervaloDias: 3,
    });
    expect(r.campos.diasSemana).toEqual([]);
    expect(r.campos.intervaloDias).toBe("");
  });

  it("aponta o que a pessoa precisa completar em vez de inventar", () => {
    const semUnidade = preencher({
      tipo: "numerica",
      valorAlvo: 2,
      unidade: null,
    });
    expect(semUnidade.camposComProblema).toEqual(["unidade"]);

    const semAlvo = preencher({ tipo: "numerica", unidade: "km" });
    expect(semAlvo.camposComProblema).toEqual(["valorAlvo"]);

    const semDias = preencher({ frequencia: "semanal", diasSemana: [] });
    expect(semDias.camposComProblema).toEqual(["diasSemana"]);

    const intervaloCurto = preencher({
      frequencia: "intervalo",
      intervaloDias: 1,
    });
    expect(intervaloCurto.camposComProblema).toEqual(["intervaloDias"]);
  });

  it("corta títulos longos no limite do formulário", () => {
    const r = preencher({ titulo: "a".repeat(200) });
    expect(r.campos.titulo).toHaveLength(120);
    expect(r.camposComProblema).toEqual([]);
  });

  it("não preenche nada quando o texto não é uma meta", () => {
    expect(rascunhoParaCampos({ ...base, entendeu: false }, HOJE)).toEqual({
      tipo: "nao_entendeu",
    });
    expect(rascunhoParaCampos({ ...base, titulo: "  " }, HOJE)).toEqual({
      tipo: "nao_entendeu",
    });
  });
});
