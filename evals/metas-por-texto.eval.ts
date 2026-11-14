import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { expect, it } from "vitest";

import { paraDataCivil } from "@/domain/datas";
import { interpretarMeta, modeloEmUso } from "@/server/ia/interpretar-meta";

import {
  corrigir,
  mediana,
  type CampoCorrigido,
  type Esperado,
} from "./corrigir";

/**
 * Roda as 30 frases de evals/metas-por-texto.json contra a API real e grava
 * o resultado em evals/resultados/<modelo>.md. Uso:
 *
 *   GEMINI_API_KEY=... pnpm eval:ia
 *   GEMINI_API_KEY=... GEMINI_MODELO=gemini-3.5-flash pnpm eval:ia
 *
 * As chamadas são uma por vez, com pausa, para caber no limite por minuto
 * do plano gratuito. As frases são inventadas: nenhum dado de usuário.
 */

type Caso = { frase: string; esperado: Esperado };
const { hoje, casos } = JSON.parse(
  readFileSync(new URL("./metas-por-texto.json", import.meta.url), "utf8"),
) as { hoje: string; casos: Caso[] };

const PAUSA_MS = Number(process.env.EVAL_PAUSA_MS ?? 5_000);

it("avaliação da meta por texto", async () => {
  expect(process.env.GEMINI_API_KEY, "defina GEMINI_API_KEY").toBeTruthy();
  const modelo = modeloEmUso();
  const linhas: string[] = [];
  const latencias: number[] = [];
  const porCampo = new Map<CampoCorrigido, { ok: number; total: number }>();
  let completas = 0;
  let falhas = 0;

  for (const [i, caso] of casos.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, PAUSA_MS));
    const inicio = Date.now();
    const r = await interpretarMeta(caso.frase, paraDataCivil(hoje));
    latencias.push(Date.now() - inicio);

    if (!r.ok) {
      falhas++;
      linhas.push(`| ${caso.frase} | falha: ${r.falha} | |`);
      continue;
    }
    const correcao = corrigir(caso.esperado, r.rascunho);
    for (const { campo, ok } of correcao) {
      const c = porCampo.get(campo) ?? { ok: 0, total: 0 };
      porCampo.set(campo, { ok: c.ok + Number(ok), total: c.total + 1 });
    }
    const erros = correcao.filter((c) => !c.ok).map((c) => c.campo);
    if (erros.length === 0) completas++;
    linhas.push(
      `| ${caso.frase} | ${erros.length ? `erros: ${erros.join(", ")}` : "certo"} | ${r.rascunho.titulo} |`,
    );
  }

  const pct = (a: number, b: number) =>
    b ? `${Math.round((100 * a) / b)}%` : "-";
  const relatorio = [
    `# Avaliação da meta por texto: ${modelo}`,
    "",
    `Rodada em ${new Date().toISOString()}, com hoje = ${hoje}.`,
    "",
    `- Frases totalmente certas: **${completas} de ${casos.length}** (${pct(completas, casos.length)})`,
    `- Falhas da API: ${falhas}`,
    `- Latência mediana: ${mediana(latencias)} ms`,
    "",
    "| Campo | Acerto |",
    "| --- | --- |",
    ...[...porCampo].map(
      ([campo, c]) =>
        `| ${campo} | ${c.ok} de ${c.total} (${pct(c.ok, c.total)}) |`,
    ),
    "",
    "| Frase | Resultado | Título gerado |",
    "| --- | --- | --- |",
    ...linhas,
    "",
  ].join("\n");

  mkdirSync(new URL("./resultados/", import.meta.url), { recursive: true });
  writeFileSync(
    new URL(`./resultados/${modelo}.md`, import.meta.url),
    relatorio,
  );
  process.stdout.write(`\n${relatorio}\n`);
});
