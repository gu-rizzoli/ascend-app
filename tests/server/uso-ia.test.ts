import { randomInt } from "node:crypto";

import { expect, it } from "vitest";

import { somarDias, type DataCivil } from "@/domain/datas";
import { devolverUsoIa, reservarUsoIa } from "@/server/uso-ia";

import { comBanco, d, novoUsuario } from "./banco";

// O limite geral soma todas as contas de um dia, e os testes rodam em
// paralelo no mesmo banco: cada teste usa um dia só dele, bem no futuro.
function diaSoDoTeste(): DataCivil {
  return somarDias(d("2100-01-01"), randomInt(0, 300_000));
}

const LIMITES = { pessoal: 3, geral: 5 };

comBanco("uso da meta por texto", () => {
  it("barra a pessoa depois do limite pessoal do dia", async () => {
    const usuario = await novoUsuario("2026-01-01");
    const dia = diaSoDoTeste();
    for (let i = 0; i < 3; i++) {
      expect(await reservarUsoIa(usuario, dia, LIMITES)).toBe("ok");
    }
    expect(await reservarUsoIa(usuario, dia, LIMITES)).toBe("limite_pessoal");
    // O dia seguinte começa do zero.
    expect(await reservarUsoIa(usuario, somarDias(dia, 1), LIMITES)).toBe("ok");
  });

  it("duas contas não dividem o limite pessoal, mas dividem o geral", async () => {
    const dia = diaSoDoTeste();
    const [a, b] = [
      await novoUsuario("2026-01-01"),
      await novoUsuario("2026-01-01"),
    ];
    for (let i = 0; i < 3; i++) await reservarUsoIa(a, dia, LIMITES);
    expect(await reservarUsoIa(a, dia, LIMITES)).toBe("limite_pessoal");
    expect(await reservarUsoIa(b, dia, LIMITES)).toBe("ok");
    expect(await reservarUsoIa(b, dia, LIMITES)).toBe("ok");
    // 5 no dia: o geral barra também quem ainda não chegou ao pessoal.
    expect(await reservarUsoIa(b, dia, LIMITES)).toBe("limite_geral");
    const c = await novoUsuario("2026-01-01");
    expect(await reservarUsoIa(c, dia, LIMITES)).toBe("limite_geral");
  });

  it("pedidos simultâneos não passam do limite pessoal", async () => {
    const usuario = await novoUsuario("2026-01-01");
    const dia = diaSoDoTeste();
    const resultados = await Promise.all(
      Array.from({ length: 8 }, () =>
        reservarUsoIa(usuario, dia, { pessoal: 3, geral: 100 }),
      ),
    );
    expect(resultados.filter((r) => r === "ok")).toHaveLength(3);
  });

  it("devolver libera a vaga, sem ficar negativo", async () => {
    const usuario = await novoUsuario("2026-01-01");
    const dia = diaSoDoTeste();
    for (let i = 0; i < 3; i++) await reservarUsoIa(usuario, dia, LIMITES);
    await devolverUsoIa(usuario, dia);
    expect(await reservarUsoIa(usuario, dia, LIMITES)).toBe("ok");

    const outro = await novoUsuario("2026-01-01");
    await devolverUsoIa(outro, dia); // sem reserva: não faz nada
    await reservarUsoIa(outro, dia, LIMITES);
    await devolverUsoIa(outro, dia);
    await devolverUsoIa(outro, dia);
    expect(await reservarUsoIa(outro, dia, { pessoal: 1, geral: 100 })).toBe(
      "ok",
    );
  });
});
