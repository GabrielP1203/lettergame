const original=[
[1145360,'Hades',2020,'Ação / Roguelike','PC · PlayStation · Xbox · Switch','Supergiant Games','Desafie o destino em uma aventura de mitologia grega, com personagens memoráveis e novas possibilidades a cada tentativa.','#913e47'],
[367520,'Hollow Knight',2017,'Metroidvania','PC · PlayStation · Xbox · Switch','Team Cherry','Explore um reino subterrâneo misterioso, repleto de caminhos secretos e uma atmosfera única.','#334863'],
[1627720,'Lies of P',2023,'RPG de ação','PC · PlayStation · Xbox','NEOWIZ','Uma releitura sombria de um conto clássico em uma cidade cheia de segredos.','#6c5148'],
[504230,'Celeste',2018,'Plataforma','PC · PlayStation · Xbox · Switch','Maddy Makes Games','Uma jornada de superação pessoal ao subir uma montanha desafiadora.','#7950a2'],
[1332010,'Stray',2022,'Aventura','PC · PlayStation · Xbox · Switch','BlueTwelve Studio','Explore uma cidade futurista pela perspectiva de um gato.','#b17b43'],
[753640,'Outer Wilds',2019,'Exploração','PC · PlayStation · Xbox · Switch','Mobius Digital','Investigue os mistérios de um sistema solar em constante transformação.','#9b644b'],
[413150,'Stardew Valley',2016,'Simulação','PC · PlayStation · Xbox · Switch · Mobile','ConcernedApe','Crie sua fazenda e conheça a comunidade de um pequeno vilarejo.','#4a8158'],
[620,'Portal 2',2011,'Puzzle','PC · PlayStation · Xbox · Switch','Valve','Resolva quebra-cabeças espaciais em uma aventura cheia de humor.','#3e6b85'],
[264710,'Subnautica',2018,'Exploração','PC · PlayStation · Xbox · Switch','Unknown Worlds','Descubra um mundo oceânico alienígena e seus mistérios.','#24687a'],
[1593500,'God of War',2018,'Aventura','PC · PlayStation','Santa Monica Studio','Uma jornada por terras nórdicas sobre família e mudança.','#667b8a'],
[1659420,'Uncharted: Legacy of Thieves',2022,'Aventura','PC · PlayStation','Naughty Dog','Aventuras cinematográficas em busca de histórias e mistérios esquecidos.','#7c6947'],
[208650,'Batman: Arkham Knight',2015,'Ação / Aventura','PC · PlayStation · Xbox · Switch','Rocksteady Studios','Explore Gotham em uma aventura do Cavaleiro das Trevas.','#4c556a']].map(([id,name,year,genre,platform,studio,desc,color])=>({id,name,year,genre,platform,studio,desc,color}));
export const catalog=[...original,...[
  {
    "id": 900000001,
    "name": "Until Dawn",
    "year": 2015,
    "genre": "Terror / Aventura",
    "platform": "PlayStation 4",
    "studio": "Supermassive Games",
    "desc": "Uma aventura narrativa em que escolhas mudam o destino de um grupo de amigos.",
    "color": "#444e69",
    "steamId": null,
    "aliases": [
      "until dawn original"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000002,
    "name": "ARK: Survival Evolved",
    "year": 2017,
    "genre": "Sobrevivência / Mundo aberto",
    "platform": "PC · PlayStation · Xbox · Switch",
    "studio": "Studio Wildcard",
    "desc": "Explore uma ilha pré-histórica, construa abrigos e desenvolva sua base.",
    "color": "#55786c",
    "steamId": 346110,
    "aliases": [
      "ark"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000003,
    "name": "Stranded Deep",
    "year": 2022,
    "genre": "Sobrevivência",
    "platform": "PC · PlayStation · Xbox · Switch",
    "studio": "Beam Team Games",
    "desc": "Explore ilhas e administre recursos em uma aventura oceânica.",
    "color": "#407c89",
    "steamId": 313120,
    "aliases": [
      "stranded deep"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000004,
    "name": "Fortnite",
    "year": 2017,
    "genre": "Multijogador / Battle Royale",
    "platform": "PC · PlayStation · Xbox · Switch · Mobile",
    "studio": "Epic Games",
    "desc": "Um universo de experiências multijogador, criação e eventos.",
    "color": "#6353a8",
    "steamId": null,
    "aliases": [
      "fortnite battle royale",
      "fortnite br"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000005,
    "name": "Tom Clancy's Rainbow Six Siege",
    "year": 2015,
    "genre": "Ação / Multijogador",
    "platform": "PC · PlayStation · Xbox",
    "studio": "Ubisoft Montreal",
    "desc": "Jogo competitivo em equipe com operadores e partidas por objetivos.",
    "color": "#536273",
    "steamId": 359550,
    "aliases": [
      "rainbow six siege",
      "r6",
      "r6 siege",
      "siege x"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000006,
    "name": "Dead by Daylight",
    "year": 2016,
    "genre": "Terror / Multijogador",
    "platform": "PC · PlayStation · Xbox · Switch",
    "studio": "Behaviour Interactive",
    "desc": "Experiência assimétrica de suspense e cooperação entre jogadores.",
    "color": "#6b5355",
    "steamId": 381210,
    "aliases": [
      "dbd"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000007,
    "name": "Uncharted: The Nathan Drake Collection",
    "year": 2015,
    "genre": "Aventura / Coletânea",
    "platform": "PlayStation 4",
    "studio": "Bluepoint Games / Naughty Dog",
    "desc": "Coletânea remasterizada das três primeiras aventuras de Nathan Drake.",
    "color": "#72624e",
    "steamId": null,
    "aliases": [
      "uncharted 1 2 3 collection",
      "uncharted collection",
      "nathan drake collection"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000008,
    "name": "Uncharted: Drake’s Fortune",
    "year": 2007,
    "genre": "Aventura",
    "platform": "PlayStation 3 · PlayStation 4 (coletânea)",
    "studio": "Naughty Dog",
    "desc": "A primeira aventura de Nathan Drake em busca de um tesouro lendário.",
    "color": "#66764c",
    "steamId": null,
    "aliases": [
      "uncharted 1",
      "uncharted drakes fortune"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000009,
    "name": "Uncharted 2: Among Thieves",
    "year": 2009,
    "genre": "Aventura",
    "platform": "PlayStation 3 · PlayStation 4 (coletânea)",
    "studio": "Naughty Dog",
    "desc": "Nathan Drake explora novas regiões em uma busca por mistérios históricos.",
    "color": "#677b8d",
    "steamId": null,
    "aliases": [
      "uncharted 2"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000010,
    "name": "Uncharted 3: Drake’s Deception",
    "year": 2011,
    "genre": "Aventura",
    "platform": "PlayStation 3 · PlayStation 4 (coletânea)",
    "studio": "Naughty Dog",
    "desc": "Uma aventura que explora o passado de Drake e sua amizade com Sully.",
    "color": "#9c7752",
    "steamId": null,
    "aliases": [
      "uncharted 3"
    ],
    "source": "Cadastro local"
  },
  {
    "id": 900000011,
    "name": "Stay Out of the House",
    "year": 2022,
    "genre": "Terror / Furtividade",
    "platform": "PC · PlayStation · Xbox · Switch",
    "studio": "Puppet Combo",
    "desc": "Uma experiência de suspense com estética retrô e exploração.",
    "color": "#67575c",
    "steamId": 896520,
    "aliases": [],
    "source": "Cadastro local"
  },
  {
    "id": 900000012,
    "name": "Grand Theft Auto IV",
    "year": 2008,
    "genre": "Ação / Mundo aberto",
    "platform": "PC · PlayStation 3 · Xbox 360",
    "studio": "Rockstar North",
    "desc": "A história de Niko Bellic em Liberty City, marcada por escolhas e relações.",
    "color": "#636e75",
    "steamId": 12210,
    "aliases": [
      "gta iv",
      "gta 4",
      "grand theft auto 4"
    ],
    "source": "Cadastro local"
  }
]];
export const normalizeTitle=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const gameMatches=(g,q)=>normalizeTitle(q).split(/\s+/).every(t=>normalizeTitle([g.name,g.genre,g.platform,g.year,...(g.aliases||[])].join(' ')).includes(t));
