"use client";

import { useActionState } from "react";

import type { DataCivil } from "@/domain/datas";
import { TEXTO_MAXIMO } from "@/domain/meta-por-texto";
import type { Frequencia } from "@/domain/recorrencia";
import { interpretarTextoDaMeta } from "@/server/acoes-ia";

import { FormularioNovaMeta } from "./formulario";

type Props = {
  dataAberta: DataCivil;
  hoje: DataCivil;
  frequenciaInicial: Frequencia;
  voltar: string;
  projetos: { id: string; nome: string }[];
};

/**
 * Nova meta com o atalho da meta por texto (D-069): a frase preenche o
 * formulário de sempre, que a pessoa confere antes de salvar.
 */
export function NovaMetaPorTexto(props: Props) {
  const [estado, acao, interpretando] = useActionState(
    interpretarTextoDaMeta,
    {},
  );

  return (
    <>
      <form
        action={acao}
        className="bg-superficie mt-4 flex flex-col gap-2 rounded-xl border border-neutral-200 p-3"
      >
        <input type="hidden" name="dataAberta" value={props.dataAberta} />
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Descreva sua meta</span>
          <textarea
            name="texto"
            rows={2}
            maxLength={TEXTO_MAXIMO}
            autoFocus
            defaultValue={estado.texto}
            placeholder="Ex.: beber 2L de água de segunda a sexta"
            aria-describedby="por-texto-aviso"
            className="focus:border-acento rounded-lg border border-neutral-300 px-3 py-2.5 text-base outline-none"
          />
        </label>
        <span id="por-texto-aviso" className="text-xs text-neutral-500">
          O texto vai para o Google Gemini, só para preencher os campos. Não
          escreva dados pessoais.
        </span>
        {estado.erro && (
          <p role="alert" className="text-sm text-red-700">
            {estado.erro}
          </p>
        )}
        {estado.campos && !interpretando && (
          <p role="status" className="text-acento-forte text-sm font-medium">
            Preenchi os campos abaixo. Confira antes de salvar.
          </p>
        )}
        <button
          type="submit"
          disabled={interpretando}
          className="border-acento text-acento-forte self-start rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {interpretando ? "Preenchendo…" : "Preencher"}
        </button>
      </form>

      <FormularioNovaMeta
        // Cada preenchimento recria o formulário com os valores novos.
        key={estado.contador ?? 0}
        {...props}
        inicial={estado.campos}
        aConferir={estado.camposComProblema}
        focarTitulo={false}
      />
    </>
  );
}
