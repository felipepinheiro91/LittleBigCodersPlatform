# Portal do aluno

- Entrada: `/aluno` no mesmo host da plataforma, sem mudança de DNS.
- Código inédito e válido: o aluno informa nome, série e escola; a última opção,
  **Outro**, usa o cadastro avulso existente (sem escola ou matrícula automática).
- Código vinculado: entra direto na conta. A expiração do acesso ao conteúdo do
  primeiro livro não expira o login. Desativar o código ou o acesso vinculado impede
  novos logins com aquele código; sessões já emitidas obedecem à validade da sessão.
- No painel, **Adicionar um novo livro** vincula o código inédito à conta atual
  sem mudar o cadastro ou o histórico. Não há mesclagem automática de contas.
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
dos endpoints de entrada, cadastro ou vínculo. A migração cria apenas a nova
tabela; não emite códigos, não muda contas e não mexe em conteúdo. Se precisar
voltar o aplicativo após emissão, preserve a tabela (reverter a migration apaga
os registros dos códigos emitidos).
