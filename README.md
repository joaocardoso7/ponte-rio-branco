# Controle da Ponte Rio Branco

Sistema web para controle financeiro da obra comunitária da ponte de madeira sobre o Rio Branco, em Grandes Rios/PR. Registra entradas, saídas e contas a pagar, com saldo e extrato acessíveis a toda a comunidade pelo celular.

**Site:** [ponte-rio-branco.vercel.app](https://ponte-rio-branco.vercel.app)

## Contexto

A ponte suspensa sobre o Rio Branco, com 61 metros, caiu e suas cabeceiras ficaram inutilizadas. Sem recursos municipais para uma ponte definitiva, a comunidade organizou um mutirão, com apoio da prefeitura, para construir uma ponte de madeira de aproximadamente 25 metros ao lado da antiga, restabelecendo a passagem de veículos e do caminhão de leite.

A obra envolve recursos de diversas origens — doações, materiais, diárias, combustível — e exige prestação de contas transparente. Este sistema substitui a planilha de pagamentos: todos consultam o mesmo caixa, atualizado em tempo real, e quem tem o PIN registra as movimentações pelo celular. A interface foi projetada para usuários leigos em tecnologia, com botões grandes, linguagem simples e poucos campos por tela.

## Funcionalidades

- Registro de entradas e saídas, com valor, descrição, categoria, responsável e data
- Categorias predefinidas: doação, material/madeira, ferragens, combustível/diesel, diária/mão de obra, transporte, alimentação e outros
- Saldo em caixa e totais de entradas e saídas
- Contas a pagar, com vencimento opcional, edição e baixa que gera automaticamente o lançamento de saída correspondente
- Extrato completo, com busca e filtro por tipo de movimentação
- Resumo financeiro por categoria
- Exportação do extrato em CSV
- Edição e exclusão de registros, com confirmação
- Lixeira com restauração e histórico completo de alterações: nada é apagado de verdade, e toda criação, edição, exclusão, restauração e baixa fica registrada com o estado anterior e o posterior
- PIN para alterações: a consulta ao saldo, ao extrato, aos apagados e ao histórico é pública para quem tem o link, mas registrar, editar, excluir, restaurar e dar baixa exige um PIN, conferido no servidor

O acesso é feito por link, sem cadastro de usuários, adequado ao contexto de uma comunidade pequena, em que a transparência das contas é o objetivo principal. O PIN de alterações é definido pela variável de ambiente `CAIXA_PIN`; sem ela, as alterações também ficam liberadas.

## Tecnologias

| Tecnologia | Uso |
| --- | --- |
| TypeScript | Linguagem do projeto, no cliente e no servidor |
| Next.js (App Router) | Framework web, rotas e renderização no servidor |
| React | Interface do usuário |
| Tailwind CSS | Estilização |
| Zod | Validação dos dados recebidos |
| Drizzle ORM | Modelagem e acesso ao banco de dados |
| PostgreSQL (Neon) | Banco de dados |
| Vercel | Hospedagem e deploy contínuo |

## Como funciona

Os formulários da interface chamam Server Actions do Next.js, que conferem o PIN de alterações (variável `CAIXA_PIN`, validada no servidor com cookie de sessão httpOnly), validam os dados com Zod e persistem os registros no PostgreSQL por meio do Drizzle ORM. A página inicial é renderizada no servidor a partir dos dados atuais, de modo que qualquer acesso exibe o caixa atualizado. Valores monetários são armazenados em centavos, como inteiros, para evitar erros de arredondamento. A baixa de uma conta a pagar executa a inserção da saída e a baixa da pendência em uma única operação. A exclusão é lógica (soft delete): o registro sai das listas e do saldo, mas permanece no banco, pode ser restaurado pela área de apagados e todas as alterações são gravadas em uma tabela de histórico com os dados antes e depois. O deploy é contínuo: cada push na branch `main` publica automaticamente uma nova versão na Vercel.

## Estrutura do projeto

```
ponte-rio-branco/
├── app/
│   ├── page.tsx              # Página inicial
│   ├── layout.tsx            # Layout geral
│   ├── actions.ts            # Server Actions (lançamentos e pendências)
│   ├── globals.css           # Estilos globais
│   └── api/extrato/route.ts  # Exportação do extrato em CSV
├── components/
│   └── Caixa.tsx             # Interface principal
├── lib/
│   ├── schema.ts             # Tabelas do banco de dados
│   ├── db.ts                 # Conexão com o banco
│   ├── categorias.ts         # Categorias de movimentação
│   ├── pin.ts                # PIN para alterações no caixa
│   └── formatar.ts           # Formatação de valores e datas
├── drizzle.config.ts
└── package.json
```

## Como rodar localmente

Requer Node.js 20 ou superior e um banco PostgreSQL acessível.

```bash
git clone https://github.com/joaocardoso7/ponte-rio-branco.git
cd ponte-rio-branco
npm install
cp .env.example .env   # defina DATABASE_URL e, se quiser, CAIXA_PIN
npm run db:push
npm run dev
```

## Autor

**João Vitor Cardoso da Silva** — [github.com/joaocardoso7](https://github.com/joaocardoso7)

## Licença

Distribuído sob a licença [MIT](LICENSE).
