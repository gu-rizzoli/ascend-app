# Ascend

App pessoal para metas diárias, foco em projetos e registro de treinos de musculação. Web, mobile-first, em português.

**No ar:** [ascend-mvp.netlify.app](https://ascend-mvp.netlify.app) (crie uma conta para testar; o primeiro acesso pode levar alguns segundos enquanto o banco acorda).

<p>
  <img src="docs/imagens/hoje-claro.png" alt="Tela Hoje no tema claro, com metas do dia e progresso" width="250">
  <img src="docs/imagens/treino-escuro.png" alt="Registro de treino no tema escuro, com busca de exercícios por grupo muscular" width="250">
  <img src="docs/imagens/historico-escuro.png" alt="Histórico no tema escuro, com calendário de conclusão e estatísticas" width="250">
</p>

## O que o app faz

- **Hoje:** as metas do dia, binárias (feito/não feito) ou numéricas (ex.: 1.500 de 2.000 ml), com a taxa de conclusão do dia. Dá para navegar para dias passados e futuros.
- **Recorrência:** metas todo dia, em dias da semana escolhidos ou só numa data. Editar, pausar ou excluir vale "só neste dia" ou "deste dia em diante", sem reescrever o passado.
- **Encerramento do dia:** à meia-noite de Brasília o dia fecha sozinho e o que ficou pendente vira "não concluída". Um dia encerrado pode ser corrigido, e a correção fica marcada.
- **Projetos:** um projeto atual em destaque na tela Hoje, com próximo passo e metas ligadas a ele.
- **Treinos:** registro série por série, catálogo com 81 exercícios por grupo muscular, modelos de treino e histórico de cada exercício.
- **Histórico:** calendário com a conclusão de cada dia, lista filtrável e estatísticas básicas.
- **Conta:** cadastro com e-mail e senha, edição dos dados e temas claro e escuro.

## IA no produto: meta por texto

Em "Nova meta", a pessoa pode descrever a meta numa frase, como *"beber 2L de água de segunda a sexta"*. Um modelo de linguagem (Gemini) transforma a frase na estrutura que o app já usa (tipo, alvo, unidade, frequência, dias, horário e data), e o formulário de sempre aparece preenchido. Nada é salvo antes de a pessoa conferir e tocar em Salvar.

<p><img src="docs/imagens/meta-por-texto.png" alt="Nova meta: a frase 'beber 2L de água de segunda a sexta' preencheu título, tipo numérico, alvo 2 L e os dias de segunda a sexta" width="250"></p>

```mermaid
flowchart LR
  A[Frase] --> B[Server Action<br>sessão e limite diário]
  B --> C[Gemini<br>saída estruturada]
  C --> D[Zod + regra do<br>formulário manual]
  D --> E[Formulário preenchido]
  E -->|pessoa confere e salva| F[(PostgreSQL)]
```

| Peça | Arquivo |
| --- | --- |
| Formato da resposta e conversão para o formulário (regra pura) | [`src/domain/meta-por-texto.ts`](src/domain/meta-por-texto.ts) |
| Única chamada ao modelo | [`src/server/ia/interpretar-meta.ts`](src/server/ia/interpretar-meta.ts) |
| Limite de uso por pessoa e por dia | [`src/server/uso-ia.ts`](src/server/uso-ia.ts) |
| Server Action e tela | [`src/server/acoes-ia.ts`](src/server/acoes-ia.ts), [`por-texto.tsx`](src/app/(app)/metas/novo/por-texto.tsx) |
| Avaliação com 30 frases | [`evals/`](evals) |

**Decisões técnicas**

- **Saída estruturada em vez de texto livre.** O esquema Zod da resposta vira o JSON Schema enviado à API (`responseJsonSchema`), e a resposta é validada de novo com o mesmo esquema. Depois ainda passa pela regra do formulário manual (`esquemaNovaMeta`). São três barreiras antes de qualquer valor chegar à tela.
- **O modelo propõe, a pessoa decide.** O modelo não tem caminho para o banco: ele só preenche o formulário. Campos que ele não conseguiu completar (ex.: alvo sem unidade) ficam destacados em vez de inventados. Uma frase que não é meta recebe "não entendi".
- **Custo zero, com as consequências tratadas.** O app usa o plano gratuito da API do Gemini. Nesse plano o Google pode usar o que é enviado para melhorar os produtos dele, então só a frase e a data de hoje vão para o modelo, nunca dados da conta, e o campo avisa para não escrever dados pessoais.
- **Cota dividida entre as contas.** A cota gratuita é do projeto inteiro. Cada pessoa tem até 20 interpretações por dia e há um teto diário geral, controlados por um único `INSERT ... ON CONFLICT` no PostgreSQL (atômico mesmo com pedidos simultâneos).
- **Falha não quebra o fluxo.** Cota esgotada, demora acima de 7 s, bloqueio de segurança ou JSON fora do esquema viram a mesma mensagem curta, e o formulário manual continua funcionando. Quando a falha é do serviço, a vaga do limite volta para a pessoa. Sem a chave, o campo nem aparece.
- **Provedor isolado.** Só um arquivo conhece o SDK; trocar de modelo é uma variável de ambiente, e trocar de provedor não mexe no resto.
- **Observabilidade sem vazar dados.** O log de cada chamada tem modelo, tokens, duração e resultado, nunca a frase.

**Como é testado**

- Testes unitários da conversão e da chamada com o SDK trocado por um falso, cobrindo resposta cortada, fora do esquema, bloqueada, tempo esgotado e cota esgotada.
- Testes do limite contra um PostgreSQL real, incluindo pedidos simultâneos.
- Playwright contra uma API do Gemini falsa ([`e2e/api-falsa.mjs`](e2e/api-falsa.mjs)): o CI não gasta cota nem depende da rede.
- **Avaliação com a API real** (`pnpm eval:ia`): 30 frases em português com gabarito, incluindo casos difíceis ("dia sim, dia não", "3x por semana", "meio litro", "amanhã", datas por extenso, frases que não são metas e uma tentativa de injeção de instrução). A correção é campo a campo.

Resultado da avaliação em 17/11/2026, no plano gratuito do Gemini, chamando uma frase por vez:

| Modelo | Frases totalmente certas | Latência mediana | Falhas da API |
| --- | --- | --- | --- |
| `gemini-3.1-flash-lite` (em produção) | 29 de 30 (97%) | 1,1 s | 1 |
| `gemini-3.5-flash` | 12 de 30 (40%) | 3,1 s | 18 (cota por minuto e tempo limite de 7 s) |

No `gemini-3.1-flash-lite`, todos os campos respondidos vieram certos. A única falha foi um erro passageiro da API (repetida depois, a mesma frase, uma tentativa de injeção de instrução, voltou corretamente como "não é uma meta" em 3 de 3 chamadas). Quando a API falha, a tela cai no formulário manual. O `gemini-3.5-flash` acertou tudo o que respondeu, mas no plano gratuito passa do tempo limite e da cota por minuto. Por isso o modelo menor ficou em produção. O detalhe de cada frase está em [`evals/resultados/`](evals/resultados/).

## Destaques técnicos

- **Regras de negócio isoladas** em `src/domain`: funções puras, sem banco e sem React, cobertas por testes unitários.
- **Datas sem armadilha de fuso:** datas civis são texto `AAAA-MM-DD` e coluna `date`; "que dia é hoje" é decidido num único lugar, no fuso `America/Sao_Paulo`. Instantes técnicos ficam em UTC.
- **Fechamento preguiçoso e idempotente:** não há cron. Ao abrir o app, os dias vencidos desde a última visita são fechados numa transação, controlados por `usuario.fechado_ate`.
- **Recorrência versionada:** cada mudança de regra cria uma nova versão com vigência, e as ocorrências futuras só vão para o banco quando alguém mexe nelas.
- **Autenticação própria:** senha com Argon2id, sessão em tabela com hash SHA-256 do token e cookie `HttpOnly`. Toda consulta filtra pelo usuário da sessão.
- **Histórico preservado:** chaves estrangeiras com `RESTRICT`/`SET NULL` e arquivamento em vez de exclusão.
- **Qualidade:** TypeScript estrito, 267 testes Vitest (regras e serviços contra um PostgreSQL real), 16 testes ponta a ponta com Playwright e CI no GitHub Actions em toda pull request.

## Stack

Next.js (App Router, Server Components e Server Actions) · TypeScript · PostgreSQL (Neon) · Drizzle ORM · Zod · API do Gemini (`@google/genai`) · date-fns · Tailwind CSS · Vitest · Playwright · Netlify

```text
src/app/      rotas (grupos (auth) e (app))
src/domain/   regras puras: datas, recorrência, vigência, fechamento, histórico
src/server/   serviços e Server Actions: transações e checagem de dono
src/db/       schema Drizzle, migrações e conexão
src/ui/       componentes reaproveitáveis
tests/        testes Vitest, espelhando src/
e2e/          testes Playwright
evals/        avaliação da meta por texto com a API real
```

## Como foi feito

O produto começou por uma especificação escrita antes do código: requisitos, fluxos, modelo de dados e navegação, todos em [`docs/produto`](docs/produto). Depois veio uma [arquitetura com backlog de 9 entregas](docs/tecnico/arquitetura.md), cada uma numa pull request revisada antes do merge.

Documentos principais:

- [Especificação do MVP (v0.4)](docs/produto/Ascend_Documentacao_Produto_MVP_v0.4.md)
- [Fluxos de Hoje e Metas](docs/produto/fluxos-metas.md) e [modelo de dados de Metas](docs/produto/modelo-dados-metas.md)
- [Projetos](docs/produto/projetos.md), [Treinos](docs/produto/treinos.md), [Histórico](docs/produto/historico.md) e [Navegação](docs/produto/navegacao.md)
- [Arquitetura técnica e backlog](docs/tecnico/arquitetura.md)

## Rodando localmente

Pré-requisitos: Node.js 22, pnpm 10 e um PostgreSQL (local ou Neon).

```bash
pnpm install
cp .env.example .env.local   # preencha DATABASE_URL (GEMINI_API_KEY é opcional)
pnpm db:migrate
pnpm dev                     # http://localhost:3000
```

| Comando | O que faz |
| --- | --- |
| `pnpm test` | Testes Vitest |
| `pnpm test:e2e` | Testes ponta a ponta (Playwright) |
| `pnpm eval:ia` | Avaliação da meta por texto com a API real (precisa de `GEMINI_API_KEY`) |
| `pnpm lint` / `pnpm typecheck` | ESLint e TypeScript |
| `pnpm format` | Prettier |
| `pnpm build` | Build de produção |
| `pnpm db:generate` | Gera uma migração a partir de `src/db/schema.ts` |
| `pnpm db:migrate` | Aplica as migrações (em produção roda no deploy) |

Os testes de `tests/server` gravam num PostgreSQL de verdade e só rodam com `DATABASE_URL_TESTE` apontando para um banco local já migrado; sem ela, são pulados:

```bash
DATABASE_URL=postgresql://localhost/ascend_teste pnpm db:migrate
DATABASE_URL_TESTE=postgresql://localhost/ascend_teste pnpm test
```
