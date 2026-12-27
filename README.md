# 🌉 Caixa da Ponte Rio Branco

Sistema online para controlar o dinheiro da obra comunitária da ponte de madeira sobre o Rio Branco: o que **entrou**, o que **saiu** e o que ainda **falta pagar** — com as contas à vista de toda a comunidade.

Desenvolvido por **[João Vitor Cardoso da Silva](https://github.com/joaocardoso7)**.

---

## A história

A ponte suspensa sobre o Rio Branco, na comunidade do sítio em Grandes Rios/PR, tinha 61 metros — e caiu inteira, com as cabeceiras inutilizadas. Uma ponte definitiva custaria milhões, dinheiro que a prefeitura não tinha.

A comunidade então se organizou: em mutirão, com apoio da prefeitura, decidiu construir uma ponte de madeira ao lado da antiga, com cerca de 25 metros, para a passagem de carros e do caminhão de leite.

Obra de comunidade envolve dinheiro de muita gente: doação, rifa, material, diária, diesel. Eu fiquei responsável pela planilha de pagamentos e percebi que planilha solta vira confusão e desconfiança. Então fiz este sistema: qualquer pessoa da comunidade lança pelo celular o que entrou ou saiu, e todo mundo vê o mesmo caixa, atualizado na hora. Transparência simples, sem depender de uma pessoa só anotar tudo.

## O que o sistema faz

Pensado para pessoas bem leigas em tecnologia: botões grandes, linguagem do dia a dia, poucos campos por tela — mas com visual caprichado e ótimo no celular.

- **⬇️ Entrou dinheiro / ⬆️ Saiu dinheiro** — dois botões grandes para anotar qualquer movimentação: valor, o que foi, tipo, quem entregou/recebeu e o dia.
- **Tipos prontos** para escolher: doação, material/madeira, ferragens, combustível/diesel, diária/mão de obra, transporte, alimentação e outros.
- **Quanto tem em caixa**, total que já entrou e total que já saiu, sempre na tela inicial.
- **⏳ Falta pagar** — área de contas pendentes (diária, material etc.), com valor, para quem é devido e vencimento opcional. Toda pendência pode ser corrigida ou apagada a qualquer momento. O botão **"Marcar como pago"** tira a conta das pendências e já lança a saída no caixa, sem precisar anotar duas vezes. O total que falta pagar aparece separado do saldo, com o aviso de quanto sobraria (ou faltaria) se pagar tudo agora.
- **📒 Extrato completo** com procura por nome/tipo e filtro (tudo / entrou / saiu). Qualquer anotação pode ser corrigida ou apagada (com confirmação).
- **📊 Resumo por tipo** — quanto entrou e saiu em cada categoria.
- **⬇️ Baixar planilha (CSV)** — para abrir no Excel ou Google Planilhas e prestar contas na reunião da comunidade.

O sistema começa vazio, sem nenhum dado de exemplo: é dinheiro real da comunidade.

## Stack — o que foi usado e por quê

| Peça | Para que serve |
| --- | --- |
| **TypeScript** | JavaScript com tipos. Ajuda a não errar campo: se um valor deveria ser número e chega texto, o editor avisa antes de o erro ir para o ar. |
| **Next.js (App Router) + React** | O framework que monta as páginas. O React constrói a tela por componentes reutilizáveis; o Next.js cuida de servir a página, das rotas e de rodar código no servidor. |
| **Tailwind CSS** | Estilo visual por classes utilitárias (`bg-rio-700`, `rounded-3xl`...), sem escrever CSS na mão para cada botão. As cores da identidade (verde-rio, marrom de madeira) estão em `app/globals.css`. |
| **Server Actions** | Funções que rodam no servidor, mas são chamadas direto dos botões da tela. É onde o lançamento é gravado no banco — o navegador nunca fala direto com o banco. |
| **Zod** | Conferência dos dados antes de salvar: valor maior que zero, descrição preenchida, categoria válida, data no formato certo. Se algo estiver errado, nada é gravado e a tela mostra o aviso em linguagem simples. |
| **Drizzle ORM** | Descreve as tabelas em TypeScript (`lib/schema.ts`) e monta as consultas SQL a partir disso, com tipos conferidos. Trocar de banco depois é quase só mudar a configuração. |
| **Postgres no Neon** | O banco de dados, hospedado de graça no [Neon](https://neon.tech). É um Postgres de verdade, acessível pela internet — necessário porque na Vercel cada acesso roda numa máquina temporária, então arquivo local (como SQLite) não persistiria. |
| **Vercel** | Onde o site fica no ar, de graça, com deploy automático a cada `git push` no GitHub. |

Detalhe importante: **dinheiro é guardado em centavos** (número inteiro). R$ 49,90 vira `4990` no banco. Assim nunca aparece erro de arredondamento de centavo, que é um problema clássico de guardar dinheiro como número decimal.

## Como funciona por dentro

O caminho de um lançamento, do toque no botão até aparecer na tela:

1. A pessoa toca em **"Entrou dinheiro"**, preenche o formulário e toca em **Salvar** (`components/Caixa.tsx`).
2. O formulário chama a Server Action `anotarLancamento` (`app/actions.ts`), que roda **no servidor**.
3. O **Zod** confere os dados (valor, descrição, categoria, pessoa, data). O valor digitado ("49,90", "1.234,56") é convertido para centavos.
4. O **Drizzle** grava a linha na tabela `lancamentos` do **Postgres no Neon**.
5. A página inicial é remontada no servidor (`app/page.tsx` busca lançamentos e pendências) e a tela mostra o saldo já atualizado — para todo mundo que abrir o link.

O **"Marcar como pago"** faz duas coisas juntas (em lote): insere a saída no caixa e apaga a pendência. Ou acontecem as duas, ou nenhuma — nunca fica conta paga sem saída lançada, nem saída lançada com a conta ainda pendente.

### Estrutura de pastas

```
ponte-rio-branco/
├── app/
│   ├── page.tsx            # página inicial (servidor: busca os dados)
│   ├── layout.tsx          # moldura de todas as páginas + rodapé com autoria
│   ├── actions.ts          # Server Actions: anotar, corrigir, apagar, marcar como pago
│   ├── globals.css         # Tailwind + cores da identidade (rio/madeira)
│   └── api/extrato/route.ts# gera a planilha CSV para baixar
├── components/
│   └── Caixa.tsx           # a tela: botões grandes, extrato, pendências, resumo
├── lib/
│   ├── schema.ts           # as tabelas do banco, descritas em TypeScript
│   ├── db.ts               # conexão com o Neon (lê a DATABASE_URL)
│   ├── categorias.ts       # tipos de lançamento (doação, madeira, diesel...)
│   └── formatar.ts         # formatar R$, ler valor digitado, formatar data
├── drizzle.config.ts       # configuração da ferramenta que cria as tabelas
├── .env.example            # modelo das variáveis de ambiente (sem segredo)
└── package.json            # dependências e comandos (dev, build, db:push...)
```

## Como rodar no seu computador

Pré-requisito: [Node.js](https://nodejs.org) instalado (versão 20 ou mais nova) e um banco Postgres — o gratuito do [Neon](https://neon.tech) serve perfeitamente.

```bash
# 1. Baixe o projeto e entre na pasta
git clone https://github.com/joaocardoso7/ponte-rio-branco.git
cd ponte-rio-branco

# 2. Instale as dependências
npm install

# 3. Configure o banco: copie o modelo e cole a sua DATABASE_URL
cp .env.example .env
#    (abra o .env e troque pela URL que o Neon te deu)

# 4. Crie as tabelas no banco (só na primeira vez)
npm run db:push

# 5. Rode o sistema
npm run dev
```

Abra <http://localhost:3000> no navegador. Sem a `DATABASE_URL` configurada, a página mostra um aviso amigável explicando o que falta, em vez de quebrar.

Comandos úteis:

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Roda o sistema para desenvolver, com atualização automática |
| `npm run build` | Gera a versão final, otimizada (a Vercel roda isso no deploy) |
| `npm run start` | Roda a versão final gerada pelo build |
| `npm run db:push` | Cria/atualiza as tabelas no banco a partir de `lib/schema.ts` |
| `npm run db:studio` | Abre uma tela para olhar os dados do banco |

## Como publicar (Neon + GitHub + Vercel)

1. **Banco no Neon** — crie uma conta gratuita em [neon.tech](https://neon.tech), crie um projeto/banco e copie a **connection string** (a `DATABASE_URL`, algo como `postgresql://usuario:senha@ep-....aws.neon.tech/...?sslmode=require`).
2. **Código no GitHub** — crie um repositório e suba esta pasta:
   ```bash
   git init
   git add .
   git commit -m "Caixa da Ponte Rio Branco: controle do dinheiro da obra"
   git branch -M main
   git remote add origin https://github.com/joaocardoso7/ponte-rio-branco.git
   git push -u origin main
   ```
   A `DATABASE_URL` de verdade **não** vai para o GitHub: o arquivo `.env` está no `.gitignore`, e só o `.env.example` (sem segredo) é versionado.
3. **Site na Vercel** — crie uma conta gratuita em [vercel.com](https://vercel.com) (dá para entrar com o próprio GitHub), clique em **Add New → Project**, importe o repositório e, antes de publicar, cadastre a variável de ambiente em **Environment Variables**: nome `DATABASE_URL`, valor = a connection string do Neon.
4. **Criar as tabelas** — uma única vez, do seu computador, com a mesma `DATABASE_URL` no `.env`: `npm run db:push`.
5. **Deploy** — clique em **Deploy** na Vercel. Ela roda o build e te entrega o link público para mandar no grupo da comunidade. Daí em diante, cada `git push` publica a versão nova automaticamente.

## ⚠️ Aviso honesto sobre acesso

Este sistema **não tem login nem senha**: quem tem o link pode ver o caixa, lançar, corrigir e apagar. Foi uma escolha consciente para a realidade da obra — pessoas leigas em tecnologia, comunidade pequena e de confiança, e transparência total das contas.

Se um dia isso deixar de ser suficiente, a melhoria natural é uma **senha de administrador** (só o responsável corrige/apaga; a comunidade continua lançando e vendo) ou login individual. Fica como melhoria futura.

## Licença

[MIT](LICENSE) © João Vitor Cardoso da Silva. Pode usar, copiar e adaptar — se ajudar outra comunidade a construir a ponte dela, melhor ainda. 🌉
