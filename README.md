# GameVault 0.4 — Expansão local

24 registros iniciais, incluindo os 12 novos títulos e coletânea. O arquivo `games.js` centraliza o catálogo e mantém os identificadores anteriores. Busca por apelidos: GTA IV, R6, ARK, Uncharted 1/2/3. O modo local não exige credenciais. A versão original de Until Dawn (2015) é distinta do remake. Stranded Deep usa o ano de lançamento final no PC (2022), após acesso antecipado e versões de console.

Execute `npm start` (Node.js 22.9+) ou use Live Server no VS Code para o modo local. A base importada e a integração IGDB continuam opcionais. A deduplicação com outras bases usa título normalizado e ano; casos com nomes ou datas diferentes exigem revisão. Capas Steam são referências externas de protótipo; jogos sem imagem usam cartão textual. Verifique permissões de imagens antes de publicação comercial.

# GameVault — protótipo local (v0.2)
Para o catálogo online, siga as instruções da versão 0.2 abaixo. Abrir apenas index.html permite testar a demonstração local.

Funcionalidades: catálogo inicial de 12 jogos, busca, filtros, páginas de jogo, diário com edição, notas, backlog, quatro favoritos, perfil, reviews, spoilers, curtidas, comentários, seguir perfis fictícios e estatísticas locais. Os dados ficam no localStorage do navegador. As imagens e fontes externas exigem internet e possuem fallback visual.

Limitações: não é uma rede multiusuário; não há autenticação, backend social, moderação remota ou pagamentos. Os perfis e avaliações iniciais são fictícios. Não use dados pessoais reais no protótipo. Para publicação comercial, verificar direitos de uso de imagens e dados, implementar autenticação, políticas de privacidade, segurança, moderação e proteção de menores. O catálogo inicial é manual; a pesquisa online usa IGDB quando configurada. As imagens externas podem mudar ou ficar indisponíveis.

# Versão 0.2 — Catálogo mundial

## Executar no VS Code
1. Instale o Node.js 22.9 ou superior.
2. Abra a pasta `gamevault` no VS Code. Copie `.env.example` para `.env`.
3. Em https://dev.twitch.tv/console/apps, registre um aplicativo conforme os requisitos da Twitch. Use credenciais de aplicativo autorizadas. Preencha `TWITCH_CLIENT_ID` e `TWITCH_CLIENT_SECRET` no `.env` local; nunca publique esse arquivo nem envie o segredo por chat. A plataforma pode exigir autenticação em duas etapas e outras condições.
4. No terminal, execute `npm start`. Abra http://localhost:3000. Não é necessário instalar dependências. O Live Server sozinho não oferece a API.
5. Em Explorar, pesquise um título, escolha um gênero e navegue entre páginas de 24 resultados. Sem credenciais, permanecem os 12 jogos de demonstração.

A API roda no servidor: token OAuth de aplicativo, cache temporário, limitação de frequência, paginação, busca e metadados sob demanda. O catálogo não é baixado inteiro. A seleção inicial da página principal continua sendo demonstrativa. Dados com data de lançamento futura conhecida são omitidos, dados sem data podem aparecer e o filtro de tema adulto não substitui moderação ou classificação etária. Títulos, gêneros e descrições retornados pela IGDB podem estar em inglês. A cobertura depende da IGDB; não há garantia de todos os jogos já lançados. A API pode impor limites adicionais de paginação ou disponibilidade. IDs de jogos da IGDB ficam em um espaço numérico separado; correspondências exatas de título normalizado e ano com a lista antiga preservam seu ID local, mas edições e títulos com nomes diferentes podem precisar de migração posterior. Metadados dos jogos abertos são persistidos localmente; registros, reviews e interações continuam no localStorage. A mudança de endereço ou porta do navegador não migra automaticamente o localStorage antigo. Não há sincronização entre pessoas ou dispositivos. Não há sistema de cadastro de jogos ausentes nesta versão.

Documentação: https://api-docs.igdb.com/ e https://www.igdb.com/api. Para uso comercial, consulte a parceria IGDB e as condições de atribuição e direitos das imagens. Antes de publicar, implemente banco de dados, autenticação, moderação, proteção de menores, limites por usuário, infraestrutura adequada e revise licenças. O servidor é local (127.0.0.1) e não está preparado para produção pública.

# Versão 0.3 — Base aberta sem credenciais

1. Abra esta pasta no VS Code e execute `npm run catalog:import` (internet necessária). O importador tenta baixar o JSON público da Old Games Gallery: https://ogg.r5n.dev/archive/games.json. Alternativamente, baixe o JSON pelo site https://ogg.r5n.dev/en/about e execute `npm run catalog:import -- "caminho/para/games.json"`.
2. Execute `npm start` e abra http://localhost:3000. Em Explorar, a base importada substitui a pesquisa de demonstração. A página mostra a contagem real de registros válidos. Reinicie o servidor depois de cada importação. A base aberta tem prioridade sobre a IGDB nas buscas; páginas IGDB antigas permanecem disponíveis se configuradas. As fontes ainda não são unificadas.
3. O catálogo usa metadados estruturais CC0 de Wikidata via Old Games Gallery. Não importa capas, textos enciclopédicos ou links de lojas. Capas ausentes têm uma apresentação textual. Identificadores QID permitem manter registros após atualizações. Jogos com data futura conhecida são omitidos; registros sem ano podem aparecer. A classificação etária não é completa e exige revisão antes de disponibilizar o catálogo ao público.

A fonte divulga cerca de 84 mil registros, incluindo lançamentos futuros. O total importado pode ser menor. O arquivo integral não pôde ser baixado no ambiente de desenvolvimento; o importador aceita campos comuns de JSON e foi testado com uma amostra sintética, não com o arquivo real. Se a fonte mudar de esquema, o importador pode precisar de ajustes. Não há garantia de cobertura universal. O projeto não inclui o arquivo de dados nem credenciais. Sem importar ou configurar IGDB, permanecem os 12 jogos de demonstração. O sistema social continua local. Não use como serviço público antes de implementar moderação, segurança e proteção de menores.

## V0.5 — interface, favoritos, listas e notícias

- Avaliações douradas com estrelas SVG parcialmente preenchidas e prévia no formulário.
- Até 300 favoritos, pesquisa, ordenação e 30 jogos por página.
- Listas locais: criar, editar, excluir, adicionar jogos pela página do título, reordenar e remover.
- Ordenação de reviews e filtro de perfis seguidos.
- Radar: títulos, datas, categorias heurísticas e links de notícias de jogos selecionados via Steam ISteamNews; cache de 5 minutos, favoritos de notícias locais e links oficiais de outras plataformas. Requer internet e servidor Node. Não há reprodução integral das notícias. Verifique os termos das fontes antes de publicação comercial.
- Mantém a chave de armazenamento anterior e as integrações de catálogo. O catálogo local ainda tem 24 jogos e as capas ausentes não foram corrigidas nesta versão.
- Login, compartilhamento de listas entre usuários e feed social real ainda pendentes.

Execute `npm start` e abra `http://localhost:3000`. Use o mesmo navegador e endereço da versão anterior para manter os dados locais.
