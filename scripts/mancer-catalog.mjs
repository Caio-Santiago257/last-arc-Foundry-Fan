// Portuguese guide texts for the Character Mancer: short, direct explanations
// of what each race, class, talent tree, talent, technick, attribute and skill
// does for the player. Rules data still comes from the compendiums; this file
// only explains it. Keys are the compendium names (English).

export const ATTRIBUTE_GUIDE = {
  str: { name: "Força", short: "FOR", text: "Dano corpo a corpo e de arremesso (dobrado com arma de duas mãos), dano de arco, Athletics e as perícias de arma One-Handed, Two-Handed e Unarmed." },
  vit: { name: "Vitalidade", short: "VIT", text: "HP a cada nível e Defesa de Fortitude, que também define o seu Break Threshold (o quanto você aguenta antes de descer no Break Gauge)." },
  agi: { name: "Agilidade", short: "AGI", text: "Defesa de Reflexo, armas leves e à distância, Acrobatics, Stealth, Disable, Pilot e Ride." },
  int: { name: "Inteligência", short: "INT", text: "Mais perícias treinadas no nível 1, mais Magicks e Performances conhecidas (1 + mod. de Int), idiomas, Lore, Alchemy, Medicine e Smithing." },
  mnd: { name: "Mente", short: "MNT", text: "MP a cada nível, Defesa de Vontade e Spellcraft (a força das suas magias). Também Perception e Survival." },
  cha: { name: "Carisma", short: "CAR", text: "Perform (as performances do Bard), Persuasion (inclui intimidar e provocar) e Deception." }
};

export const SKILL_GUIDE = {
  "one-handed": "Ataques com armas de uma mão (espadas, machados, maças). Usa Força.",
  "two-handed": "Ataques com armas de duas mãos. Usa Força, e o dano soma o dobro da Força.",
  "light-weapon": "Ataques com armas leves, como facas. Usa Agilidade.",
  ranged: "Ataques com arcos, bestas e armas de arremesso. Usa Agilidade.",
  unarmed: "Socos, agarrões, derrubar e imobilizar. Usa Força.",
  acrobatics: "Equilíbrio, saltos, passar por inimigos (juke) e esquivar com Dodge.",
  alchemy: "Criar e identificar poções, venenos e reagentes.",
  athletics: "Escalar, nadar, saltar longe e empurrar.",
  deception: "Mentir, blefar, disfarçar-se e enganar.",
  disable: "Desarmar armadilhas, abrir fechaduras e sabotar mecanismos.",
  "lore-terrestrial": "Conhecimento de história, geografia, povos, feras e reinos.",
  "lore-mystic": "Conhecimento de magia, arcana, celestiais e elementais.",
  "lore-occult": "Conhecimento de mortos-vivos, infernais e do sobrenatural sombrio.",
  medicine: "Primeiros socorros, tratar ferimentos, doenças e venenos.",
  perception: "Notar perigos, emboscadas, pistas e criaturas escondidas.",
  perform: "Dança, instrumento e oratória. É a base das performances do Bard.",
  persuasion: "Negociar, convencer, intimidar e provocar inimigos.",
  pilot: "Pilotar aeronaves e embarcações.",
  ride: "Montar e lutar sobre montarias.",
  smithing: "Forjar, consertar e melhorar armas e armaduras.",
  spellcraft: "Conjurar magias. O resultado define a força da Magick. Obrigatória para quem usa Arcane Study.",
  stealth: "Mover-se sem ser visto ou ouvido, emboscar e furtar.",
  survival: "Rastrear, caçar, achar abrigo e se orientar na natureza."
};

export const RACE_GUIDE = {
  "Human": {
    tagline: "Versáteis e ambiciosos, encaixam em qualquer papel.",
    role: "Coringa: serve para qualquer classe.",
    traits: [
      ["Atributo livre", "+2 em um atributo à sua escolha."],
      ["Skilled", "Uma perícia treinada extra no nível 1."],
      ["Versatile", "Uma Technick extra no nível 1."]
    ],
    goodFor: ["Qualquer classe"]
  },
  "Dwarf": {
    tagline: "Robustos, teimosos e mestres da forja.",
    role: "Linha de frente resistente e conjurador de cura firme.",
    traits: [
      ["Hardy", "+1 em todas as Defesas (Fortitude, Reflexo e Vontade)."],
      ["Craftsman", "Rerrola testes de Smithing e fica com o segundo resultado."],
      ["Slow and Steady", "Armadura pesada não deixa você sobrecarregado."],
      ["Visão no escuro", "Enxerga sem luz."]
    ],
    goodFor: ["Warrior", "Initiate"]
  },
  "Highland Dwarf": {
    tagline: "Anões das montanhas, cavaleiros e criadores de feras.",
    role: "Cavaleiro carismático e domador de animais.",
    traits: [
      ["Hardy", "+1 em todas as Defesas."],
      ["Child of Nature", "Usa Persuasion com feras de Inteligência 2 ou menos."],
      ["Outrider", "Rerrola testes de Ride e fica com o segundo resultado."]
    ],
    goodFor: ["Warrior (Uhlan)", "Ranger (Tamer)", "Bard"]
  },
  "Dark Elf": {
    tagline: "Elfos das sombras, sedutores e letais.",
    role: "Infiltrador e manipulador social.",
    traits: [
      ["Great Fortitude", "+2 na Defesa de Fortitude."],
      ["Deceitful", "Rerrola Deception, e Deception é sempre perícia de classe."],
      ["Dark Stalker", "Anda na velocidade normal usando Stealth (mas não pode correr)."],
      ["Visão no escuro", "Enxerga sem luz."]
    ],
    goodFor: ["Rogue", "Bard"]
  },
  "High Elf": {
    tagline: "Eruditos de mente afiada e mana abundante.",
    role: "O conjurador por excelência.",
    traits: [
      ["Iron Will", "+2 na Defesa de Vontade."],
      ["Manaflow", "Recupera 1,5× o MP normal ao descansar."],
      ["Ageless Mind", "Rerrola testes de Lore."],
      ["Visão na penumbra", "Enxerga bem com pouca luz."]
    ],
    goodFor: ["Mage", "Initiate"]
  },
  "Wood Elf": {
    tagline: "Filhos da floresta, rápidos e atentos.",
    role: "Arqueiro e batedor ágil.",
    traits: [
      ["Lightning Reflexes", "+2 na Defesa de Reflexo."],
      ["Survivalist", "Rerrola Survival, e Survival é sempre perícia de classe."],
      ["Child of Nature", "Usa Persuasion com feras de Inteligência 2 ou menos."],
      ["Visão na penumbra", "Enxerga bem com pouca luz."]
    ],
    goodFor: ["Ranger", "Initiate (Animist)", "Rogue"]
  },
  "Gawro": {
    tagline: "Povo anfíbio de couro grosso que regenera membros.",
    role: "Brutamontes que aguenta muito castigo.",
    traits: [
      ["Thick Hide", "+1 em Fortitude e Reflexo."],
      ["Regeneration", "Recupera 1,5× o HP normal ao descansar; membros perdidos voltam a crescer."],
      ["Amphibious", "Nada na velocidade normal e segura o fôlego por muito tempo."]
    ],
    goodFor: ["Warrior", "Ranger"]
  },
  "Gnome": {
    tagline: "Pequenos, curiosos e de espírito inabalável.",
    role: "Conjurador pequeno e difícil de derrubar.",
    traits: [
      ["Pequeno", "+1 em Reflexo e +5 em Stealth."],
      ["Ethercaste", "Pode usar Second Wind mesmo inconsciente e sobe +3 degraus no Break Gauge."],
      ["Strength of Spirit", "Contra magias, usa a Vontade no lugar da Fortitude se for maior."],
      ["Meticulous", "Rerrola testes de Alchemy."]
    ],
    goodFor: ["Mage", "Initiate", "Bard"]
  },
  "Tinker Gnome": {
    tagline: "Engenhoqueiros, pilotos e inventores.",
    role: "Especialista técnico ágil e esperto.",
    traits: [
      ["Pequeno", "+1 em Reflexo e +5 em Stealth."],
      ["Ethercaste", "Pode usar Second Wind mesmo inconsciente e sobe +3 degraus no Break Gauge."],
      ["Wright", "Rerrola Pilot, e Pilot é sempre perícia de classe."],
      ["Craftsman", "Rerrola testes de Smithing."]
    ],
    goodFor: ["Rogue (Saboteur)", "Mage", "Ranger"]
  },
  "Goblin": {
    tagline: "Pequenos, velozes e leais ao bando.",
    role: "Escaramuçador rápido e furtivo.",
    traits: [
      ["Pequeno", "+1 em Reflexo e +5 em Stealth."],
      ["Fast Movement", "Deslocamento 6 mesmo sendo pequeno."],
      ["Sneaky", "Rerrola Stealth, e Stealth é sempre perícia de classe."],
      ["Inspired Loyalty", "Uma vez por encontro, soma a Força de um aliado à sua Vontade como reação."]
    ],
    goodFor: ["Rogue", "Ranger"]
  },
  "Grassrunner": {
    tagline: "Andarilhos sortudos das planícies.",
    role: "Batedor sortudo e furtivo.",
    traits: [
      ["Pequeno", "+1 em Reflexo e +5 em Stealth."],
      ["Fae Luck", "Rerrola os 1 nos d6 de Hero Point até tirar 2 ou mais."],
      ["Light-footed", "Terreno difícil não reduz seu movimento."],
      ["Sneaky", "Rerrola Stealth, e Stealth é sempre perícia de classe."]
    ],
    goodFor: ["Rogue", "Ranger", "Initiate"]
  },
  "Halfling": {
    tagline: "Pequenos, simpáticos e incrivelmente sortudos.",
    role: "Face do grupo e ladino carismático.",
    traits: [
      ["Pequeno", "+1 em Reflexo e +5 em Stealth."],
      ["Fae Luck", "Rerrola os 1 nos d6 de Hero Point até tirar 2 ou mais."],
      ["Light-footed", "Terreno difícil não reduz seu movimento."],
      ["Socialite", "Rerrola testes de Persuasion."]
    ],
    goodFor: ["Bard", "Rogue"]
  },
  "Half-Elf": {
    tagline: "Entre dois mundos, herdam o melhor de cada um.",
    role: "Coringa com uma defesa reforçada.",
    traits: [
      ["Atributo livre", "+2 em um atributo à sua escolha."],
      ["Elven Heritage", "+2 em Fortitude, Reflexo ou Vontade, conforme o parente elfo."],
      ["Skilled", "Uma perícia treinada extra no nível 1."]
    ],
    goodFor: ["Qualquer classe"]
  },
  "Nasha": {
    tagline: "Povo felino de garras afiadas e faro aguçado.",
    role: "Lutador ágil e caçador.",
    traits: [
      ["Retractable Claws", "Ataques desarmados causam 1d6 cortante."],
      ["Graceful", "Rerrola Acrobatics, e Acrobatics é sempre perícia de classe."],
      ["Keen Scent", "Ignora cobertura e ocultação a até 10 quadrados para Perception e rastrear."],
      ["Visão no escuro", "Enxerga sem luz."]
    ],
    goodFor: ["Rogue", "Ranger", "Warrior"]
  },
  "Orc": {
    tagline: "Fortes, intimidadores e difíceis de parar.",
    role: "Linha de frente bruta.",
    traits: [
      ["Heavyset", "Conta como Grande para limites de tamanho e agarrar."],
      ["Resilient", "Second Wind cura +5 + metade do nível a mais."],
      ["Ham-Fisted", "Usa Força no lugar de Carisma para intimidar."],
      ["Visão na penumbra", "Enxerga bem com pouca luz."]
    ],
    goodFor: ["Warrior", "Ranger"]
  }
};

// Racial "always a class skill" traits, so the skill step can offer them.
export const RACE_CLASS_SKILLS = {
  "Dark Elf": ["deception"], "Wood Elf": ["survival"], "Tinker Gnome": ["pilot"], "Goblin": ["stealth"],
  "Grassrunner": ["stealth"], "Nasha": ["acrobatics"]
};

export const CLASS_GUIDE = {
  "Bard": {
    tagline: "Suporte que vence lutas com música, dança e palavras.",
    role: "Suporte e controle",
    difficulty: "Média",
    playstyle: "Você usa Performances para fortalecer aliados (dano, defesa, perícias) ou enfraquecer inimigos (−5 Fortitude, −5 Vontade, −2 em tudo). Também é a voz do grupo fora de combate.",
    keyAttributes: ["cha", "agi", "int"],
    priority: ["cha", "agi", "int", "vit", "mnd", "str"],
    level1: [
      "Bardic Study: aprende 1 + mod. de Int Performances (exige Perform treinado).",
      "Usa armadura leve, arcos, facas e espadas sem penalidade.",
      "6 perícias treinadas + mod. de Int."
    ]
  },
  "Initiate": {
    tagline: "Conjurador espiritual de cura, natureza e trevas.",
    role: "Cura, suporte e magia",
    difficulty: "Média",
    playstyle: "Você mantém o grupo de pé com magias brancas ou segue pelo caminho da natureza (Animist) ou das trevas (Occultist). Mente alta deixa suas magias mais fortes.",
    keyAttributes: ["mnd", "int", "vit"],
    priority: ["mnd", "int", "vit", "agi", "cha", "str"],
    level1: [
      "Arcane Study: aprende 1 + mod. de Int Magicks (exige Spellcraft treinado).",
      "Usa armadura mística, escudo, facas e cajados sem penalidade.",
      "Iniciativa d12 (age por último) e muito MP."
    ]
  },
  "Mage": {
    tagline: "Mestre das magias elementais, de ilusão e de invocação.",
    role: "Dano mágico e controle",
    difficulty: "Alta",
    playstyle: "Você causa dano em área, controla o campo com frio, fogo e trovão, ilude a mente dos inimigos ou invoca elementais. É frágil, então fique atrás da linha de frente.",
    keyAttributes: ["mnd", "int", "agi"],
    priority: ["mnd", "int", "agi", "vit", "cha", "str"],
    level1: [
      "Arcane Study: aprende 1 + mod. de Int Magicks (exige Spellcraft treinado).",
      "Usa armadura mística, facas e cajados sem penalidade.",
      "Iniciativa d12 (age por último) e muito MP."
    ]
  },
  "Ranger": {
    tagline: "Caçador, arqueiro e batedor dos ermos.",
    role: "Dano à distância e exploração",
    difficulty: "Baixa",
    playstyle: "Você acerta de longe com arco ou besta, rastreia presas, se camufla e pode ter um animal companheiro. Bom HP e dano consistente.",
    keyAttributes: ["agi", "str", "mnd"],
    priority: ["agi", "str", "vit", "mnd", "int", "cha"],
    level1: [
      "Usa armadura leve, arcos, facas e espadas sem penalidade.",
      "30 HP no nível 1, o maior do jogo junto com o Warrior.",
      "6 perícias treinadas + mod. de Int."
    ]
  },
  "Rogue": {
    tagline: "Ladino veloz que golpeia primeiro e some nas sombras.",
    role: "Dano explosivo e utilidade",
    difficulty: "Média",
    playstyle: "Com iniciativa d4 você quase sempre age primeiro, pega inimigos desprevenidos e usa Backstab para dano enorme. Também desarma armadilhas, furta e engana.",
    keyAttributes: ["agi", "int", "cha"],
    priority: ["agi", "int", "vit", "cha", "mnd", "str"],
    level1: [
      "Weapon Finesse: usa Agilidade no dano de armas leves.",
      "Usa armadura leve, maças, bestas, facas e espadas sem penalidade.",
      "8 perícias treinadas + mod. de Int, o maior do jogo."
    ]
  },
  "Warrior": {
    tagline: "A muralha do grupo e a maior fonte de dano corpo a corpo.",
    role: "Linha de frente e tanque",
    difficulty: "Baixa",
    playstyle: "Você aguenta os golpes, protege aliados e quebra o Break Gauge dos inimigos com golpes pesados. Fúria (Barbarian), escudo (Defender), armas (Fighter) ou montaria (Uhlan).",
    keyAttributes: ["str", "vit", "agi"],
    priority: ["str", "vit", "agi", "mnd", "int", "cha"],
    level1: [
      "Usa todas as armaduras, escudos e quase todas as armas sem penalidade.",
      "30 HP no nível 1 e Fortitude +2.",
      "6 perícias treinadas + mod. de Int."
    ]
  }
};

export const TREE_GUIDE = {
  "Academic": "Conhecimento: usa Lore sem treino, tenta perícias que não treinou e rerrola Lore.",
  "Dancer": "Danças em combate: defende com Perform, dá dano extra e movimento curto.",
  "Mediator": "Diplomacia: negocia melhor, usa Persuasion como defesa e espalha a oratória em cone.",
  "Minstrel": "Música: performances mais longas, de longe, escolhendo alvos, e várias de uma vez (Medley).",
  "Animist": "Natureza: vira fera, invoca animais e melhora magias verdes de vento, terra e vinhas.",
  "Cleric": "Cura: suas magias brancas curam mais e Spellcraft substitui Medicine.",
  "Devotee": "Fé: recupera MP com resultados críticos e ganha bênçãos divinas.",
  "Occultist": "Trevas: magias negras derrubam mais o Break Gauge e você invoca mortos-vivos.",
  "Arcanist": "Poder puro: magias mais fortes, mais rápidas e com mais MP.",
  "Conjurer": "Invocação: chama um elemental que luta e protege você.",
  "Elementalist": "Elementos: frio tira ações, fogo causa ferimentos, trovão atordoa.",
  "Illusionist": "Mente: ilusões que atrapalham inimigos e protegem sua mente.",
  "Archer": "Arco: dano extra no ponto fraco, flechas que prendem e chuva de flechas em área.",
  "Hunter": "Caça: rastreia sem perder velocidade e ignora ocultação.",
  "Scout": "Batedor: camuflagem, passos furtivos e movimento livre em terreno difícil.",
  "Tamer": "Domador: um animal companheiro que luta ao seu lado.",
  "Charlatan": "Lábia: rerrola Deception e usa mentira no lugar de negociação e furto.",
  "Cutthroat": "Assassino: Backstab com dano explosivo e golpes que sangram e quebram o Gauge.",
  "Footpad": "Esquiva: nunca é pego desprevenido, não é flanqueado e evita dano em área.",
  "Saboteur": "Sabotagem: reduz a DR e estraga o equipamento dos inimigos.",
  "Thief": "Ladrão: escala sem esforço e furta no meio do combate.",
  "Barbarian": "Fúria: ignora DR, causa dano mesmo errando e aguenta muito.",
  "Defender": "Escudo: provoca inimigos e bloqueia ataques por aliados.",
  "Fighter": "Armas e armaduras: mais defesa, mais DR e contra-ataques.",
  "Uhlan": "Cavaleiro: cargas montadas devastadoras."
};

export const TALENT_GUIDE = {
  "Educated": "Usa perícias de Lore mesmo sem treino.",
  "Jack of All Trades": "1×/dia, tenta um teste de perícia que normalmente exigiria treino.",
  "Lore Master": "Rerrola testes de Lore (com Ageless Mind, fica com o melhor).",
  "Polka": "Uma dança no mesmo turno defende você de ataques por um instante.",
  "Presto": "1×/encontro, rerrola um teste de Perform (Dança).",
  "Samba": "Uma dança aumenta o dano corpo a corpo naquele turno.",
  "Waltz": "Uma dança concede um pequeno movimento extra no turno.",
  "Appeal": "1×/encontro, usa um teste de Persuasion no lugar da Defesa de Reflexo contra um ataque.",
  "Master Negotiator": "Quando a diplomacia funciona, melhora a atitude da criatura um passo a mais.",
  "Monologue": "A oratória passa a afetar um cone curto de criaturas.",
  "Skilled Negotiator": "Rerrola testes de Persuasion (com Socialite, fica com o melhor).",
  "Fortissimo": "Uma performance de instrumento alcança um alvo distante.",
  "Marcato": "1×/encontro, rerrola um teste de Perform (Instrumento).",
  "Medley": "Combina várias performances em uma ação e acumula os efeitos.",
  "Pianissimo": "Escolhe criaturas que não são afetadas pela sua performance de instrumento.",
  "Tenuto": "A próxima performance de instrumento dura mais.",
  "Beast Shape": "Após um teste de Spellcraft, assume a forma de uma fera próxima.",
  "Galeforce": "Magias de vento podem descer o Break Gauge do alvo.",
  "Geoburst": "Magias de terra cobrem o alvo de óleo, preparando combos de fogo.",
  "Overflow": "Magias verdes empurram mais longe.",
  "Summon Wild": "Gasta MP para invocar uma fera aliada.",
  "Tanglevine": "Magias verdes que prendem ficam mais difíceis de escapar.",
  "Divine Caress": "Torna mais confiáveis os testes da sua magia de cura.",
  "Healer's Blessing I": "Suas magias brancas de cura curam um bônus que cresce com o nível.",
  "Healer's Blessing II": "Aumenta ainda mais o bônus de cura do Healer's Blessing I.",
  "Lay on Hands": "Usa Spellcraft no lugar de Medicine para tratar feridos.",
  "Divine Favour": "Um resultado crítico em Spellcraft recupera MP.",
  "Divine Preservation": "Ao usar Channel para recuperar MP, você também sobe no Break Gauge.",
  "Trial of Faith": "Um 1 natural em Spellcraft pode trazer uma bênção divina.",
  "Dark Renewal": "1×/encontro, recupera recursos ao derrubar um inimigo no Break Gauge.",
  "Enfeeble": "Magias negras que descem o Gauge do alvo descem um degrau a mais.",
  "Goety": "Inimigos de nível maior recebem menos bônus contra sua magia negra.",
  "Summon Darkness": "Gasta MP para invocar um morto-vivo ou infernal aliado.",
  "Focused Spell": "1×/dia, soma um bônus forte a um teste de Spellcraft.",
  "Manafont": "Channel recupera MP extra conforme seu nível.",
  "Penetrating Spell": "Trata o Break Threshold do alvo como menor, derrubando o Gauge mais fácil.",
  "Swift Spell": "1×/dia, conjura uma magia de ação primária como ação menor.",
  "Astral Flow": "1×/dia, usa Summon Elemental sem gastar MP.",
  "Ferocious Guardian": "Seu elemental pode rerrolar dados de dano contra quem ameaça você.",
  "Guardian Force": "Ganha bônus de Reflexo perto do seu elemental.",
  "Summon Elemental": "Gasta MP para invocar um elemental aliado.",
  "Numbing Cold": "Magias de frio tiram a ação secundária do alvo.",
  "Searing Flame": "Fogo que desce o Gauge do alvo causa um ferimento duradouro.",
  "Spellshape": "Exclui alguns aliados da área das suas magias vermelhas.",
  "Thunderclap": "Magias elétricas podem atordoar e deixar o alvo desprevenido.",
  "Fascinate": "Mesmo falhando por pouco, magias azuis dão penalidade em ataques e perícias.",
  "Legerdemain": "Usa Spellcraft no lugar de Deception e conta como treinado.",
  "Mind Shield": "Reage a um efeito mental usando Spellcraft no lugar da Vontade.",
  "Overawe": "Inimigos de nível maior recebem menos vantagem contra sua magia mental.",
  "Dead Shot": "Soma Agilidade ao dano com arco ou besta no ponto fraco do alvo.",
  "Pinning Shot": "Troca dano por prender o alvo no lugar.",
  "Safe Shot": "Atira perto de inimigos sem provocar contra-ataques.",
  "Volley I": "Ação total: dispara numa pequena área em vez de um alvo só.",
  "Volley II": "Reduz a penalidade de ataque do Volley I.",
  "Expert Shot": "Ignora ocultação nos ataques à distância (menos ocultação total).",
  "Forester": "Rerrola testes de Survival (com Survivalist, fica com o melhor).",
  "Quarry": "Rastreia na velocidade normal, sem penalidade.",
  "Wide Scan": "Rerrola testes de Perception.",
  "Camouflage": "Fica oculto ao usar Stealth, mesmo sem cobertura.",
  "Chameleon Step": "Reage para passar por um inimigo sem provocar contra-ataque.",
  "Decoy Shot": "Um disparo distrai ou desvia a atenção de quem está vigiando.",
  "Strafe": "Movimento diagonal conta como 1 quadrado por um instante.",
  "Surefooted": "Anda na velocidade normal em terreno difícil.",
  "Guardian Beast": "Seu pet contra-ataca inimigos que atacam você ao alcance dele.",
  "Familiar": "Compartilha bônus e penalidades numéricas com seu pet.",
  "Tame": "Usa Persuasion em feras sem a penalidade normal. É a porta de entrada do pet.",
  "Convincing Liar": "Rerrola testes de Deception para enganar.",
  "Honeyed Words": "Usa Deception no lugar de Persuasion nas negociações.",
  "Swindle": "Usa Deception no lugar de Stealth para bater carteiras.",
  "Backstab": "Dano extra com arma leve contra alvo vulnerável (flanqueado ou desprevenido). Cada explosão gera 2 dados.",
  "Debilitating Injury": "Um Backstab certeiro desce o Gauge do alvo um degrau a mais.",
  "Lacerate": "Um Backstab certeiro faz o alvo sangrar depois.",
  "Anticipation I": "Mantém a Agilidade na Reflexo mesmo desprevenido.",
  "Anticipation II": "Não pode ser flanqueado enquanto o Anticipation I vale.",
  "Evasive": "Sofre menos dano em área usando armadura leve ou nenhuma.",
  "Improved Stealth": "Rerrola testes de Stealth para se esgueirar.",
  "Swift Stealth": "Se esgueira na velocidade normal.",
  "Expose": "Combina ataque corpo a corpo com Disable para baixar a DR do alvo.",
  "Sabotage": "Rerrola Disable e sabota sem ferramentas.",
  "Shear": "Ataque + Disable para estragar o equipamento do oponente.",
  "Cat Burglar": "Escala e anda por beiradas na velocidade normal sem provocar.",
  "Cutpurse": "Rerrola Stealth para bater carteiras.",
  "Stab and Grab": "Combina um ataque com arma leve e um furto.",
  "Brutal Assault": "Em fúria, causa parte do dano de Força mesmo errando.",
  "Grit": "1×/dia, dobra a cura do Second Wind. Pode ser pego várias vezes.",
  "Heavy Handed": "Em fúria, soma mais Força no dano com armas de uma mão.",
  "Rage": "1×/encontro, entra em fúria: ataques melhores e ignora parte da DR.",
  "Toughness": "1×/encontro, resiste a descer no Break Gauge.",
  "Deflect": "Reage com o escudo para proteger aliados de uma área grande.",
  "Indomitable": "1×/dia, recupera degraus do Break Gauge. Pode ser pego várias vezes.",
  "Provoke": "Provoca inimigos próximos com Persuasion para atrair os ataques para você.",
  "Shield Ally": "Reage com o escudo para bloquear por um aliado adjacente.",
  "Shield Expert": "Diminui a penalidade de bloqueios seguidos com escudo.",
  "Advanced Armour Training": "Mais Reflexo e redução de dano usando armadura.",
  "Armour Training": "Armadura leve limita menos a Agilidade e a pesada pesa menos.",
  "Counterstrike": "1×/encontro, contra-ataca depois de levar dano corpo a corpo.",
  "Weapon Specialization": "Escolhe um grupo de armas e rerrola um ataque por encontro com ele.",
  "Expert Rider": "Rerrola testes de Ride.",
  "Mighty Charge": "Uma carga montada pressiona mais o Break Gauge, mesmo contra armadura.",
  "Mounted Charge": "Soma um dado de dano ao atacar em carga montado."
};

export const TECHNICK_GUIDE = {
  "Acrobatic Strike": "Depois de passar por um alvo com Acrobatics, ganha +2 nos ataques corpo a corpo contra ele.",
  "Agile Manoeuvres": "Usa Agilidade no lugar de Força em testes de Unarmed.",
  "Arcane Study": "Aprende Magicks: 1 + mod. de Int. É o que faz de você um conjurador.",
  "Armour Proficiency (heavy)": "Sem penalidade usando armadura pesada.",
  "Armour Proficiency (light)": "Sem penalidade usando armadura leve.",
  "Armour Proficiency (mystic)": "Sem penalidade usando armadura mística.",
  "Bardic Study": "Aprende Performances: 1 + mod. de Int. É o coração do Bard.",
  "Brawler I": "De mãos vazias, o dano desarmado sobe um dado e você ganha +1 Reflexo.",
  "Brawler II": "Dano desarmado sobe mais um dado e o bônus de Reflexo aumenta.",
  "Brawler III": "Dano desarmado sobe mais um dado e o bônus de Reflexo aumenta de novo.",
  "Bull Rush": "Depois de uma carga certeira, empurra o alvo 1 quadrado.",
  "Channel": "1×/dia, com metade do MP ou menos, recupera MP com uma ação menor.",
  "Cleave": "Ação total: ataca um alvo e as criaturas adjacentes a ele.",
  "Combat Casting": "Conjurando ameaçado por vários inimigos, sofre só uma penalidade de −5.",
  "Crush": "Ao imobilizar um alvo, causa dano automaticamente.",
  "Deadly Aim": "Depois de mirar, seu próximo ataque à distância causa um dado de dano a mais.",
  "Defence Up": "+1 em Fortitude, Reflexo e Vontade.",
  "Disruptive": "Inimigos que conjuram ou fazem performance perto de você sofrem penalidade maior.",
  "Dodge": "1×/turno, como reação, faz um teste de Acrobatics para evitar um ataque que acertou.",
  "Dodge Roll": "Depois de esquivar, move-se para um espaço adjacente.",
  "Dual Wield I": "Penalidade de lutar com duas armas cai de −10 para −5.",
  "Dual Wield II": "Penalidade de duas armas cai de −5 para −2.",
  "Dual Wield III": "Sem penalidade lutando com duas armas.",
  "Extra Second Wind": "Um Second Wind a mais por dia.",
  "Farshot": "Reduz em um passo as penalidades de distância.",
  "Focused Shot": "Depois de mirar, rerrola o próximo ataque à distância e fica com o melhor.",
  "Hale and Hearty": "Pode usar mais de um Second Wind por encontro.",
  "Heroic": "Um Hero Point a mais por dia.",
  "HP Up": "+5 + seu nível de personagem em HP máximo.",
  "Improved Charge": "Pode fazer carga sem andar em linha reta.",
  "Improved Disarm": "+5 para desarmar, e falhar não provoca contra-ataque.",
  "Improved Initiative": "Seu dado de iniciativa melhora um passo (d12 vira d10 e assim por diante).",
  "Improved Shield Bash": "O golpe de escudo interrompe conjurações e performances.",
  "Linguist": "Aprende 1 + mod. de Int idiomas a mais.",
  "Lunge": "1×/turno, aumenta o alcance do próximo ataque corpo a corpo em 1 quadrado (−2 Reflexo).",
  "Mighty Strikes": "Antes de atacar, troca até −1 no acerto por +1 no dano (escala com o nível; dobra com duas mãos).",
  "Mounted Archery": "Reduz a penalidade de atirar montado.",
  "Mounted Combat": "1×/turno, como reação, usa Ride para evitar um ataque contra sua montaria.",
  "MP Up": "+5 + seu nível de personagem em MP máximo.",
  "Naval Combat": "1×/turno, como reação, usa Pilot para evitar um ataque contra seu veículo.",
  "Pin": "Um agarrão certeiro imobiliza o alvo: fica caído e desprevenido.",
  "Pole Fighter": "Com arma de haste, ataca adjacentes com −2 em vez de −5.",
  "Power Attack": "Gasta duas ações menores para causar um dado de dano a mais em todos os ataques corpo a corpo.",
  "Powerful Charge": "+2 no ataque em carga e dano extra igual à metade do seu nível.",
  "Precise Shot": "Atira em quem está em corpo a corpo sem a penalidade de −5.",
  "Quick Draw": "Saca ou guarda armas como ação menor.",
  "Quick Reload": "Recarrega armas de disparo como ação menor.",
  "Rapid Counter": "Contra-ataques extras por turno iguais ao seu mod. de Agilidade.",
  "Rapid Shot": "Ataque à distância com −2 no acerto e um dado de dano a mais.",
  "Rapid Strike": "Ataque corpo a corpo com −2 no acerto e um dado de dano a mais.",
  "Running Attack": "Ataca em qualquer ponto do seu movimento.",
  "Shake it Off": "Recupera um degrau do Break Gauge com duas ações menores em vez de três.",
  "Shield Bash": "Contra-ataca com o escudo; se superar duas defesas, interrompe o alvo.",
  "Shield Proficiency": "Sem a penalidade de −5 usando escudos.",
  "Skill Focus": "+5 em uma perícia treinada à sua escolha.",
  "Skill Training": "Treina mais uma perícia da lista da sua classe.",
  "Tactical Guard": "Troca acerto por Defesa de Reflexo ao atacar corpo a corpo.",
  "Tactical Withdrawal": "+5 de Reflexo contra contra-ataques.",
  "Threshold Up": "+5 no Break Threshold: fica mais difícil descer no Gauge.",
  "Throw": "Ao derrubar, arremessa o alvo 1 quadrado e causa dano.",
  "Trample": "Numa carga montada, atropela criaturas menores que a montaria.",
  "Trip": "Depois de agarrar, derruba o alvo.",
  "Triple Crit": "Críticos à distância causam o triplo do dano da arma.",
  "Unseat": "Um contra-ataque com haste pode derrubar o inimigo da montaria.",
  "Weapon Finesse": "Usa Agilidade no lugar de Força no dano com armas leves e de arremesso.",
  "Whirlwind Attack": "Ao usar Cleave, pode acertar todas as criaturas adjacentes a você.",
  "Weapon Proficiency": "Escolhe um grupo de armas e ignora a penalidade de −5 com ele."
};

export const WEAPON_GROUP_PT = {
  axes: "Machados", bludgeons: "Maças e martelos", bows: "Arcos", crossbows: "Bestas", knives: "Facas",
  polearms: "Armas de haste", staves: "Cajados", swords: "Espadas"
};

export const STANDARD_ARRAY = [16, 14, 12, 10, 10, 8];
export const POINT_BUY = { start: 7, budget: 35, costs: { 7: 0, 8: 1, 9: 2, 10: 3, 11: 4, 12: 5, 13: 6, 14: 8, 15: 10, 16: 12, 17: 15, 18: 18 } };

/** Look up a guide text by name, ignoring case, spacing and a "(group)" suffix. */
export function guideText(table, name) {
  if (!name) return "";
  if (table[name]) return table[name];
  const normal = value => String(value).normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
  const wanted = normal(name);
  const base = wanted.replace(/\s*\(.*\)\s*$/, "");
  for (const [key, value] of Object.entries(table)) {
    const candidate = normal(key);
    if (candidate === wanted) return value;
  }
  for (const [key, value] of Object.entries(table)) if (normal(key) === base) return value;
  return "";
}
