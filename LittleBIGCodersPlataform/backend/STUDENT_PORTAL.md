# Portal do aluno

- Entrada: `/aluno` no mesmo host da plataforma, sem mudança de DNS.
- Primeiro informe o código, depois o e-mail. Não são enviados links nem mensagens.
- Para uma conta nova, o aluno registra nome, série e escola. A última opção,
  **Outro**, usa o cadastro avulso (sem escola ou matrícula automática).
- Para um código que já pertence à conta, informe o e-mail cadastrado e o painel
  abre sem senha. O código antigo continua servindo para entrar após a validade
  do conteúdo. Desativar o código ou o acesso impede novos logins por ele.
- Para unir um código novo a uma conta existente fora da sessão, informe um
  código anterior dessa mesma conta. O e-mail identifica a conta, mas sozinho
  não autentica. Não se mesclam cadastros distintos nem se transferem livros.
- Para um aluno já logado, **Adicionar um novo livro** só pede o código novo.
- O e-mail do portal é um identificador não verificado, separado do endereço
  de conta usado por outros logins. Não serve para recuperação de senha.
- Login por senha de professores, administração e usuários legados permanece
  disponível. Códigos antigos de `BookAccess` nunca viram credenciais por migração.

## Emissão para a gráfica

Em um ambiente já migrado, emita o lote para o ID correto do livro. Exemplo com
datas e ID ilustrativos:

```sh
umask 077
python manage.py issue_book_codes --book 123 --from 2027-01-01 --until 2027-12-31 --quantity 30 > codigos-lote.txt
```

Cada linha é um código diferente, mostrado somente na emissão. A base guarda um
resumo, não o código impresso. Mantenha o arquivo fora do Git, logs e canais
públicos. Imprima dentro do livro ou sob raspadinha; quem tem um código ativo
consegue entrar na conta. Entregue apenas à gráfica autorizada. Prefira um lote
fictício em homologação antes da impressão real.

O admin Django lista os lotes por livro e permite revogar códigos individuais pela
linha de cadastro. Antes de liberar em produção, confirme HTTPS e limitação de
taxa no proxy para tráfego público: o limite da aplicação é por origem observada
no backend e por processo (cache local). Não registre corpos de requisições
dos endpoints de entrada, cadastro ou vínculo. As migrações adicionam a tabela dos códigos e um campo opcional no aluno; não emitem códigos e não alteram conteúdo. No rollback do aplicativo, preserve as duas migrações para não perder vínculos já feitos.

### Emissão pelo painel da plataforma

Em **Cadastros → Códigos dos livros**, selecione o livro ativo, a quantidade
(de 1 a 100) e a validade. O sistema gera um código por exemplar. Baixe o
CSV privado assim que os códigos aparecerem; a plataforma não guarda os códigos
em texto nem permite consultar o lote emitido depois que a tela é fechada.
