# Controle Financeiro

Código-fonte da versão `183c594`.

## Rodar localmente

Instale o Node.js 22.12 ou superior. Extraia o ZIP, abra um terminal na pasta `controle-financeiro` e execute:

```sh
npm ci
npm exec -- vite
```

Abra o endereço exibido no terminal. Para gerar o build de produção, use `npm run build`. O resultado fica em `dist/`.

## Importar orçamento

O primeiro acesso abre a tela de importação. Use **Baixar template (.xlsx)** ou o arquivo `Template_Controle_Financeiro.xlsx` incluído no ZIP. Preencha o saldo inicial no Resumo e as despesas na outra aba. Selecione o arquivo, confira o mês de referência e clique em **Importar mês**.

O painel também aceita a planilha com a aba **Orçamento** e arquivos exportados pelo painel. Os lançamentos ficam no navegador, por endereço. A primeira abertura da versão atual migra os meses já preenchidos na versão anterior.
