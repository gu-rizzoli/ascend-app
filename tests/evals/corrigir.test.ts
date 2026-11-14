import { describe, expect, it } from "vitest";

import type { RascunhoMeta } from "@/domain/meta-por-texto";

import { corrigir, mediana } from "../../evals/corrigir";

const obtido: RascunhoMeta = {
  entendeu: true,
  titulo: "Beber água",
  tipo: "numerica",
  valorAlvo: 2,
  unidade: "Litros",
  frequencia: "semanal",
  diasSemana: [5, 4, 3, 2, 1],
  intervaloDias: null,
  horario: "7:00",
  dataInicio: null,
};

describe("corrigir", () => {
  it("corrige só os campos do gabarito, aceitando grafias e ordem", () => {
    const c = corrigir(
      {
        entendeu: true,
        tipo: "numerica",
        valorAlvo: 2,
        unidade: ["L", "litros"],
        diasSemana: [1, 2, 3, 4, 5],
        horario: "07:00",
        dataInicio: null,
      },
      obtido,
    );
    expect(c.every((x) => x.ok)).toBe(true);
    expect(c.map((x) => x.campo)).not.toContain("frequencia");
  });

  it("aponta o campo errado", () => {
    const c = corrigir(
      { entendeu: true, frequencia: "diaria", valorAlvo: 3 },
      obtido,
    );
    expect(c.filter((x) => !x.ok).map((x) => x.campo)).toEqual([
      "valorAlvo",
      "frequencia",
    ]);
  });

  it("frase que não é meta: só conta ter recusado", () => {
    expect(corrigir({ entendeu: false }, obtido)).toEqual([
      { campo: "entendeu", ok: false },
    ]);
    expect(
      corrigir({ entendeu: false }, { ...obtido, entendeu: false }),
    ).toEqual([{ campo: "entendeu", ok: true }]);
  });

  it("unidade ausente não casa com a lista", () => {
    const c = corrigir(
      { entendeu: true, unidade: ["min"] },
      { ...obtido, unidade: null },
    );
    expect(c.find((x) => x.campo === "unidade")?.ok).toBe(false);
  });
});

describe("mediana", () => {
  it("lida com par, ímpar e vazio", () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
    expect(mediana([])).toBe(0);
  });
});
