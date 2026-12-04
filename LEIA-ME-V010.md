# GameVault V0.10.0 — Social Beta (V0.9 + V0.10)

## Antes de instalar

Esta atualização foi construída sobre o ZIP V0.8 e o servidor protegido da beta no Render, não sobre o checkout atual da sua equipe. Faça backup dos arquivos locais e use uma branch separada. Se alguém alterou os mesmos arquivos, compare antes de substituir. Não publique na main ainda.

1. Pare o Node (`Ctrl+C`). Em Git Bash na raiz, execute `git status`, salve as alterações existentes e crie `git switch -c social-v010`.
2. Extraia os arquivos deste ZIP sobre a raiz do GameVault. Preserve **.env, .gitignore, data/, games.js, import-catalog.mjs**. Não reimporte os jogos. O arquivo `.env.example` contém somente nomes de variáveis e pode ser usado como referência, nunca substitua o `.env` real por ele.
3. `npm start` e abra `http://localhost:3000/#conta`. Sem Supabase configurado, a aba Conta informa modo local. O catálogo e o diário continuam disponíveis. A comunidade online não usa usuários fictícios.
4. Para verificar a versão: `http://localhost:3000/api/version`.
5. `npm test` valida as rotinas anteriores; `node test-social.mjs` executa o fluxo social com uma API simulada.

## Configuração do Supabase — pelo administrador responsável

Use um projeto de teste dedicado e separado do ambiente de produção. O responsável legal deve administrar a conta e revisar os termos: https://supabase.com/terms. Não contrate plano pago sem autorização.

1. No painel https://supabase.com/dashboard, crie um projeto de teste. No SQL Editor, execute **uma única vez** o arquivo completo `supabase-v010.sql`. Ele cria tabelas com prefixo `gv_`, políticas RLS e limites de publicação. Se o SQL retornar erro, pare e verifique antes de continuar; a migração está dentro de uma transação. Não execute sobre uma instalação existente sem revisar.
2. Em Connect ou Settings > API Keys, obtenha Project URL (https://...supabase.co) e a chave **publishable** (`sb_publishable_...`). Esta versão aceita somente esse tipo de chave, não a chave secret ou service_role. Nunca envie a senha do banco, token administrativo ou credenciais da Twitch a terceiros.
3. Adicione as linhas abaixo ao `.env` local (sem apagar as variáveis Twitch e PORT). No Render de teste, configure as mesmas variáveis em Environment. Mantenha `BETA_PASSWORD` com pelo menos 20 caracteres e o segredo Twitch seguro.

```env
SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

4. Authentication > URL Configuration: use como Site URL o endereço HTTPS real da beta e permita apenas as URLs exatas necessárias (`http://localhost:3000/` para teste local e o endereço HTTPS de teste com barra final). Não use curinga amplo. Mantenha confirmação de e-mail habilitada, autenticação por e-mail/senha e tamanho mínimo de senha de 12. Configure o envio de e-mails autorizado (SMTP de teste, se necessário); o remetente padrão do Supabase tem restrições e quotas. Configure CAPTCHA/limites apropriados e não exponha cadastro aberto a desconhecidos. O cadastro da interface solicita aprovação manual e não libera acesso por si só. Se a equipe preferir desativar inscrições, poderá provisionar contas manualmente e testar login; o formulário de cadastro então retornará erro até reativar.
5. Reinicie o servidor. Faça cadastro de uma conta de teste, confirme o e-mail, depois entre. Ela verá "Aguardando aprovação".
6. O administrador copia o UUID dessa conta em Authentication > Users (não é a senha) e aprova no SQL Editor:

```sql
insert into public.gv_members(user_id,approved)
values ('UUID-DO-USUARIO', true)
on conflict(user_id) do update set approved=true;
```

7. Clique em Verificar aprovação, crie um apelido fictício e mantenha o perfil privado até decidir compartilhar. Teste com uma segunda conta aprovada em outro navegador. Não use dados pessoais reais nas reviews e bios de teste. A equipe precisa revisar as denúncias e acompanhar as interações.

## Funcionalidades e limites

- Cadastro, login, logout, recuperação de senha via link do Supabase, aprovação manual e perfil com apelido e bio. O fluxo de e-mail real precisa ser testado.
- Diário, biblioteca, favoritos e listas permanecem privados. Cada conta tem uma chave de armazenamento local separada; a cópia na nuvem é manual em Conta > Enviar/Restaurar. Os dados anteriores de visitante só são copiados se o usuário pedir. Reviews locais são rascunhos privados, não são publicadas automaticamente. A revisão da cópia protege contra uma gravação concorrente desde a última verificação; sempre restaure antes de substituir a cópia de outro aparelho. O cache do navegador é local; não é armazenamento criptografado. Evite dispositivos compartilhados. Até 48 jogos não conhecidos são reconsultados ao importar/restaurar; metadados adicionais dependem do catálogo online.
- A Comunidade permite publicar, editar e excluir reviews online, seguir perfis, curtir, comentar, buscar apelidos, denunciar e bloquear. A visibilidade depende do perfil: privado por padrão; optar por visibilidade libera reviews e interações aos demais testadores aprovados. Não há mensagens privadas nem busca por e-mail. As reviews online possuem fluxo próprio, não entram automaticamente na média exibida no catálogo. A nota original continua de 0,5 a 5 e a apresentação usa inteiros. As avaliações detalhadas da biblioteca local são preservadas; publicação online oferece nota geral.
- Notificações consultam interações recentes sob demanda; não são push nem em tempo real. A consulta tem limites (40 reviews, 300 comentários e 1000 curtidas por lote); ainda não há paginação completa do feed. Contagens são do conjunto carregado, não totais globais. Não há compartilhamento público de listas, atividade de diário pública, nem ranking global ainda.
- Administração: Table Editor > gv_reports para revisar denúncias; administradores podem suspender contas em gv_members, remover conteúdo inadequado e excluir contas via Authentication > Users (FKs removem dados associados). Não há painel de moderação dedicado. Não dê acesso administrativo a testadores. Revise retenção/privacidade, exclusão, proteção de menores e termos antes de abrir ao público. Teste também RLS real e limites de escrita. Os títulos de jogos das publicações são informados pelo cliente; validação definitiva pelo catálogo ainda é pendente.
- SQL de aprovação/revogação: `update public.gv_members set approved=false where user_id='UUID-DO-USUARIO';`. Revogar aprovação bloqueia acesso aos dados sociais e privados por RLS; revogue sessões quando apropriado. Administrador deve responder às denúncias e solicitações de exclusão.

## Checklist obrigatório antes de publicar

- [ ] Conta sem aprovação não consegue ler ou gravar dados de outros usuários nem pela Data API.
- [ ] Visitante anônimo não consegue consultar nenhuma tabela gv_.
- [ ] A não consegue ler, editar ou excluir a biblioteca de B, nem editar reviews de B.
- [ ] Perfil de A começa privado; B só visualiza após opt-in de A.
- [ ] B publica/curte/comenta e A verifica a notificação; B não vê as denúncias privadas.
- [ ] Bloqueio de A contra B impede visibilidade mútua e acompanhamento; testar ambos os lados pela API.
- [ ] Revogar aprovação de B bloqueia leituras e escritas imediatamente; testar sessão antiga.
- [ ] Testar duplicatas, spam, XSS, confirmação de e-mail, recuperação de senha, sessão expirada e conflito de sincronização em dois dispositivos.
- [ ] Validar as capas e a IGDB; confirmar que `.env` e arquivos SQL não são servidos pelo backend.
- [ ] Validar layout em celular, computador e acessibilidade. Revisar limites de requisições e armazenamento do plano gratuito.

Só depois desses testes e revisão de segurança, faça um commit dos arquivos específicos (sem `.env`, sem o catálogo importado), abra um pull request e publique no Render. Mantenha a beta atual na main enquanto testa a branch social.

Referências oficiais: https://supabase.com/docs/guides/auth/passwords ; https://supabase.com/docs/guides/auth/redirect-urls ; https://supabase.com/docs/guides/getting-started/api-keys ; https://supabase.com/docs/guides/database/secure-data .
