import { expect, test } from "@playwright/test";

import { cadastrar } from "./ajuda";

// A API do Gemini aqui é a falsa de e2e/api-falsa.mjs, com respostas fixas.

test("descreve a meta, confere o formulário preenchido e salva", async ({
  page,
}) => {
  await cadastrar(page);
  await page.getByRole("link", { name: "Criar primeira meta" }).click();

  await page
    .getByLabel("Descreva sua meta")
    .fill("beber 2L de água de segunda a sexta");
  await page.getByRole("button", { name: "Preencher" }).click();
  await expect(
    page.getByText("Preenchi os campos abaixo. Confira antes de salvar."),
  ).toBeVisible();

  await expect(page.getByLabel("Título")).toHaveValue("Beber água");
  await expect(page.getByRole("radio", { name: "Numérica" })).toBeChecked();
  await expect(page.getByLabel("Alvo")).toHaveValue("2");
  await expect(page.getByLabel("Unidade")).toHaveValue("L");
  await expect(
    page.getByRole("radio", { name: "Dias da semana" }),
  ).toBeChecked();

  // Nada foi gravado até aqui: só depois de Salvar.
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page).toHaveURL(/\/hoje$/);
  // Hoje pode ser fim de semana: confere na lista de todas as metas.
  await page.goto("/metas");
  await expect(page.getByText("Beber água")).toBeVisible();
  await expect(page.getByText("Segunda a sexta")).toBeVisible();
});

test("aponta o campo que faltou em vez de inventar", async ({ page }) => {
  await cadastrar(page);
  await page.getByRole("link", { name: "Criar primeira meta" }).click();
  await page.getByLabel("Descreva sua meta").fill("correr 5 por dia");
  await page.getByRole("button", { name: "Preencher" }).click();

  await expect(page.getByLabel("Alvo")).toHaveValue("5");
  await expect(page.getByLabel("Unidade")).toHaveValue("");
  await expect(page.getByText("Confira este campo.")).toBeVisible();
});

test("frase que não é meta e API fora do ar não travam o formulário", async ({
  page,
}) => {
  await cadastrar(page);
  await page.getByRole("link", { name: "Criar primeira meta" }).click();

  await page.getByLabel("Descreva sua meta").fill("qual a capital da França?");
  await page.getByRole("button", { name: "Preencher" }).click();
  await expect(page.getByText("Não entendi isso como uma meta.")).toBeVisible();

  await page.getByLabel("Descreva sua meta").fill("uma frase que vai falhar");
  await page.getByRole("button", { name: "Preencher" }).click();
  await expect(page.getByText("Não consegui interpretar agora.")).toBeVisible();
  // O texto continua no campo e o formulário manual segue funcionando.
  await expect(page.getByLabel("Descreva sua meta")).toHaveValue(
    "uma frase que vai falhar",
  );
  await page.getByLabel("Título").fill("Meditar");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page).toHaveURL(/\/hoje$/);
  await expect(page.getByText("Meditar")).toBeVisible();
});
