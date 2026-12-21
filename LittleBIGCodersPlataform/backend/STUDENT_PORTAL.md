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

## Entrada por e-mail (sem senha)

Com o modo de e-mail ativo, `/aluno` começa pelo código do livro e depois pede
só o e-mail. O link de 15 minutos confirma a posse da caixa de entrada. Um
aluno já cadastrado vai ao painel, vinculando um código inédito à conta. No
primeiro acesso, conclui o formulário sem repetir o código. O painel também
permite adicionar outros livros. Não se mesclam
duas contas existentes. Alunos do piloto que entravam só por código podem
associar um e-mail confirmado usando o código anterior no primeiro cadastro,
sem perder o histórico.

Ativação operacional: depois de aplicar a migração, configure **somente nos
segredos do serviço** `STUDENT_EMAIL_LOGIN_ENABLED=1`,
`STUDENT_PORTAL_URL=https://plataforma.littlebigcoders.com.br/aluno`,
`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` e
`DEFAULT_FROM_EMAIL`. A porta 465 usa TLS implícito; outras portas usam STARTTLS.
Valide na VPS com uma caixa controlada antes de anunciar o fluxo. Não registre
corpos de requisição ou links de entrada. Configure proteção de taxa no proxy e
execute periodicamente `python manage.py prune_student_email_challenges` para
não reter endereços de tentativas antigas. Desligar a opção volta ao portal
por código sem tocar nas contas, livros ou histórico.
