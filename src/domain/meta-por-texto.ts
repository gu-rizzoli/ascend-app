import { z } from "zod";

import { ehDataCivil, type DataCivil } from "./datas";
import {
  esquemaNovaMeta,
  formatarNumero,
  TIPOS,
  TITULO_MAXIMO,
  type CamposNovaMeta,
} from "./metas";
import { FREQUENCIAS } from "./recorrencia";

/**
 * Criar meta por texto (D-069, fluxos-metas.md): o modelo de linguagem lê uma
 * frase como "beber 2L de água de segunda a sexta" e devolve um rascunho. Este
 * arquivo só define o formato do rascunho e o converte para os campos do
 * formulário de nova meta. Quem grava continua sendo `criarMeta`, depois que a
 * pessoa confere o formulário.
 */

/** Tamanho máximo da frase enviada ao modelo. */
export const TEXTO_MAXIMO = 300;

/** Valida a frase digitada antes de qualquer chamada ao modelo. */
export const esquemaTextoMeta = z
  .string()
  .trim()
  .min(3, "Descreva a meta em poucas palavras.")
  .max(TEXTO_MAXIMO, `Use no máximo ${TEXTO_MAXIMO} caracteres.`);

/**
 * O que o modelo devolve. Vira o JSON Schema da saída estruturada, então fica
 * propositalmente simples: campos anuláveis em vez de uniões e nenhum limite
 * de tamanho ou de valor (a API pode ignorá-los). Os limites de verdade são
 * os de `esquemaNovaMeta`, aplicados em `rascunhoParaCampos`.
 */
export const esquemaRascunhoMeta = z.object({
  entendeu: z
    .boolean()
    .describe(
      "false quando o texto não descreve uma meta ou hábito; os outros campos são então ignorados",
    ),
  titulo: z
    .string()
    .describe(
      "Título curto da meta, em português, começando com verbo no infinitivo e sem a frequência. Ex.: 'Beber água'",
    ),
  tipo: z
    .enum(TIPOS)
    .describe(
      "'numerica' quando há uma quantidade a atingir (2 L, 20 páginas, 30 min); senão 'binaria'",
    ),
  valorAlvo: z
    .number()
    .nullable()
    .describe("Quantidade a atingir em cada dia. Só para 'numerica'"),
  unidade: z
    .string()
    .nullable()
    .describe(
      "Unidade curta do alvo, ex.: 'L', 'páginas', 'min'. Só para 'numerica'",
    ),
  frequencia: z
    .enum(FREQUENCIAS)
    .describe(
      "'unica' para uma data só; 'diaria' para todo dia; 'semanal' para dias da semana; 'intervalo' para a cada N dias",
    ),
  diasSemana: z
    .array(z.number().int())
    .nullable()
    .describe("Só para 'semanal': 0 = domingo, 1 = segunda … 6 = sábado"),
  intervaloDias: z
    .number()
    .int()
    .nullable()
    .describe("Só para 'intervalo': de quantos em quantos dias (2 ou mais)"),
  horario: z
    .string()
    .nullable()
    .describe("Horário no formato HH:MM, se o texto citar um. Senão null"),
  dataInicio: z
    .string()
    .nullable()
    .describe(
      "Data de início AAAA-MM-DD, se o texto citar uma (para 'unica', a data do evento). Senão null, que significa hoje",
    ),
});

export type RascunhoMeta = z.infer<typeof esquemaRascunhoMeta>;

export type ResultadoRascunho =
  | { tipo: "nao_entendeu" }
  | {
      tipo: "preenchido";
      campos: CamposNovaMeta;
      // Campos que o formulário vai apontar como inválidos ao salvar: a tela
      // destaca esses para a pessoa conferir antes.
      camposComProblema: (keyof CamposNovaMeta)[];
    };

/**
 * Converte o rascunho do modelo nos campos crus do formulário de nova meta e
 * confere o resultado com a mesma regra do formulário manual. Nada aqui
 * grava: a pessoa ainda revisa e confirma.
 */
export function rascunhoParaCampos(
  rascunho: RascunhoMeta,
  hoje: DataCivil,
  // Data aberta em "Nova meta": vale quando a frase não cita uma data.
  dataPadrao: DataCivil = hoje,
): ResultadoRascunho {
  const titulo = rascunho.titulo.trim().slice(0, TITULO_MAXIMO);
  if (!rascunho.entendeu || titulo === "") return { tipo: "nao_entendeu" };

  const numerica = rascunho.tipo === "numerica";
  const campos: CamposNovaMeta = {
    titulo,
    descricao: "",
    tipo: rascunho.tipo,
    valorAlvo:
      numerica && rascunho.valorAlvo !== null
        ? formatarNumero(rascunho.valorAlvo)
        : "",
    unidade: numerica ? (rascunho.unidade ?? "").trim() : "",
    frequencia: rascunho.frequencia,
    diasSemana:
      rascunho.frequencia === "semanal"
        ? [...new Set(rascunho.diasSemana ?? [])]
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
            .sort((a, b) => a - b)
            .map(String)
        : [],
    intervaloDias:
      rascunho.frequencia === "intervalo" && rascunho.intervaloDias !== null
        ? String(rascunho.intervaloDias)
        : "",
    horario: lerHorario(rascunho.horario),
    dataInicio: lerDataInicio(rascunho.dataInicio, hoje, dataPadrao),
    projeto: "",
  };

  const validacao = esquemaNovaMeta(hoje).safeParse(campos);
  const camposComProblema = validacao.success
    ? []
    : [
        ...new Set(
          validacao.error.issues.map((i) => i.path[0] as keyof CamposNovaMeta),
        ),
      ];
  return { tipo: "preenchido", campos, camposComProblema };
}

/** Aceita "7:00" ou "07:00"; qualquer outra coisa vira "sem horário". */
function lerHorario(horario: string | null): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(horario?.trim() ?? "");
  if (!m) return "";
  const [h, min] = [Number(m[1]), Number(m[2])];
  if (h > 23 || min > 59) return "";
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/**
 * A data de início não pode ficar no passado (dias passados são só leitura).
 * Data ausente, inválida ou já passada vira a data padrão (hoje ou a data que
 * estava aberta, se não tiver passado).
 */
function lerDataInicio(
  data: string | null,
  hoje: DataCivil,
  dataPadrao: DataCivil,
): string {
  const limpa = data?.trim() ?? "";
  if (ehDataCivil(limpa) && limpa >= hoje) return limpa;
  return dataPadrao >= hoje ? dataPadrao : hoje;
}
