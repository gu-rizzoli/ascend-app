import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { usoIa } from "@/db/schema";
import type { DataCivil } from "@/domain/datas";

/**
 * Limite de uso da meta por texto (D-069). A cota gratuita do Gemini é do
 * projeto inteiro, não de cada pessoa: o limite pessoal impede que uma conta
 * gaste a cota das outras, e o geral mantém o total do dia abaixo da cota.
 */
export const LIMITE_POR_PESSOA = 20;
// Abaixo da cota diária do plano gratuito, que o Google mostra no AI Studio e
// pode mudar. Ajustar aqui se a cota do projeto for menor.
export const LIMITE_GERAL = 200;

export type Reserva = "ok" | "limite_pessoal" | "limite_geral";

/**
 * Reserva uma interpretação antes de chamar a API, num único comando: duas
 * abas ao mesmo tempo não passam do limite pessoal. O limite geral é
 * aproximado sob concorrência, o que basta para proteger a cota.
 */
export async function reservarUsoIa(
  usuarioId: string,
  data: DataCivil,
  limites = { pessoal: LIMITE_POR_PESSOA, geral: LIMITE_GERAL },
): Promise<Reserva> {
  const { rows } = await db().execute<{ chamadas: number }>(sql`
    insert into uso_ia (usuario_id, data, chamadas)
    select ${usuarioId}, ${data}, 1
    where (select coalesce(sum(chamadas), 0) from uso_ia where data = ${data})
      < ${limites.geral}
    on conflict (usuario_id, data) do update
      set chamadas = uso_ia.chamadas + 1
      where uso_ia.chamadas < ${limites.pessoal}
    returning chamadas
  `);
  if (rows.length > 0) return "ok";

  // Nada reservado: descobre qual dos dois limites barrou.
  const [meu] = await db()
    .select({ chamadas: usoIa.chamadas })
    .from(usoIa)
    .where(and(eq(usoIa.usuarioId, usuarioId), eq(usoIa.data, data)));
  return (meu?.chamadas ?? 0) >= limites.pessoal
    ? "limite_pessoal"
    : "limite_geral";
}

/** Devolve a reserva quando a API falhou sem responder (cota, tempo, rede). */
export async function devolverUsoIa(
  usuarioId: string,
  data: DataCivil,
): Promise<void> {
  await db()
    .update(usoIa)
    .set({ chamadas: sql`greatest(${usoIa.chamadas} - 1, 0)` })
    .where(and(eq(usoIa.usuarioId, usuarioId), eq(usoIa.data, data)));
}
