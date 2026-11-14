// API do Gemini falsa para os testes de ponta a ponta (meta por texto,
// D-069). O app de teste aponta GEMINI_URL_BASE para cá: o CI não gasta a
// cota nem depende da rede, e o código de produção não tem "modo de teste".
import http from "node:http";

const PORTA = Number(process.env.PORTA_API_FALSA ?? 3101);

const NEUTRO = {
  entendeu: true,
  titulo: "",
  tipo: "binaria",
  valorAlvo: null,
  unidade: null,
  frequencia: "diaria",
  diasSemana: null,
  intervaloDias: null,
  horario: null,
  dataInicio: null,
};

/** Respostas fixas pela frase enviada. */
const RESPOSTAS = {
  "beber 2L de água de segunda a sexta": {
    ...NEUTRO,
    titulo: "Beber água",
    tipo: "numerica",
    valorAlvo: 2,
    unidade: "L",
    frequencia: "semanal",
    diasSemana: [1, 2, 3, 4, 5],
  },
  "correr 5 por dia": {
    ...NEUTRO,
    titulo: "Correr",
    tipo: "numerica",
    valorAlvo: 5,
    unidade: null,
  },
  "qual a capital da França?": { ...NEUTRO, entendeu: false },
};

http
  .createServer((req, res) => {
    if (req.method === "GET") return res.end("ok");
    let corpo = "";
    req.on("data", (pedaco) => (corpo += pedaco));
    req.on("end", () => {
      const pedido = JSON.parse(corpo);
      const mensagem = pedido.contents?.[0]?.parts?.[0]?.text ?? "";
      const frase = /<frase>([\s\S]*)<\/frase>/.exec(mensagem)?.[1] ?? "";
      const rascunho = RESPOSTAS[frase];
      if (!rascunho) {
        res.statusCode = 503;
        res.setHeader("content-type", "application/json");
        return res.end(
          JSON.stringify({ error: { code: 503, message: "indisponível" } }),
        );
      }
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: "model",
                parts: [{ text: JSON.stringify(rascunho) }],
              },
              finishReason: "STOP",
            },
          ],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 },
        }),
      );
    });
  })
  .listen(PORTA);
