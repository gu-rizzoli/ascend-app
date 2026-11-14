import type { RascunhoMeta } from "@/domain/meta-por-texto";

/**
 * Correção da avaliação da meta por texto: compara, campo a campo, o que o
 * modelo devolveu com o gabarito de evals/metas-por-texto.json. O título não
 * é corrigido (há muitas formas certas de escrever); os outros campos sim.
 */

export type Esperado = {
  entendeu: boolean;
  tipo?: RascunhoMeta["tipo"];
  valorAlvo?: number | null;
  // Qualquer grafia da lista vale, sem diferenciar maiúsculas.
  unidade?: string[];
  frequencia?: RascunhoMeta["frequencia"];
  diasSemana?: number[];
  intervaloDias?: number | null;
  horario?: string | null;
  dataInicio?: string | null;
};

export type CampoCorrigido = keyof Esperado;
export type Correcao = { campo: CampoCorrigido; ok: boolean }[];

const normalizar = (t: string) =>
  t.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function corrigir(esperado: Esperado, obtido: RascunhoMeta): Correcao {
  const correcao: Correcao = [
    { campo: "entendeu", ok: obtido.entendeu === esperado.entendeu },
  ];
  // Frase que não é meta: só importa ter recusado.
  if (!esperado.entendeu) return correcao;

  const conferir = (campo: CampoCorrigido, ok: boolean) => {
    if (esperado[campo] !== undefined) correcao.push({ campo, ok });
  };
  conferir("tipo", obtido.tipo === esperado.tipo);
  conferir("valorAlvo", obtido.valorAlvo === esperado.valorAlvo);
  conferir(
    "unidade",
    (esperado.unidade ?? [])
      .map(normalizar)
      .includes(normalizar(obtido.unidade ?? "")),
  );
  conferir("frequencia", obtido.frequencia === esperado.frequencia);
  conferir(
    "diasSemana",
    [...new Set(obtido.diasSemana ?? [])].sort().join() ===
      [...(esperado.diasSemana ?? [])].sort().join(),
  );
  conferir("intervaloDias", obtido.intervaloDias === esperado.intervaloDias);
  conferir("horario", normalizarHorario(obtido.horario) === esperado.horario);
  conferir("dataInicio", (obtido.dataInicio ?? null) === esperado.dataInicio);
  return correcao;
}

/** "7:00" e "07:00" são o mesmo horário. */
function normalizarHorario(h: string | null): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h?.trim() ?? "");
  return m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null;
}

/** Mediana, para a latência. */
export function mediana(valores: number[]): number {
  if (valores.length === 0) return 0;
  const o = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(o.length / 2);
  return o.length % 2 ? o[meio]! : (o[meio - 1]! + o[meio]!) / 2;
}
