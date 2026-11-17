"use server";

import { headers } from "next/headers";

import { ehDataCivil, hoje, type DataCivil } from "@/domain/datas";
import type { CamposNovaMeta } from "@/domain/metas";
import { esquemaTextoMeta, rascunhoParaCampos } from "@/domain/meta-por-texto";

import { iaDisponivel, interpretarMeta } from "./ia/interpretar-meta";
import { exigirUsuario } from "./sessao";
import { devolverUsoIa, LIMITE_POR_PESSOA, reservarUsoIa } from "./uso-ia";

/**
 * O que a tela de Nova meta recebe. `contador` muda a cada preenchimento para
 * a tela recriar o formulário com os valores novos.
 */
export type EstadoMetaPorTexto = {
  texto?: string;
  erro?: string;
  campos?: CamposNovaMeta;
  camposComProblema?: (keyof CamposNovaMeta)[];
  contador?: number;
};

const MENSAGEM_FALHA =
  "Não consegui interpretar agora. Preencha os campos abaixo.";

/**
 * Meta por texto (D-069): confere a sessão, a frase e o limite do dia, pede o
 * rascunho ao modelo e devolve os campos do formulário. Não grava a meta: a
 * pessoa ainda confere e toca em Salvar, que passa por `criarMeta`.
 */
export async function interpretarTextoDaMeta(
  anterior: EstadoMetaPorTexto,
  form: FormData,
): Promise<EstadoMetaPorTexto> {
  const usuario = await exigirUsuario();
  const bruto = form.get("texto");
  const texto = typeof bruto === "string" ? bruto : "";
  const contador = anterior.contador ?? 0;

  if (!iaDisponivel()) return { texto, erro: MENSAGEM_FALHA, contador };

  const lido = esquemaTextoMeta.safeParse(texto);
  if (!lido.success) {
    return { texto, erro: lido.error.issues[0]!.message, contador };
  }

  const dataHoje = hoje();
  const pedida = form.get("dataAberta");
  const dataAberta =
    typeof pedida === "string" && ehDataCivil(pedida)
      ? (pedida as DataCivil)
      : dataHoje;

  let reserva: Awaited<ReturnType<typeof reservarUsoIa>>;
  try {
    reserva = await reservarUsoIa(usuario.id, dataHoje);
  } catch (erro) {
    // Ex.: chave já configurada num deploy cujo banco ainda não tem a tabela
    // uso_ia. Sem o limite garantido, não chama o modelo.
    console.error("uso_ia indisponível", erro);
    return { texto, erro: MENSAGEM_FALHA, contador };
  }
  if (reserva === "limite_pessoal") {
    return {
      texto,
      erro: `Você usou as ${LIMITE_POR_PESSOA} interpretações de hoje. Preencha os campos abaixo.`,
      contador,
    };
  }
  if (reserva === "limite_geral") {
    return {
      texto,
      erro: "O preenchimento automático atingiu o limite de hoje. Preencha os campos abaixo.",
      contador,
    };
  }

  const resultado = await interpretarMeta(lido.data, dataHoje);
  if (!resultado.ok) {
    // Sem resposta útil por causa do serviço: a vaga volta para a pessoa.
    if (["cota", "tempo", "erro"].includes(resultado.falha)) {
      await devolverUsoIa(usuario.id, dataHoje).catch(() => {});
    }
    // DIAGNÓSTICO TEMPORÁRIO: só nas prévias do Netlify, mostra o motivo.
    const host = (await headers()).get("host") ?? "";
    if (host.startsWith("deploy-preview-")) {
      const chave = process.env.GEMINI_API_KEY ?? "";
      return {
        texto,
        erro: `${MENSAGEM_FALHA} [${resultado.falha}; chave com ${chave.length} caracteres, começa com AQ.: ${chave.startsWith("AQ.")}; ${resultado.motivo ?? ""}]`,
        contador,
      };
    }
    return { texto, erro: MENSAGEM_FALHA, contador };
  }

  const convertido = rascunhoParaCampos(
    resultado.rascunho,
    dataHoje,
    dataAberta,
  );
  if (convertido.tipo === "nao_entendeu") {
    return {
      texto,
      erro: "Não entendi isso como uma meta. Tente algo como “ler 20 páginas todo dia”.",
      contador,
    };
  }
  return {
    texto,
    campos: convertido.campos,
    camposComProblema: convertido.camposComProblema,
    contador: contador + 1,
  };
}
