# Finanças Pessoais

Aplicação pessoal para controle de patrimônio, receitas, despesas, cartões de crédito, investimentos e metas. Projetada como PWA: funciona no computador, no Android e no iOS a partir de uma única base de código.

> **Status:** Fase 1 implementada (domínio, cartões, patrimônio, persistência e testes de consistência). Interface financeira na Fase 2.

## Requisitos

- Node.js 20.19 ou superior (ou 22+)
- npm

## Instalação

```bash
git clone https://github.com/devrgomes/APP_FinancasPessoais.git
cd APP_FinancasPessoais
npm install
```

## Execução

```bash
npm run dev       # servidor de desenvolvimento
npm run build     # verificação de tipos e build de produção
npm run preview   # serve o build localmente
npm run typecheck # apenas verificação de tipos
npm run test      # testes automatizados
```

Para testar no celular na mesma rede, use `npm run dev -- --host` e abra o endereço de rede exibido no terminal.

## Estrutura

A aplicação é organizada em camadas, com dependências em uma única direção:

```
src/
  interface/        telas e componentes (React)
  servicos/         casos de uso (ex.: registrar despesa, pagar fatura)
  dominio/          regras de negócio puras, sem React e sem banco
  repositorios/     interfaces de persistência
  persistencia/     adaptadores: IndexedDB (protótipo) e Supabase (futuro)
  dados-ficticios/  dados de demonstração
```

A interface depende dos serviços e do domínio; o domínio não depende de nada externo. Trocar o armazenamento local por um backend exige apenas um novo adaptador em `persistencia/`.

## Privacidade e segurança

- Nenhuma credencial, senha bancária ou dado financeiro real é versionado.
- Arquivos de backup (`*.backup.json`, `backups/`, `exports/`) estão no `.gitignore`.
- Variáveis de ambiente ficam em `.env` local, que não é versionado. Use `.env.example` como modelo quando necessário.

## Pendências conhecidas

- Ícones PNG (192, 512 e 180 px para iOS) ainda não criados; o protótipo usa SVG.
- Interface financeira (telas) e dados fictícios: Fase 2.
- Adaptador IndexedDB sem teste automatizado (exige navegador): validar manualmente.
- Ícones PNG para iOS e Android (ver Fase 0).
