# Paramètres du FM-1 (KARMA 3.1.6)

Généré par `python3 outils/catalogue.py` ; les textes se modifient dans [`outils/textes.json`](../outils/textes.json).

## Son (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Volume | LVL |  | 0 | bouton | Coupé à 7,5 dB | Sert à équilibrer les pistes entre elles. À zéro, la piste ne s’entend plus. |
| Trim du son | TRIM |  | 8 | bipolaire | -32 à 31,5 dB | Met tous les sons à la même force. Chaque son arrive avec sa valeur, n’y touche que s’il est trop fort ou trop faible. |
| Panoramique | PAN |  | 39 | bipolaire | -100 à +98 % | Place la piste à gauche ou à droite. Écarter les pistes aide à les distinguer. |
| Mute | MUTE |  | 40 | bascule | Coupé, Activé | La piste se tait, mais sa séquence continue d’avancer. Quand tu la rallumes, elle tombe au bon endroit. |

## Moteur (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Onde | WAVE | ACID | 63 | bascule | Dent de scie, Carrée | Dent de scie est riche et mordante. Carrée est plus creuse. |
| Onde | WAVE | JUNO | 63 | liste | Dent de scie, Impulsion, Dent de scie + impulsion | Dent de scie est riche, Impulsion est plus creuse. Les deux ensemble donnent un son plus plein. |
| Modèle | MODEL | ELEMENTS | 63 | liste | Rebonds, Pincé, Archet, Souffle, Voix inquiétante (Ominous) | La façon de faire sonner l’objet : rebonds, plectre, archet ou souffle. Voix inquiétante est un son à part, sombre et mouvant. |
| Modèle | MODEL | PLAITS | 63 | liste | Wavefolder, Essaim de dents de scie (Swarm), Tables d’onde, Harmoniques additives, ... Charleston (24 valeurs) | Vingt-quatre façons de fabriquer un son. Harmonics, Timbre et Morph changent d’effet avec lui. |
| Kit | KIT | BATTERIE | 63 | liste | HEX BOOM, HEX ACID, HEX METAL, HEX GLITCH, ... Mon kit HEX 4 (46 valeurs) | Change les 16 sons d’un coup. Le rythme reste le même. |
| Cutoff | CUT | ACID | 64 | bouton | 0 à 100 % | Bas, le son est sourd. Haut, il s’ouvre et devient brillant. |
| Pulse Width | PW | JUNO | 64 | bouton | 0 à 100 % | Rend l’onde Impulsion plus fine et plus nasale. Sur Dent de scie, on n’entend rien changer. |
| Structure | STRC | ELEMENTS | 64 | bouton | 0 à 100 % | Change l’objet qui résonne, d’une corde à une cloche. Selon le mode : Ratio FM. |
| Harmonics | HARM | PLAITS | 64 | bouton | 0 à 100 % | Change la richesse du son. L’effet dépend du modèle, tourne-le à l’oreille. Selon le mode : Type d’accord. |
| Inutilisé | - | BATTERIE | 64 | inutilisé |  | KARMA n’a rien mis sur ce bouton. |
| Resonance | RES | ACID | 65 | bouton | 0 à 100 % | Fait couiner le filtre. C’est le cri des lignes acid. |
| Sub Oscillator | SUB | JUNO | 65 | bouton | 0 à 100 % | Ajoute la même note une octave plus bas. Donne du poids aux basses. |
| Brillance | BRIT | ELEMENTS | 65 | bouton | 0 à 100 % | Bas, l’objet sonne mat. Haut, il sonne clair. Selon le mode : Quantité de FM. |
| Timbre | TIMB | PLAITS | 65 | bouton | 0 à 100 % | Souvent, plus tu montes, plus le son est brillant. L’effet dépend du modèle. Selon le mode : Renversement. |
| Inutilisé | - | BATTERIE | 65 | inutilisé |  | KARMA n’a rien mis sur ce bouton. |
| Env Mod | ENV | ACID | 66 | bouton | 0 à 100 % | À chaque note, le filtre s’ouvre puis se referme. Plus haut, l’effet wah-wah est plus fort. |
| Noise | NOISE | JUNO | 66 | bouton | 0 à 100 % | Ajoute du souffle au son, comme du vent. |
| Damping | DAMP | ELEMENTS | 66 | bouton | 0 à 100 % | Bas, le son s’étouffe vite. À fond, il résonne sans fin. Selon le mode : Feedback FM. |
| Morph | MRPH | PLAITS | 66 | bouton | 0 à 100 % | Transforme peu à peu le son en un autre. L’effet dépend du modèle. Selon le mode : Timbre d’accord. |
| Inutilisé | - | BATTERIE | 66 | inutilisé |  | KARMA n’a rien mis sur ce bouton. |
| Decay | DEC | ACID | 67 | bouton | 0 à 100 % | Le temps que met le filtre à se refermer. Bas, la note est sèche. Haut, elle miaule. |
| Cutoff | CUT | JUNO | 67 | bouton | 0 à 100 % | Bas, le son est sourd. Haut, il s’ouvre et devient brillant. |
| Position | POS | ELEMENTS | 67 | bouton | 0 à 100 % | L’endroit où l’objet est frappé ou frotté. Le timbre change, comme entre le centre et le bord d’un tambour. Selon le mode : Detune. |
| Env vers Timbre | ENV | PLAITS | 67 | bouton | 0 à 100 % | À chaque note, Timbre s’ouvre puis se referme. À zéro, il ne bouge pas. |
| Inutilisé | - | BATTERIE | 67 | inutilisé |  | KARMA n’a rien mis sur ce bouton. |
| Accent | ACC | ACID | 68 | bouton | 0 à 100 % | À quel point les notes accentuées de la séquence ressortent. |
| Resonance | RES | JUNO | 68 | bouton | 0 à 100 % | Fait ressortir l’endroit où le filtre coupe. À fond, il siffle tout seul. |
| Accent | ACC | ELEMENTS | 68 | bouton | 0 à 100 % | Rend la frappe plus forte, plus claire et plus longue, surtout quand la note est jouée fort. Selon le mode : Brillance. |
| Sub Oscillator | SUB | PLAITS | 68 | bouton | 0 à 100 % | Ajoute une note ronde une octave plus bas. Donne du poids au son. |
| Inutilisé | - | BATTERIE | 68 | inutilisé |  | KARMA n’a rien mis sur ce bouton. |
| Drive | DRV | ACID | 69 | bouton | 0 à 100 % | Salit et épaissit le son. À zéro, rien. |
| Env vers Filtre | ENV | JUNO | 69 | bouton | 0 à 100 % | À chaque note, le filtre s’ouvre en suivant l’enveloppe de la piste. À zéro, il ne bouge pas. |
| Pression d’archet | BOW | ELEMENTS | 69 | bouton | 0 à 100 % | Léger, on entend surtout le frottement. Appuyé, l’objet chante. Selon le mode : Durée des rebonds, Durée pincée, Force du souffle, Forme. |
| Inutilisé | - | PLAITS | 69 | inutilisé |  | KARMA n’a rien mis sur ce bouton. |
| Inutilisé | - | BATTERIE | 69 | inutilisé |  | KARMA n’a rien mis sur ce bouton. |
| Temps de Slide | SLIDE | ACID | 70 | bouton | 0 à 100 % | Le temps que met la hauteur à glisser d’une note à l’autre, sur les pas marqués Glissé. |
| Chorus Juno | CHOR | JUNO | 70 | liste | Coupé, Chorus I, Chorus II, Chorus I + II | Le grand son large du Juno. I + II ajoute un vibrato rapide. |
| Frappe audible | EXC | ELEMENTS | 70 | bouton | 0 à 100 % | Ajoute le bruit du choc lui-même. À zéro, on n’entend que l’objet qui résonne. Selon le mode : Couleur du souffle, Espace. |
| Inutilisé | - | PLAITS | 70 | inutilisé |  | KARMA n’a rien mis sur ce bouton. |
| Inutilisé | - | BATTERIE | 70 | inutilisé |  | KARMA n’a rien mis sur ce bouton. |

## Enveloppe (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Attack | ATK |  | 1 | bouton | 1 à 10000 ms | Le temps que met la note à monter. À zéro elle claque, plus haut elle arrive en douceur. |
| Decay | DEC |  | 2 | bouton | 1 à 10000 ms | Après son pic, la note redescend jusqu’au niveau de Sustain. Bas, c’est un coup sec. Haut, une descente lente. |
| Sustain | SUS |  | 3 | bouton | 0 à 100 % | Le volume de la note tant que tu gardes la touche enfoncée. À zéro, elle s’éteint toute seule. |
| Release | REL |  | 4 | bouton | 1 à 10000 ms | Ce qui reste du son quand tu lâches la touche. Bas, il s’arrête net. Haut, il traîne. |
| Env calée tempo | ESYNC |  | 59 | bascule | Coupé, Activé | Attack, Decay et Release se règlent alors en durées de note, comme la noire ou la croche. Ils suivent le tempo. Change le sens des réglages Attack, Decay et Release (voir leurs variantes). |
| Env vers Filtre | FLT |  | 5 | bipolaire | -100 à +98 % | À droite, chaque note s’éclaircit. À gauche, elle s’assombrit. Au milieu, rien ne bouge. |
| Env vers Pitch | PIT |  | 6 | bipolaire | -100 à +98 % | À droite, chaque note part de plus haut et tombe, comme un coup de grosse caisse. À gauche, elle part de plus bas. |
| Env vers Forme | SHP |  | 7 | bipolaire | -100 à +98 % | Le timbre se transforme pendant la note. Sur Juno, c’est la largeur de l’onde Impulsion. Sur Plaits, c’est Morph. |

## Filtre (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Filtre de piste | FILT |  | 50 | bipolaire | passe-bas 100 % / coupé / passe-haut 100 % | À gauche, le son perd ses aigus et s’étouffe. À droite, il perd ses graves et s’amincit. Au centre, rien ne change. |
| Type filtre ANALOG | TYPE |  | 58 | inutilisé |  | Ne fait plus rien : le moteur ANALOG n’existe plus dans cette version. |

## LFO (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| LFO Rate | RATE |  | 9 | bouton | 0,05 à 40 Hz | La vitesse du va-et-vient. Lent, le son respire. Rapide, il tremble. |
| LFO Waveform | WAVE |  | 10 | liste | Sinus, Triangle, Dent de scie, Carrée, Aléatoire (Sample & Hold) | Le dessin du va-et-vient. Sinus monte et descend en douceur, Carrée saute d’un coup, Aléatoire change au hasard. |
| LFO Phase | PHS |  | 11 | bouton | 0 à 127 | L’endroit où le va-et-vient démarre quand tu joues après un silence. Il commence alors toujours pareil. |
| LFO Fade-in | FADE |  | 12 | bouton | 1 à 10000 ms | Le va-et-vient arrive petit à petit. Pratique pour un vibrato qui n’entre que sur les notes longues. |
| LFO Sync | SYNC |  | 60 | liste | Coupé, 4 mesures, 2 mesures, 1 mesure, Blanche, Noire, Croche, Croche triolet, Double croche, Double croche triolet, Triple croche | Cale le va-et-vient sur le tempo, par exemple un aller-retour par mesure. Rate ne sert plus. |
| LFO Trigger | TRIG |  | 61 | bascule | À chaque note, En continu | À chaque note, le va-et-vient repart du début quand tu joues après un silence. En continu, il tourne sans s’arrêter. |
| LFO Polarité | POL |  | 62 | bascule | Bipolaire, Unipolaire | Bipolaire, le va-et-vient passe au-dessus et en dessous du réglage. Unipolaire, il reste au-dessus. |

## LFO vers (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| LFO vers Pitch | PIT |  | 13 | bipolaire | -100 à +98 % | La note vibre, comme un chanteur qui fait un vibrato. À fond, ça devient une sirène. |
| LFO vers Filtre | FLT |  | 14 | bipolaire | -100 à +98 % | Le son s’ouvre et se referme en boucle, comme un wah-wah automatique. |
| LFO vers Forme | SHP |  | 15 | bipolaire | -100 à +98 % | Le timbre va et vient. Sur Juno, c’est la largeur de l’onde Impulsion. Sur Plaits, c’est Morph. |
| LFO vers Volume | AMP |  | 16 | bouton | 0 à 100 % | Le volume monte et descend tout seul. Avec un Rate rapide, le son tremble. |

## Voix (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Voix | VCE |  | 37 | liste | Polyphonique, Mono, Legato, Unisson | Polyphonique joue des accords. Mono et Legato jouent une note à la fois. Unisson empile plusieurs voix sur une seule note. |
| Glide | GLD |  | 38 | bouton | 1 à 10000 ms | La hauteur glisse jusqu’à la note suivante au lieu de sauter. Plus haut, la glissade est plus lente. |
| Mode de Glide | GLMOD |  | 41 | bascule | Vitesse constante, Durée constante | Vitesse constante : un grand écart glisse plus longtemps qu’un petit. Durée constante : toutes les glissades durent autant. |
| Priorité de note | PRIO |  | 42 | liste | Dernière note, Plus grave, Plus aiguë | Quand tu tiens plusieurs touches, une seule sonne : la dernière jouée, la plus grave ou la plus aiguë. |
| Attribution de voix | ALLOC |  | 43 | bascule | Rotation des voix, Réutilise la voix | Choisit quelle voix libre joue la note suivante : chacune son tour, ou celle qui jouait la hauteur la plus proche. |
| Detune unisson | DTUNE |  | 44 | bouton | 0 à 127 | Les voix empilées ne sont plus tout à fait à la même hauteur. Le son s’élargit et se met à flotter. |

## Arpège (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Arpège | MODE |  | 17 | liste | Coupé, Montant, Descendant, Monte et descend, Au hasard, Ordre de jeu | Allume l’arpège et choisit l’ordre des notes que tu tiens : en montant, en descendant, en va-et-vient ou au hasard. |
| Arpège Rate | RATE |  | 18 | liste | Noire, Croche, Double croche, Triple croche, Croche triolet, Double croche triolet | Toujours calé sur le tempo. En doubles croches, tu entends quatre notes par temps. |
| Arpège Octaves | OCT |  | 19 | bouton | 1 à 4 octaves | Rejoue tes notes de plus en plus haut avant de recommencer, sur une à quatre octaves. |
| Arpège Gate | GATE |  | 20 | bouton | 1 à 100 % | Bas, les notes sont courtes et piquées. Haut, elles sont longues et se touchent. |
| Arpège Swing | SWG |  | 21 | bouton | 0 à 100 | Une note sur deux arrive un peu en retard. À zéro c’est droit, plus haut ça balance. |
| Arpège Probabilité | PROB |  | 22 | bouton | 0 à 100 % | À fond, toutes les notes jouent. Plus bas, certaines sautent au hasard. |
| Arpège Hold | HOLD |  | 23 | bascule | Coupé, Activé | L’arpège continue quand tu lâches les touches. Tu as les mains libres pour tourner les réglages. |
| Arpège Ordre | ORD |  | 24 | bascule | Par hauteur, Ordre de jeu | Range tes notes de la plus grave à la plus aiguë, ou dans l’ordre où tu les as jouées. |

## Slicer (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Slicer | SLCR |  | 45 | liste | Coupé, Gate, Stutter (bégaiement) | Gate coupe le son par moments. Stutter répète un petit bout, comme un bégaiement. |
| Motif du Slicer | PAT |  | 46 | bouton | 1 à 16 | Seize rythmes au choix. Le dessin au-dessus montre quand le son passe et quand il se coupe. |
| Rate du Slicer | RATE |  | 47 | liste | Croche, Double croche, Triple croche, Croche triolet, Double croche triolet, Triple croche triolet | La vitesse du hachage, calée sur le tempo. Un pas plus court donne un battement plus serré. |
| Depth du Slicer | DEPTH |  | 48 | bouton | 0 à 100 % | En Gate, à fond, le son disparaît dans les trous. En Stutter, plus tu montes, plus la répétition s’entend. |

## Insert (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Insert | INSRT |  | 53 | liste | Coupé, Saturation douce, Saturation dure, Wavefolder, Fuzz, Bitcrusher, Phaser, Flanger, Chorus | Salit le son, l’écrase ou le fait onduler. Coupé, la piste sonne comme sans lui. |
| Insert A | INS A |  | 54 | bouton | 0 à 100 % | Prend un nom et un rôle dès que tu choisis un effet. Selon le mode : Insert Drive, Résolution (bits), Insert Rate. |
| Insert B | INS B |  | 55 | bouton | 0 à 100 % | Prend un nom et un rôle dès que tu choisis un effet. Selon le mode : Insert Tone, Échantillonnage, Insert Depth. |
| Insert C | INS C |  | 56 | bouton | 0 à 100 % | Prend un nom et un rôle dès que tu choisis un effet. Selon le mode : Insert Volume, Passe-bas Crush, Insert Feedback. |
| Insert Mix | MIX |  | 57 | bouton | 0 à 100 % | À zéro, tu entends le son d’origine. À fond, seulement le son avec l’effet. |

## Envois (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Drive | DST |  | 33 | bouton | 0 à 100 % | Un peu, le son grossit. Beaucoup, il se salit. |
| Envoi Chorus | CHO |  | 34 | bouton | 0 à 100 % | Plus tu montes, plus le son de la piste est épais et large. |
| Envoi Delay | DLY |  | 35 | bouton | 0 à 100 % | La dose d’écho de cette piste. L’écho lui-même se règle dans Delay. |
| Envoi Reverb | REV |  | 36 | bouton | 0 à 100 % | Un peu, la piste reste devant. Beaucoup, elle s’éloigne dans une grande pièce. |

## Touches et gamme (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Tonique | ROOT |  | 25 | liste | Do, Do dièse, Ré, Ré dièse, Mi, Fa, Fa dièse, Sol, Sol dièse, La, La dièse, Si | La note de base de cette piste seule. Pour changer les trois synthés à la fois, prends le bouton de tonalité, en haut. |
| Gamme | SCL |  | 26 | liste | Chromatique, Majeur, Mineur, Dorien, ... Diminuée ton / demi-ton (16 valeurs) | La couleur des notes. Majeur sonne clair, mineur plus sombre. Accord et Calage s’en servent. |
| Calage clavier | QNT |  | 27 | liste | Coupé, Arrondi à la gamme, Touches blanches | Évite les fausses notes sur le FM-1. Arrondi ramène chaque touche dans la gamme. Touches blanches fait taire les noires. |
| Accord | CHORD |  | 49 | liste | Coupé, Accord de 3 notes, Septième, Neuvième, Sus4, Power chord (quinte) | Chaque touche blanche du FM-1 joue un accord entier de la gamme. Une touche noire tenue en même temps le modifie. |
| Transpose | TRN |  | 28 | bipolaire | -24 à +24 demi-tons | Monte ou descend tout ce que joue la piste, demi-ton par demi-ton. Douze demi-tons font une octave. |
| Strum | STRUM |  | 51 | bipolaire | -60 à +60 ms par note | Les notes de l’accord partent l’une après l’autre, comme sur une guitare. À droite vers l’aigu, à gauche vers le grave. |
| Voice leading | VLEAD |  | 52 | bascule | Coupé, Activé | Chaque accord est joué au plus près du précédent. La suite coule au lieu de sauter. |

## Séquence (piste)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Longueur | LEN |  | 29 | bouton | 1 à 64 pas | Le nombre de pas avant que la boucle recommence. Avec des longueurs différentes, les pistes se décalent à chaque tour. |
| Division | DIV |  | 30 | liste | Noire, Croche, Double croche, Triple croche, Croche triolet, Double croche triolet, Blanche, 1 mesure, 2 mesures | Avec un pas plus court, la séquence défile plus vite. Le tempo, lui, ne change pas. |
| Swing de piste | SWG |  | 31 | bouton | 0 à 100 | Un pas sur deux arrive en retard, et la piste balance. S’ajoute au Swing général. |
| Gate séquence | GATE |  | 32 | bouton | 1 à 100 % | Bas, les notes sont courtes et détachées. Haut, elles sont longues et se touchent. |

## Tempo (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Tempo | BPM |  | 0 | bouton | 40 à 240 BPM | La vitesse du morceau. Les échos, l’arpège et le Slicer la suivent. |
| Swing | SWING |  | 1 | bouton | 0 à 100 | Un pas sur deux arrive en retard, et tout le morceau balance. À zéro, il est droit. |
| Métronome | CLICK |  | 2 | liste | Coupé, Pendant l’enregistrement, Activé | Un tic à chaque temps, pour jouer en place. Il ne s’enregistre jamais dans la séquence. |
| Accord général | TUNE |  | 3 | bipolaire | -50 à +50 cents | Accorde le FM-1 avec un autre instrument. Il monte ou descend d’un quart de ton au plus. |

## Delay (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Delay Time | TIME |  | 4 | liste | Noire, Croche, Double croche, Triple croche, Croche triolet, Double croche triolet, Croche pointée, Double croche pointée, Noire pointée | Toujours calé sur le tempo. Quand le morceau est lent, l’écart entre deux échos ne dépasse pas une seconde et demie. |
| Delay Feedback | FDBK |  | 5 | bouton | 0 à 100 % | Bas, l’écho s’arrête vite. Haut, il se répète longtemps. |
| Delay Color | COLR |  | 6 | bouton | 0 à 100 % | Rend les répétitions plus sourdes ou plus claires. |
| Delay Mix | MIX |  | 7 | bouton | 0 à 100 % | Le volume des échos pour tout le morceau. À zéro, aucune piste n’a d’écho. |

## Reverb (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Reverb Size | SIZE |  | 8 | bouton | 0 à 100 % | Petite, une chambre. Grande, une église où le son traîne longtemps. |
| Reverb Damping | DAMP |  | 9 | bouton | 0 à 100 % | Bas, la pièce sonne claire. Haut, les aigus s’éteignent vite et elle devient sourde. |

## Chorus (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Chorus Rate | CRT |  | 10 | bouton | 0,05 à 40 Hz | Lent, le son flotte. Rapide, il se met à trembler. |
| Chorus Depth | CDP |  | 11 | bouton | 0 à 100 % | Un peu, le son s’élargit. Beaucoup, il ondule nettement. |

## Cloud (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Envoi Cloud | SEND |  | 45 | bouton | 0 à 100 % | La dose de la piste choisie dans le nuage. En batterie, seulement le son choisi sur le FM-1. |
| Cloud Position | POS |  | 46 | bouton | 0 à 100 % | Bas, les grains viennent de ce que tu viens de jouer. Haut, ils sont pris jusqu’à une seconde et demie plus tôt. |
| Cloud Size | SIZE |  | 47 | bouton | 0 à 100 % | Petits, les grains crépitent. Grands, ils se fondent en une nappe floue. |
| Cloud Pitch | PITCH |  | 48 | bipolaire | -24 à +24 demi-tons | Monte ou descend le nuage, de deux octaves au plus. La piste garde sa hauteur. |
| Cloud Densité | DENS |  | 49 | bouton | 0 à 100 % | Au milieu, aucun grain. À gauche, ils tombent régulièrement. À droite, au hasard. Plus tu t’écartes du milieu, plus il y en a. |
| Cloud Texture | TEXT |  | 50 | bouton | 0 à 100 % | Bas, les grains claquent. Haut, leurs bords s’adoucissent et le nuage devient lisse. |
| Cloud Feedback | FDBK |  | 51 | bouton | 0 à 100 % | Le nuage s’enregistre lui-même et s’épaissit. |
| Cloud Freeze | FRZ |  | 52 | bascule | Coupé, Activé | Le nuage continue avec ce qu’il a déjà. Ce que tu joues ensuite n’y entre plus. |

## Master (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Dust | DUST |  | 27 | bouton | 0 à 100 % | Vieillit tout le morceau : moins d’aigus, du grain, du souffle et des craquements. |
| Duck | DUCK |  | 28 | bouton | 0 à 100 % | À chaque grosse caisse, les synthés baissent puis remontent. Le kick ressort mieux. |
| Filtre général | FILT |  | 29 | bipolaire | passe-bas 100 % / coupé / passe-haut 100 % | À gauche, tout le morceau s’étouffe. À droite, il perd ses graves. Au centre, rien ne change. |
| Vitesse de roll | ROLL |  | 30 | liste | Croche, Double croche, Triple croche, Triple croche triolet, Quadruple croche | Sur le FM-1, tiens ARP et une touche : la note se répète à cette vitesse. |

## Texture (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Texture | SRC |  | 37 | liste | Coupé, Vinyle, Bande, Pluie, Vent, Radio, Pièce, Échantillon utilisateur 1, Échantillon utilisateur 2, Échantillon utilisateur 3, Échantillon utilisateur 4 | Le bruit de fond qui tourne sous le morceau. Les échantillons utilisateur sont tes propres sons. |
| Texture Volume | LEVEL |  | 38 | bouton | 0 à 100 % | Bas, le fond reste discret. Haut, il passe devant. |
| Texture Tone | TONE |  | 39 | bipolaire | passe-bas 100 % / coupé / passe-haut 100 % | À gauche, le fond est sourd. À droite, il est mince et aigu. Au centre, il garde sa couleur. |
| Texture Mouvement | MOVE |  | 40 | bouton | 0 à 100 % | Le fond monte et descend tout seul, en volume et en clarté. À zéro, il ne bouge pas. |
| Texture Rate | RATE |  | 41 | liste | 1 mesure, 2 mesures, 4 mesures, 8 mesures, 16 mesures | Une respiration dure de une à seize mesures. Monte d’abord Mouvement, sinon rien ne bouge. |
| Texture quand | WHEN |  | 42 | bascule | Pendant la lecture, Toujours | Seulement pendant la lecture, ou tout le temps, même à l’arrêt. |
| Texture Duck | DUCK |  | 43 | bascule | Coupé, Activé | La grosse caisse fait aussi baisser le fond. Il faut que Duck soit monté dans Master et tempo. |

## Batterie (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Volume batterie | LVL |  | 25 | bouton | 0 à 100 % | Sert à équilibrer la batterie avec les synthés. À zéro, elle ne s’entend plus. |
| Reverb batterie | REV |  | 26 | bouton | 0 à 127 | Met toute la batterie dans la pièce. S’ajoute à la dose de chaque son, réglée sur le FM-1. |
| Delay batterie | DLY |  | 32 | bouton | 0 à 127 | Met toute la batterie dans l’écho. S’ajoute à la dose de chaque son, réglée sur le FM-1. |
| Modèle HEX | MODEL |  | 61 | liste | Tambour, Caisse claire, Clap, Cymbale, Charleston | Le type de son : tambour, caisse claire, clap, cymbale ou charleston. Certains réglages changent de nom avec lui. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Onde HEX | WAVE |  | 62 | liste | Sinus, Triangle, Dent de scie, Carrée, Bruit, Impulsion 12 %, Impulsion 25 %, Impulsion 37 % | La matière de départ. Sinus est rond, Carrée est plus creuse, Bruit est un souffle. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Pitch HEX | TUNE |  | 63 | bouton | 0 à 127 | Grave pour une grosse caisse, aigu pour une petite percussion. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Courbe de Pitch | P.SLP |  | 64 | bipolaire | -64 à 62 | Sert quand Pitch quantité est monté. À zéro, la hauteur tombe en ligne droite, sinon en courbe. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. Selon le mode : Accord fin. |
| Attack HEX | ATK |  | 65 | bouton | 0 à 127 | À zéro, le coup démarre net. Plus haut, il arrive en douceur. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Decay HEX | DEC |  | 66 | bouton | 0 à 127 | Bas, un coup sec. Haut, un coup qui traîne. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Courbe du volume | SLOPE |  | 67 | bouton | 0 à 127 | Bas, le son chute d’un coup puis traîne. Haut, il tient puis tombe. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Volume du son | LEVEL |  | 68 | bouton | 0 à 127 | Équilibre ce son avec les autres sons du kit. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Quantité de Pitch | P.AMT |  | 69 | bouton | 0 à 127 | Le coup part de plus haut et plonge. Un peu lui donne du punch, beaucoup fait un effet laser. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. Selon le mode : Niveau modulateur 2. |
| Decay de Pitch | P.DEC |  | 70 | bouton | 0 à 127 | Bas, la chute est brève et le coup claque. Haut, on entend la hauteur descendre. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. Selon le mode : Pitch modulateur 2. |
| Pitch modulant | M.PIT |  | 71 | bouton | 0 à 127 | Change la couleur métallique du son. Monte d’abord Quantité FM, sinon rien ne s’entend. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. Selon le mode : Fréquence du bruit, Pitch modulateur 1. |
| Quantité de FM | FM |  | 72 | bouton | 0 à 127 | Mêle une seconde onde au son. Il devient plus riche, puis métallique. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. Selon le mode : Dose de bruit, Niveau modulateur 1. |
| Transitoire | TRANS |  | 73 | liste | Snap (clic synthétique), Offset, Clic 1, Clic 2, ... Snare 2 (absent : non joué) (14 valeurs) | Le petit choc ajouté au début : un clic, ou un bout de kick, de tom ou de caisse claire. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Volume du clic | T.LVL |  | 74 | bouton | 0 à 127 | À zéro, pas de choc au début. Plus haut, le coup perce mieux. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Pitch du clic | T.PIT |  | 75 | bouton | 0 à 127 | Rend le choc du début plus grave ou plus aigu. Avec Snap, il le rend plus ou moins rapide. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Crush HEX | CRUSH |  | 82 | bouton | 0 à 126 | Rend le son granuleux, comme dans un vieux jeu vidéo. À zéro, rien. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Type de filtre HEX | FILT |  | 76 | liste | Passe-bas, Passe-haut, Passe-bande, Passe-bande 2, Coupe-bande (Notch), Crête (Peak), Passe-bas 2, Sans filtre | Passe-bas étouffe le son. Passe-haut l’amincit. Passe-bande ne garde que le milieu. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Cutoff HEX | CUT |  | 77 | bouton | 0 à 127 | L’endroit où le filtre coupe. Avec Passe-bas, plus tu descends, plus le son est sourd. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Resonance HEX | RES |  | 78 | bouton | 0 à 127 | Le filtre se met à siffler à l’endroit où il coupe. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Drive du filtre | DRIVE |  | 79 | bouton | 0 à 127 | Le filtre sature : le son s’épaissit, puis se salit. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |
| Onde de modulation | MOD |  | 80 | bouton | 0 à 127 | Les choix FM déforment le son avec une seconde onde. Les choix Mix l’ajoutent par-dessus. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. Selon le mode : Répétition du clap, Ondes modulantes. |
| Distorsion HEX | DIST |  | 81 | bouton | 0 à 127 | Le coup devient plus dur et plus sale. Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync. |

## Suite d’accords (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Tonique générale | KEY |  | 104 | liste | Do, Do dièse, Ré, Ré dièse, Mi, Fa, Fa dièse, Sol, Sol dièse, La, La dièse, Si | La note de base des boucles du générateur. Elle change aussi pour les trois synthés. Change aussi la tonique et la gamme des trois synthés et du générateur acid, et réécrit les parties générées. |
| Gamme générale | MODE |  | 105 | liste | Mineur, Dorien, Phrygien, Majeur, Mixolydien | Mineur sonne sombre, majeur sonne clair. La gamme des trois synthés change aussi. Change aussi la tonique et la gamme des trois synthés et du générateur acid, et réécrit les parties générées. |
| Progression | PROG |  | 106 | liste | Bourdon (i), Balancement (i, bVII), Profond (i, iv), Épique (i, bVI, bVII), Pop (i, bVI, III, bVII), Ambiance (i, iv, bVI, v) | Les accords que suivent les boucles du générateur. Bourdon reste sur un seul. |
| Mesures | BARS |  | 107 | liste | 1, 2, 4 | Donne la même longueur à toutes les boucles du générateur : une, deux ou quatre mesures. |

## Générateurs (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Générateur | GEN |  | 83 | bascule | Coupé, Actif | Actif, la machine écrit une boucle à la place de la séquence. Coupé, la dernière boucle écrite reste. |
| Dérive | DRIFT |  | 84 | bouton | 0 à 100 % | À zéro, la boucle reste la même. Plus haut, elle change au fil des tours en gardant son allure. |
| Densité GEN | DENS |  | 85 | bouton | 0 à 100 % | Bas, peu de notes. Haut, une boucle chargée. Vaut pour les trois synthés. Clique Nouvelle boucle pour l’entendre. |
| Étendue du lead | RANGE |  | 86 | bouton | 1 à 3 | Jusqu’où la mélodie de la piste 3 monte et descend. Clique Nouvelle boucle pour l’entendre. |
| Octave GEN | OCT |  | 87 | bouton | 1 à 5 | Monte ou descend les boucles des trois synthés, une octave à la fois. Clique Nouvelle boucle pour l’entendre. |
| Accents GEN | ACC |  | 88 | bouton | 0 à 100 % | Le nombre de notes qui ressortent, dans la basse et la mélodie. Clique Nouvelle boucle pour l’entendre. |
| Slides GEN | SLIDE |  | 89 | bouton | 0 à 100 % | Le nombre de notes de basse qui glissent vers la suivante. Clique Nouvelle boucle pour l’entendre. |
| Nouvelle boucle | NEW |  | 90 | action |  | Compose une autre boucle avec les mêmes réglages. Elle remplace la séquence de la piste. Action : Écrit une nouvelle boucle sur la piste de synthé sélectionnée (annulable), que la valeur vienne de la machine ou de l’USB. La valeur revient à zéro. |
| Acid densité | DENS |  | 53 | bouton | 0 à 100 % | Bas, la ligne a beaucoup de trous. Haut, presque chaque pas joue. La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c. |
| Acid accents | ACC |  | 54 | bouton | 0 à 100 % | Le nombre de notes qui ressortent. Elles donnent du relief à la ligne. La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c. |
| Acid slides | SLIDE |  | 55 | bouton | 0 à 100 % | Le nombre de notes qui glissent vers la suivante. La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c. |
| Acid Seed | SEED |  | 56 | bouton | 0 à 999 | Change-la pour une autre ligne. Reviens au même chiffre, et tu retrouves la même ligne. La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c. |
| Gamme acid | SCALE |  | 57 | liste | Mineur, Phrygien, Mineur harmonique, Pentatonique mineur, Dorien, Majeur | Les couleurs de la ligne : mineur sonne sombre, majeur sonne clair. La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c. |
| Acid octaves | OCT |  | 58 | bouton | 1 à 3 | À 1, la ligne reste serrée. À 3, elle s’étale sur trois octaves. La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c. |
| Tonique acid | ROOT |  | 59 | liste | Do, Do dièse, Ré, Ré dièse, Mi, Fa, Fa dièse, Sol, Sol dièse, La, La dièse, Si | La note autour de laquelle tourne la ligne. La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c. |
| Acid varier | VARY |  | 60 | action |  | Réécrit un quart des pas et garde les autres. Action : Réécrit un quart des pas de la ligne. N’agit que si la page ACID GEN 2 (ou ACID GEN) est affichée sur la machine, y compris quand la valeur est écrite par USB. |
| Générateur batterie | MODE |  | 91 | liste | Coupé, Carte de grooves, Euclidien | Carte de grooves mélange des rythmes tout prêts. Euclidien étale les coups le plus régulièrement possible. |
| Carte, de côté | MAP X |  | 92 | bouton | 0 à 127 | Passe d’un rythme à son voisin de gauche ou de droite. |
| Carte, de haut en bas | MAP Y |  | 93 | bouton | 0 à 127 | Passe d’un rythme à son voisin du dessus ou du dessous. |
| Chaos | CHAOS |  | 94 | bouton | 0 à 100 % | À zéro, le rythme est le même à chaque tour. Plus haut, des coups imprévus s’y glissent. |
| Densité Kick | KICK |  | 95 | bouton | 0 à 100 % | À zéro, aucun coup. À fond, la grosse caisse joue presque partout. |
| Densité Snare | SNARE |  | 96 | bouton | 0 à 100 % | À zéro, aucun coup. À fond, la caisse claire joue presque partout. |
| Densité Hats | HATS |  | 97 | bouton | 0 à 100 % | À zéro, aucun coup. À fond, le charleston joue presque partout. |
| Rotation | ROT |  | 98 | bouton | 0 à 15 | Décale la caisse claire et le charleston par rapport à la grosse caisse. |
| Sens de lecture | DIR |  | 99 | liste | À l’endroit, À l’envers, Aller-retour, Au hasard, Marche aléatoire | Au hasard saute n’importe où dans la boucle. Marche aléatoire avance, recule ou reste sur place. |
| Chance | CHANCE |  | 100 | bouton | 0 à 100 % | Ne concerne que les pas marqués CHANCE sur le FM-1 (tiens SEQ et le pas, puis OCT+ trois fois). Plus haut, ils jouent plus souvent. |
| Sauts d’octave | JUMP |  | 101 | bouton | 0 à 100 % | De temps en temps, une note saute une octave plus haut. À zéro, jamais. |
| Enjambée | STRIDE |  | 102 | bouton | 1 à 7 | À 1, tous les pas jouent dans l’ordre. À 3, la séquence avance de trois en trois et donne un autre rythme. |

## MIDI (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Horloge MIDI | SYNC |  | 13 | liste | Interne, USB, Prise MIDI (TRS) | Qui donne le tempo : le FM-1 lui-même, le Mac par l’USB, ou un appareil sur la prise MIDI. |
| MIDI In | IN |  | 14 | liste | Notes et horloge, Horloge seule, Canal 1, Canal 2, ... Canal 16 (18 valeurs) | Le canal choisi ici joue la piste sélectionnée. Notes et horloge : chaque canal joue sa piste. Horloge seule : aucune note ne passe. |
| MIDI Out | OUT |  | 12 | bascule | Touches seulement, Touches, séquence et arpège | Ce que le FM-1 envoie à tes autres appareils : seulement les touches que tu joues, ou aussi la séquence et l’arpège. |
| Canal MIDI piste 1 | CH1 |  | 33 | liste | Coupé, 1, 2, 3, ... 16 (17 valeurs) | Le canal sur lequel cette piste reçoit et envoie ses notes. Coupé, elle n’en reçoit ni n’en envoie. |
| Canal MIDI piste 2 | CH2 |  | 34 | liste | Coupé, 1, 2, 3, ... 16 (17 valeurs) | Le canal sur lequel cette piste reçoit et envoie ses notes. Coupé, elle n’en reçoit ni n’en envoie. |
| Canal MIDI piste 3 | CH3 |  | 35 | liste | Coupé, 1, 2, 3, ... 16 (17 valeurs) | Le canal sur lequel cette piste reçoit et envoie ses notes. Coupé, elle n’en reçoit ni n’en envoie. |
| Canal MIDI batterie | CH4 |  | 24 | liste | Coupé, 1, 2, 3, ... 16 (17 valeurs) | Le canal sur lequel la batterie reçoit et envoie ses notes. Coupé, elle n’en reçoit ni n’en envoie. |
| Autres canaux MIDI | OTHER |  | 36 | bascule | Piste sélectionnée, Ignorés | Les canaux qui n’ont pas de piste jouent la piste choisie, ou sont ignorés. |
| Plage de Bend | BEND |  | 44 | bouton | +1 à +12 demi-tons | De combien la note monte quand tu pousses la molette de pitch à fond. 12 donne une octave. |
| Boutons contrôleur | KNOBS |  | 103 | liste | Table General MIDI, CC 70 à 77, CC 1 à 8, Automatique, Potards du FM-1 | Ce que règlent les huit potards d’un clavier relié à la prise MIDI du FM-1. L’appli ne transmet pas ceux d’un clavier branché au Mac. |

## Système (global)

| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |
|---|---|---|---|---|---|---|
| Charge CPU | CPU |  | 15 | lecture seule |  | À lire seulement. Près de 100 %, le FM-1 écourte des notes pour ne pas craquer. |
| Effacer la séquence | CLRSQ |  | 22 | action |  | Vide la séquence de la piste choisie. Le son de la piste ne change pas. Action : Sur la machine, deux crans : efface le motif de la piste sélectionnée (annulable). Écrire la valeur par USB ne déclenche rien. |
| Réinitialiser le son | INIT |  | 23 | action |  | Remet la piste sur le premier son de son moteur, avec ses réglages d’usine. Action : Sur la machine, deux crans : moteur par défaut et premier son sur la piste sélectionnée. Écrire la valeur par USB ne déclenche rien. |
| Nouveau projet | NEW |  | 31 | action |  | Repart de zéro : sons de départ, séquences vides, 90 BPM. Action : Sur la machine, deux crans : les quatre pistes reviennent aux sons de départ, motifs vides, 90 BPM (seul le dernier motif est annulable). Écrire la valeur par USB ne déclenche rien. |
| Moteur | ENG |  | 20 | liste | Plaits, Elements, Acid, Juno | La façon de fabriquer le son. Seule la piste 1 a le choix, entre Acid et Juno. |
| Section visée | PART |  | 16 | inutilisé |  | Ne fait rien depuis l’ordinateur. La machine n’a plus cette page. |
| Charger section | LOAD |  | 18 | action |  | Ne fait rien depuis l’ordinateur. Pour charger une partie, clique A, B, C ou D dans la barre du haut. Action : Sur la machine seulement, deux crans : charge la section A à D visée (le travail non enregistré est remplacé). Aucune page ne l’affiche. Écrire la valeur par USB ne déclenche rien. |
| Enregistrer section | SAVE |  | 19 | action |  | Ne fait rien depuis l’ordinateur. Pour garder ton travail dans une partie, ouvre Morceaux dans la barre du haut. Action : Sur la machine seulement, deux crans : écrit la boucle dans la section A à D visée. Aucune page ne l’affiche. Écrire la valeur par USB ne déclenche rien. |
| Name (inutilisé) | NAME |  | 17 | inutilisé |  | Ne fait rien. |
| Set moteur (inutilisé) | SET |  | 21 | inutilisé |  | Ne fait rien : le moteur change dès que tu le choisis. |

## Dépendances

| Quand | Réglages | Effet | Pourquoi |
|---|---|---|---|
| Kit = 808, 909, 606, Années 80, Vintage, Trap, Drill, Boombap, Lo-Fi, Phonk, House, Deep House, Techno, Minimal, Electro, Disco, Garage, Jungle, Dubstep, Dembow, Amapiano, Afro, Latin, Tribal, Synthwave, Chiptune, Arcade, Glitch, Industrial, Hyperpop, Ambient, Jazz, Kit utilisateur 1, Kit utilisateur 2, Kit utilisateur 3, Kit utilisateur 4, Grand kit utilisateur (3+4) | Modèle HEX, Onde HEX, Pitch HEX, Courbe de Pitch, Attack HEX, Decay HEX, Courbe du volume, Volume du son, Quantité de Pitch, Decay de Pitch, Pitch modulant, Quantité de FM, Transitoire, Volume du clic, Pitch du clic, Type de filtre HEX, Cutoff HEX, Resonance HEX, Drive du filtre, Onde de modulation, Distorsion HEX, Crush HEX | sans effet | Le kit choisi n’est pas un kit HEX. Prends HEX BOOM dans Kit. |
| LFO Sync = 4 mesures, 2 mesures, 1 mesure, Blanche, Noire, Croche, Croche triolet, Double croche, Double croche triolet, Triple croche | LFO Rate | sans effet | La vitesse suit le tempo. Coupe Sync pour la régler ici. |
| LFO Trigger = En continu | LFO Phase | sans effet | Le LFO tourne en continu, il n’a pas de départ. Mets Trigger sur À chaque note. |
| Arpège = Coupé | Arpège Rate, Arpège Octaves, Arpège Gate, Arpège Probabilité, Arpège Hold, Arpège Ordre | sans effet | Arpège coupé. Choisis un ordre dans Mode. |
| Slicer = Coupé | Motif du Slicer, Rate du Slicer, Depth du Slicer | sans effet | Le Slicer est coupé. Clique un motif pour l’allumer. |
| Insert = Coupé | Insert A, Insert B, Insert C, Insert Mix | sans effet | Aucun effet n’est choisi. Prends-en un dans Effet. |
| Accord = Coupé | Voice leading | sans effet | Il faut des accords. Choisis-en un dans Accord. |
| Accord = Coupé | Strum | partiel | Sans accord choisi, ce réglage n’agit que sur les pas de la séquence à plusieurs notes. |
| Accord = Accord de 3 notes, Septième, Neuvième, Sus4, Power chord (quinte) | Calage clavier | sans effet | Avec Accord, les touches blanches suivent déjà la gamme. |
| Glide = 0 | Mode de Glide | partiel | Glide est à zéro. Ce réglage n’agit alors que sur les pas marqués Glissé. |
| Voix = Polyphonique | Priorité de note | sans effet | La piste joue déjà toutes les notes. Mets Voix sur Mono pour t’en servir. |
| Voix = Mono, Legato, Unisson | Attribution de voix | sans effet | La piste ne joue qu’une note à la fois. Mets Voix sur Polyphonique pour t’en servir. |
| Voix = Polyphonique, Mono, Legato | Detune unisson | sans effet | Il faut des voix empilées. Mets Voix sur Unisson. |
| Horloge MIDI = USB, Prise MIDI (TRS) | Tempo | suit | Le FM-1 suit le tempo d’un autre appareil. |
| Texture = Coupé | Texture Volume, Texture Tone, Texture Mouvement, Texture Rate, Texture quand, Texture Duck | sans effet | Aucun fond n’est choisi. Prends-en un dans Source. |
| Générateur batterie = Coupé, Euclidien | Carte, de côté, Carte, de haut en bas | sans effet | La carte ne sert que si Mode est sur Carte de grooves. |
| Générateur batterie = Coupé, Carte de grooves | Rotation | sans effet | Ne sert qu’avec Mode sur Euclidien. |
| Générateur batterie = Coupé | Chaos, Densité Kick, Densité Snare, Densité Hats | sans effet | Le générateur est coupé. Choisis Carte de grooves ou Euclidien dans Mode. |
| Générateur = Coupé | Dérive | sans effet | Le générateur est coupé. Mets Générateur sur Actif. |
| moteur ACID | Env vers Filtre, Env vers Forme, LFO vers Filtre, LFO vers Forme | sans effet | Le moteur Acid ignore ce réglage. |
| moteur ELEMENTS | Env vers Forme, LFO vers Forme | partiel | Sur Elements, ce réglage n’agit qu’avec le modèle Voix inquiétante. |
| moteur ACID | Attribution de voix, Detune unisson | sans effet | Le moteur Acid n’a qu’une voix. |
| moteur BATTERIE | Volume, Attack, Decay, Sustain, Release, Env vers Filtre, Env vers Pitch, Env vers Forme, Trim du son, LFO Rate, LFO Waveform, LFO Phase, LFO Fade-in, LFO vers Pitch, LFO vers Filtre, LFO vers Forme, LFO vers Volume, Arpège, Arpège Rate, Arpège Octaves, Arpège Gate, Arpège Swing, Arpège Probabilité, Arpège Hold, Arpège Ordre, Tonique, Gamme, Calage clavier, Transpose, Gate séquence, Drive, Envoi Chorus, Envoi Delay, Envoi Reverb, Voix, Glide, Mode de Glide, Priorité de note, Attribution de voix, Detune unisson, Accord, Strum, Voice leading, Type filtre ANALOG, Env calée tempo, LFO Sync, LFO Trigger, LFO Polarité | sans effet | La piste de batterie n’utilise pas ce réglage (volume et envois : groupe Batterie). |

## Modules

L'aide au survol des titres et des boutons (« i » : repère affiché à l'écran).

### Vélocité (`pas-velocite`)

- À quoi ça sert : La force de la note, de 1 à 127. Plus elle est haute, plus la note sonne fort.
- Pour essayer : Mets 40 sur une note sur deux : la ligne se met à respirer.

### Niveau (`pas-niveau`)

- À quoi ça sert : La force du pas en quatre crans. Ghost est une note fantôme, à peine audible, puis Doux, Normal et Fort.
- Pour essayer : Mets en Ghost un coup entre deux autres : il se devine sans prendre la place.

### Répétitions (`pas-repetitions`)

- À quoi ça sert : Rejoue le pas deux, trois ou quatre fois dans sa propre durée.
- Pour essayer : Mets ×2 sur le dernier pas : un petit roulement avant que la boucle reparte.

### Décalage (`pas-decalage`)

- À quoi ça sert : Avance ou retarde le pas, en 64es de pas. En négatif il joue en avance, en positif en retard.
- Pour essayer : Mets +8 sur un pas sur deux : le rythme se met à traîner.

### Condition (`pas-condition`)

- À quoi ça sert : Dit quand le pas joue : toujours, seulement pendant un remplissage, ou jamais pendant un remplissage.
- Pour essayer : Choisis Remplissage seulement, puis sur le FM-1 tiens GLO et la touche 9 : le pas arrive.

### Verrou de paramètre (`pas-verrou`)

- À quoi ça sert : Donne à un réglage du son une autre valeur sur ce pas seulement. Au pas suivant, il revient.
- Pour essayer : Verrouille le filtre plus bas sur un pas : lui seul sonne étouffé.

### Écrire en jouant (`pas-ecrire`)

- À quoi ça sert : Allumé, les notes que tu joues vont dans ce pas, jusqu’à quatre à la fois. Éteint, jouer n’écrit rien.
- Pour essayer : Allume-le et joue trois touches ensemble : le pas devient un accord.

### Accent (`pas-accent`)

- À quoi ça sert : La note joue à fond, plus appuyée que les autres.
- Pour essayer : Accentue le premier pas de chaque temps pour le faire ressortir.

### Glissé (`pas-glisse`)

- À quoi ça sert : La hauteur glisse de cette note vers la suivante, comme sur une basse acid.
- Pour essayer : Allume-le entre deux notes éloignées : on entend la glissade.

### Liaison (`pas-liaison`)

- À quoi ça sert : Le pas prolonge la note d’avant au lieu d’en jouer une.
- Pour essayer : Mets une liaison après une note : elle dure deux pas.

### Enveloppe (`enveloppe`)

- À quoi ça sert : Dessine la vie de chaque note : comment elle arrive, comment elle tient, comment elle s’éteint.
- Pour essayer : Monte Attack et joue une note : elle ne claque plus, elle arrive en douceur.
- Attention : Avec les sons Acid et Elements, Decay ne s’entend pas tant que Sustain est à fond. Baisse d’abord Sustain.
- Sur la machine : bouton ENV, pages ENV et ENV DEST

### LFO (`lfo`)

- À quoi ça sert : Un va-et-vient automatique. Il fait bouger tout seul la hauteur, le filtre, la forme ou le volume du son.
- Pour essayer : Monte Vers Pitch et tiens une note : elle se met à vibrer. Rate règle la vitesse.
- Sur la machine : bouton LFO, pages LFO, LFO 2 et LFO DEST

### Voix (`voix`, « i »)

- À quoi ça sert : Choisit si la piste joue plusieurs notes à la fois ou une seule, et comment elle passe de l’une à l’autre.
- Pour essayer : Mets Voix sur Mono, monte Glide et joue deux notes : la hauteur glisse entre elles.
- Attention : En Legato, si tu joues une note avant de lâcher la précédente, le son peut s’éteindre. Passe sur Mono.
- Sur la machine : bouton EDIT, pages VOICE et VOICE 2

### Arpège (`arpege`)

- À quoi ça sert : Tu tiens plusieurs notes, la machine les joue une par une, en boucle et au tempo.
- Pour essayer : Mets Mode sur Montant et tiens trois touches : elles s’enchaînent de la plus grave à la plus aiguë.
- Attention : L’arpège ne joue que les notes que tu tiens. Celles de la séquence restent comme elles sont.
- Sur la machine : bouton ARP, pages ARP et ARP 2

### Touches et gamme (`gamme`)

- À quoi ça sert : Ce que jouent les touches du FM-1. Avec Accord, une seule touche joue un accord entier de la gamme.
- Pour essayer : Mets Accord sur Accord de 3 notes et joue une touche blanche. Sur Coupé, une touche rejoue une seule note.
- Attention : Avec Accord, une touche noire seule reste muette. Sans effet sur un clavier MIDI.
- Sur la machine : bouton SEL, pages SEL et SEL 2

### Slicer (`slicer`, « i »)

- À quoi ça sert : Hache le son en rythme. Un motif de 16 pas décide quand on l’entend et quand il se coupe.
- Pour essayer : Tiens une note. Survole un numéro pour voir son motif, clique-le pour l’entendre.
- Attention : Cliquer un motif rallume le Slicer. Pour l’arrêter, mets Mode sur Coupé.
- Sur la machine : bouton FX, page SLICER

### Insert (`insert`)

- À quoi ça sert : Ajoute un effet à cette piste seulement. Les trois réglages sous Effet changent avec l’effet choisi.
- Pour essayer : Mets Effet sur Saturation douce, joue, puis monte Drive : le son se salit.
- Sur la machine : bouton FX, pages INSERT et INSERT 2

### Générateur (`generateur`, « i »)

- À quoi ça sert : La machine compose à ta place : une basse sur la piste 1, des notes longues sur la 2, une mélodie sur la 3.
- Pour essayer : Mets Générateur sur Actif et lance Lecture. Clique Nouvelle boucle pour en entendre une autre.
- Attention : La boucle prend la place de la séquence de la piste. ⌘Z remet la tienne.
- Sur la machine : bouton SEQ, pages GEN et GEN 2

### Générateur acid (`acid`, « i »)

- À quoi ça sert : Écrit une ligne de basse acid sur la piste choisie, avec des glissades et des accents.
- Pour essayer : Sur le FM-1, appuie sur SEQ jusqu’à la page ACID GEN. Ici, change Seed : une autre ligne s’écrit.
- Attention : Sans la page ACID GEN à l’écran du FM-1, rien ne s’écrit. La ligne remplace ta séquence, ⌘Z remet l’ancienne.
- Sur la machine : bouton SEQ, pages ACID GEN et ACID GEN 2

### Séquence (`sequence`)

- À quoi ça sert : Les notes que la piste rejoue en boucle, une case par pas. Un clic pose ou retire la note, un clic droit ou Maj-clic ouvre ses réglages.
- Pour essayer : Glisse une note de côté pour la déplacer, vers le haut ou le bas pour changer sa hauteur. Tire son bord droit pour l’allonger.
- Attention : Jouer n’écrit rien dans les cases. Pour ça, clic droit sur un pas, puis allume Écrire en jouant.
- Sur la machine : maintiens SEQ, les 16 touches blanches deviennent les pas

### Son HEX (`hex`, « i »)

- À quoi ça sert : Règle un son, choisi sur le FM-1. Au premier réglage, Kit passe sur une copie, Mon kit HEX 1 à 4.
- Pour essayer : Mets Kit sur HEX BOOM. Sur le FM-1, appuie sur EDIT jusqu’à HEX OSC et joue le kick. Monte Decay : il s’allonge.
- Attention : Après quatre copies, l’original ne se règle plus. Choisis-en une dans Kit.
- Sur la machine : piste 4, bouton EDIT, pages HEX OSC et HEX AEG

### Modulation (`modulation`)

- À quoi ça sert : Fait bouger le son choisi pendant qu’il sonne : sa hauteur plonge, ou il devient métallique. Les réglages changent avec le Modèle.
- Pour essayer : Joue le kick sur une page HEX du FM-1. Monte Pitch quantité et rejoue-le : il plonge de plus haut.
- Attention : Sans kit HEX, rien ne change. Choisis HEX BOOM dans Kit.
- Sur la machine : piste 4, bouton EDIT, page HEX MOD

### Transitoire (`transitoire`)

- À quoi ça sert : Le petit choc au tout début du son, comme la baguette qui touche la peau. Crush rend tout le son granuleux.
- Pour essayer : Choisis un Transitoire, monte Volume clic et rejoue le son : son début claque.
- Attention : Sans kit HEX, rien ne change. Choisis HEX BOOM dans Kit.
- Sur la machine : piste 4, bouton EDIT, page HEX CLICK

### Filtre HEX (`filtre-hex`)

- À quoi ça sert : Retire des aigus ou des graves au son choisi sur le FM-1, pour l’étouffer ou l’amincir.
- Pour essayer : Mets Type sur Passe-bas, baisse Cutoff et rejoue le son : il devient sourd.
- Attention : Sans kit HEX, rien ne change. Choisis HEX BOOM dans Kit.
- Sur la machine : piste 4, bouton EDIT, page HEX FILT

### Finition (`finition`)

- À quoi ça sert : Les dernières retouches du son choisi sur le FM-1. Distorsion le durcit, l’autre réglage dépend du Modèle.
- Pour essayer : Monte Distorsion et rejoue le son : il devient plus dur et plus sale.
- Attention : Sans kit HEX, rien ne change. Choisis HEX BOOM dans Kit.
- Sur la machine : piste 4, bouton EDIT, page HEX MORE

### Générateur batterie (`gen-batterie`, « i »)

- À quoi ça sert : Invente le rythme à ta place, sur trois sons seulement : Kick, Snare et Hi-hat fermé. Les autres lignes restent comme tu les as écrites.
- Pour essayer : Mets Mode sur Carte de grooves, lance Lecture, puis glisse d’un point à l’autre.
- Attention : Ces trois lignes sont réécrites à chaque tour. Si tu y poses ou retires une frappe, il se coupe et le rythme reste.
- Sur la machine : Piste 4, bouton SEQ : pages DRUM GEN et DRUM GEN 2

### Séquence de la batterie (`sequence-batterie`)

- À quoi ça sert : La grille du rythme : une ligne par son, une case par pas. Clique pour poser ou retirer une frappe, glisse sur des cases vides pour en poser plusieurs.
- Pour essayer : Glisse une frappe pour la déplacer. Clic droit pour changer sa force, Option-clic pour la répéter.
- Attention : Maj-clic ouvre les réglages du pas. Ils changent ses 16 sons à la fois, pas seulement celui que tu as cliqué.
- Sur la machine : piste 4, maintiens SEQ, les 16 touches blanches deviennent les pas

### Séquenceur en direct (`sequenceur`)

- À quoi ça sert : Les quatre pistes d’un coup, à corriger pendant qu’elles jouent. Il remplace la moitié basse de l’écran, sans rien changer dessous.
- Pour essayer : Clique pour poser une note, glisse-la pour la déplacer (avec Option : la copier), tire son bord droit pour l’allonger. Ou enregistre une piste au clavier MIDI : chaque note tombe sur le pas le plus proche.
- Attention : Enregistrer demande la Synchro et une lecture lancée depuis l’appli. Échap referme la vue.
- Sur la machine : REC sur le FM-1 enregistre aussi ce que tu joues ici.

### Pads de batterie (`pads`)

- À quoi ça sert : Les 16 sons de la batterie, à jouer à la souris ou avec la touche du Mac écrite sur chaque pad.
- Pour essayer : Clique en bas d’un pad pour frapper fort, en haut pour frapper doucement.
- Attention : Dans cette vue, les touches du Mac ne jouent plus de notes. Espace lance ou arrête la lecture.
- Sur la machine : piste 4, les 27 touches

### Delay (`delay`)

- À quoi ça sert : Des échos calés sur le tempo. Ils sont réglés ici pour tout le morceau, et chaque piste choisit sa dose.
- Pour essayer : Monte Envoi Delay sur une carte de piste et joue. Puis monte Feedback : l’écho se répète plus longtemps.
- Sur la machine : bouton FX, page DLY

### Reverb et Chorus (`reverb-chorus`)

- À quoi ça sert : La reverb place le son dans une pièce. Le chorus le dédouble et l’élargit.
- Pour essayer : Monte Envoi Reverb sur une carte de piste et joue. Puis monte Reverb Size : la pièce grandit.
- Attention : Rien ne s’entend tant qu’aucune piste n’en demande. Monte Envoi Reverb ou Envoi Chorus sur une carte.
- Sur la machine : bouton FX, page REV/CHO

### Master et tempo (`master`)

- À quoi ça sert : Le tempo, et les effets posés sur tout le morceau. Dust le vieillit, Duck baisse les synthés à chaque grosse caisse.
- Pour essayer : Lance Lecture et tourne Filtre général : à gauche le son s’étouffe, à droite il s’amincit.
- Attention : Duck ne s’entend pas sans grosse caisse. Roll ne sert qu’en tenant ARP et une touche du FM-1.
- Sur la machine : bouton GLO, pages GLOBAL et MASTER

### Cloud (`cloud`)

- À quoi ça sert : Découpe le son en petits grains et les rejoue en nuage, comme une traîne floue.
- Pour essayer : Monte Envoi et joue une note. Puis mets Freeze sur Activé : le nuage se fige et continue.
- Attention : Avec Densité au milieu, aucun grain ne sort. Tourne ce réglage à gauche ou à droite.
- Sur la machine : bouton FX, pages CLOUD et CLOUD 2

### Texture (`texture`)

- À quoi ça sert : Ajoute un fond sonore sous le morceau, comme un vinyle ou la pluie. Il n’occupe aucune piste.
- Pour essayer : Mets Source sur Pluie et Quand sur Toujours : tu l’entends même à l’arrêt.
- Sur la machine : bouton GLO, pages TEXTURE et TEXTURE 2

### MIDI (`midi`, « i »)

- À quoi ça sert : Relie le FM-1 à tes autres appareils : quel canal MIDI joue quelle piste, et qui donne le tempo.
- Pour essayer : Mets Plage de Bend à 12 et pousse la molette de pitch de ton clavier : la note monte d’une octave.
- Attention : L’appli règle elle-même Horloge et MIDI In. Si tu y touches, la synchro ou ton clavier peuvent s’arrêter.
- Sur la machine : bouton GLO, pages MIDI, MIDI 2 et MIDI 3

### Suite d’accords (`harmonie`, « i »)

- À quoi ça sert : La suite d’accords que suivent les boucles du générateur. Ceux de tes touches se règlent dans Touches et gamme.
- Pour essayer : Mets Générateur sur Actif et lance Lecture. Change Progression : la boucle suit d’autres accords.
- Attention : Tonique générale et Gamme générale changent aussi les trois synthés.
- Sur la machine : bouton SEQ, page HARMONY

### Tonalité du morceau (`tonalite`, « i »)

- À quoi ça sert : La note de base et la gamme des trois synthés. Le petit piano allume les notes qui tombent juste.
- Pour essayer : Choisis Mineur et la note La, puis joue les touches marquées sur le clavier du bas.
- Attention : Tes notes déjà écrites ne bougent pas, sauf celles du générateur. Pour les déplacer, clique Transposer aussi mes séquences.
- Sur la machine : maintiens SEL et appuie sur une touche, elle devient la note de base

### Importer (`importer`)

- À quoi ça sert : Ajoute à la liste un fichier de sauvegarde ou de son. Rien ne change encore sur le FM-1.
- Pour essayer : Glisse un fichier sur la fenêtre, ou clique Importer un fichier….

### Exporter (`exporter`)

- À quoi ça sert : Crée un fichier avec l’état actuel du FM-1, ou avec le son de la piste choisie. Tu décides où le ranger sur le Mac.
- Pour essayer : Clique Exporter tout…, puis choisis un dossier.

### Random (`random`)

- À quoi ça sert : Fabrique un son au hasard pour cette piste, avec le moteur choisi. L’appli le joue d’abord sans que tu l’entendes, et ne garde qu’un son juste, assez fort et sans saturation.
- Pour essayer : Lance la séquence, puis clique plusieurs fois. ⌘Z remet le son d’avant.
- Attention : Seul le son change : ni le volume, ni les effets, ni la gamme, ni la séquence.

### Random (`random-batterie`)

- À quoi ça sert : Choisit un autre kit de batterie au hasard. ⌘Z remet le kit d’avant.
- Attention : Tes propres kits n’y sont pas. La séquence et le volume ne bougent pas.

### Moteur Acid (`moteur-acid`)

- À quoi ça sert : Une basse façon TB-303, la petite machine des morceaux acid. Elle couine et glisse d’une note à l’autre.
- Pour essayer : Monte Resonance, puis tourne Cutoff en jouant : ça couine.
- Attention : Une seule note à la fois. Si le son s’éteint quand tu enchaînes les notes, mets Voix sur Mono.
- Sur la machine : bouton EDIT, pages 303 et MORE

### Moteur Juno (`moteur-juno`)

- À quoi ça sert : Un synthé au son chaud, façon Juno-106. Il fait des nappes, des cuivres, des basses, des solos et des orgues.
- Pour essayer : Passe Chorus Juno de Coupé à Chorus I : le son s’élargit.
- Sur la machine : bouton EDIT, pages DCO et VCF

### Moteur Elements (`moteur-elements`)

- À quoi ça sert : Imite un objet qu’on frappe, pince, frotte ou souffle : cloches, lames, archet, flûte, nappes sombres.
- Pour essayer : Mets Modèle sur Archet et tiens une note : elle chante tant que tu appuies.
- Attention : Archet, Souffle et Voix inquiétante (Ominous) ne jouent qu’une note à la fois. Pour un accord, prends Pincé.
- Sur la machine : bouton EDIT, pages BODY et EXCT

### Moteur Plaits (`moteur-plaits`)

- À quoi ça sert : Le moteur à tout faire. Ses 24 modèles donnent des basses, des nappes, des cordes, des cloches ou des percussions.
- Pour essayer : Change Modèle, puis tourne Harmonics, Timbre et Morph en jouant. Leur effet dépend du modèle.
- Sur la machine : bouton EDIT, pages TONE et MOD

### Moteur Batterie (`moteur-batterie`)

- À quoi ça sert : La boîte à rythmes : 16 sons, un par pad. Un kit les change tous d’un coup, et ceux des kits HEX se règlent un par un.
- Pour essayer : Change de Kit pendant la lecture : le rythme reste, les sons changent.
- Sur la machine : potard PRESETS, piste 4 choisie

### Où sort le son (`son`)

- À quoi ça sert : Par le Mac, ou seulement par le casque branché au FM-1. Dans les deux cas, tout se règle d’ici.
- Pour essayer : Branche ton casque sur le FM-1, clique Casque FM-1, puis monte MASTER.
- Attention : Avec MASTER à zéro sur le FM-1, le Mac se tait aussi. Pour l’éviter, mets USB AUDIO sur FULL dans son menu.
- Sur la machine : maintiens HOME pour ouvrir le menu, section AUDIO, KNOB 2, puis OCT− pour fermer

### Sortie du son (`sortie`)

- À quoi ça sert : Choisit l’appareil qui joue le son du FM-1. « Sortie du Mac » suit le choix fait dans macOS, les autres restent fixes.
- Pour essayer : Choisis ton casque ou tes enceintes dans Sortie du son.

### Écoute (`volume-mac`)

- À quoi ça sert : Le volume du FM-1 sur le Mac, de 0 à 200 %. Il ne change rien dans la machine.
- Pour essayer : Si la barre dit Saturé, baisse Écoute. Si elle dit FM-1 à fond, baisse MASTER ou le Volume de la piste.

### Micro (`micro`)

- À quoi ça sert : macOS prend le FM-1 pour un micro. Sans ton autorisation, aucun son n’arrive sur le Mac.
- Pour essayer : Si la barre affiche Micro refusé, clique dessus et autorise l’appli dans les réglages du Mac.
- Attention : Si macOS redemande l’accès, accepte, sinon tu n’entends plus rien.

### Branchements (`branchements`)

- À quoi ça sert : Par où sort le son, et quel clavier MIDI joue sur le FM-1. L’appli choisit toute seule, ce menu sert à changer.
- Pour essayer : Ouvre Branchements et prends un autre appareil dans Sortie du son.

### Clavier MIDI (`clavier-midi`)

- À quoi ça sert : Le clavier branché au Mac. L’appli envoie ses notes au FM-1.
- Pour essayer : Laisse Clavier MIDI sur Automatique : l’appli prend ton MiniLab s’il est branché.
- Attention : Branche-le en USB au Mac. Sur la prise MIDI du FM-1, l’appli ne le voit pas. Ses potards et faders ne servent pas ici.

### Deux câbles (`clavier-direct`)

- À quoi ça sert : Pour un clavier relié au Mac en USB et au FM-1 par la prise MIDI. L’appli ne renvoie plus ses notes, elles ne sonnent qu’une fois.
- Pour essayer : Garde les deux câbles, allume l’interrupteur et joue. Le tempo et Enregistrer marchent toujours.
- Attention : Avec le seul câble USB, éteins-le : ton clavier ne ferait plus aucun son sur le FM-1.

### Synchro (`synchro`, « i »)

- À quoi ça sert : Fait jouer ton clavier MIDI et le FM-1 au même tempo, celui du Mac.
- Pour essayer : Allume Synchro. Sur le MiniLab 3, tiens Shift et Arp une seconde, puis mets Sync sur Ext : son arpège suit.
- Attention : Le tempo se change alors dans l’appli. Éteinte, ton clavier garde le tempo du FM-1, mais plus le même départ.
- Sur la machine : bouton GLO, page SYSTEM, réglage SYNC

### Tempo (`tempo`)

- À quoi ça sert : La vitesse du morceau, en battements par minute (BPM).
- Pour essayer : Tape 120 dans la case à côté de BPM, puis Entrée.
- Sur la machine : potard SELECT, sur l’écran d’accueil

### Lecture (`lecture`)

- À quoi ça sert : Lance ou arrête les séquences des quatre pistes ensemble.
- Pour essayer : Pose quelques frappes sur la batterie, puis clique Lecture.
- Attention : Pendant la lecture, tu ne peux ni charger ni ranger une partie. Arrête-la d’abord.
- Sur la machine : bouton PLAY

### Parties A à D (`parties`, « i »)

- À quoi ça sert : Quatre morceaux rangés dans le FM-1. Il les garde même éteint, et sait les jouer l’un après l’autre.
- Pour essayer : Ouvre Morceaux et range ton travail dans une partie vide.
- Attention : Charger une partie remplace ton travail en cours. ⌘Z le remet.

### Morceaux (`morceaux`)

- À quoi ça sert : Tes morceaux gardés sur le Mac, autant que tu veux. Le FM-1, lui, n’en retient que quatre.
- Pour essayer : Garde celui-ci sous un nom, change tout, puis recharge-le.

### Enregistrer le son (`wav`)

- À quoi ça sert : Fait un fichier WAV sur le Mac de ce que sort le FM-1 : en jouant, ou piste par piste.
- Pour essayer : Ouvre WAV, clique Ce que je joue, joue, puis reclique pour arrêter.
- Attention : Ce n’est pas le bouton Enregistrer du séquenceur, qui écrit des notes dans la séquence.

### Page blanche (`page-blanche`)

- À quoi ça sert : Tout repart comme sur un FM-1 neuf : sons de départ, aucune note, 90 BPM.
- Pour essayer : Garde d’abord ton travail dans Morceaux si tu veux le retrouver plus tard.
- Sur la machine : SAVE > TOOLS > NEW

### Annuler et rétablir (`annuler`)

- À quoi ça sert : Revient sur ton dernier geste, ou refait celui que tu viens d’annuler.
- Pour essayer : Tourne un réglage, puis fais ⌘Z : il revient. ⇧⌘Z le refait.
- Attention : Un réglage retouché depuis sur le FM-1 garde sa nouvelle valeur.

### Garder une version (`sauvegarder`)

- À quoi ça sert : Marque un moment auquel revenir, jamais effacé d’office. Le reste se garde déjà tout seul, sur le Mac et dans le FM-1.
- Pour essayer : Clique Garder une version avant de tenter quelque chose de risqué.
- Attention : Avant de débrancher, arrête la lecture et attends quelques secondes. « Gardé à » donne l’heure de la dernière copie.

### Sauvegardes (`sauvegardes`)

- À quoi ça sert : Pour revenir en arrière : les versions que tu as marquées, et les copies que l’appli fait toute seule.
- Pour essayer : Ouvre Sauvegardes et cherche sous Automatiques l’heure à laquelle tu veux revenir.
- Attention : Restaurer remplace le contenu du FM-1. L’appli garde d’abord l’état présent. Arrête la lecture avant.

### Processeur (`processeur`)

- À quoi ça sert : L’effort demandé au FM-1. Près de 100 %, il écourte des notes pour ne pas craquer.
- Pour essayer : Si des sons s’éteignent tout seuls, coupe une piste avec Mute.
- Sur la machine : bouton GLO, page SYSTEM, réglage CPU

### Clavier à l’écran (`clavier`)

- À quoi ça sert : Montre les notes qui sonnent, et sert à jouer la piste choisie. Clique ou glisse sur les touches : plus tu cliques bas, plus c’est fort.
- Pour essayer : Joue aussi avec les touches du Mac. Le bouton Tout le clavier montre plus d’octaves. Le trait jaune marque les 27 touches du FM-1.
- Attention : Les réglages Accord et Calage ne changent rien ici. Joue alors sur les touches du FM-1.
- Sur la machine : les 27 touches, avec OCT− et OCT+ pour changer d’octave

### Écran simulé (`ecran`, « i »)

- À quoi ça sert : Un double du FM-1, qui tourne sur le Mac. Ce que tu y règles part à la vraie machine, et ⌘Z l’annule.
- Pour essayer : Clique un bouton pour ouvrir sa page. Un clic droit le garde enfoncé. Glisse un potard vers le haut ou le bas pour le tourner.
- Attention : Le vrai FM-1 peut afficher une autre page. Sur ce dessin, Enregistrer, Sauvegarde et MASTER ne font rien.

## Sons d'usine

- **ACID** : Tb Acid (BASS), Tb Square (BASS), Tb Dirty (BASS), Tb Deep (BASS), Tb Squelch (BASS), Tb Rubber (BASS)
- **JUNO** : Juno Brass (STAB), Juno String (PAD), Juno Pad (PAD), Juno Bass (BASS), Sub Juno-106 (BASS), Juno Keys (KEYS), Juno Stab (STAB), Juno Lead (LEAD), Juno Sweep (PAD), Juno Organ (ORGN), Juno Hoover (LEAD)
- **ELEMENTS** : Bounce Bar (FX), Marbles (FX), Rattle Bell (PLCK), Picked Bar (PLCK), Pick Chime (PLCK), Bow String (PAD), Bow Glass (PAD), Bow Bass (BASS), Pipe (LEAD), Breathy (LEAD), Blown Bell (LEAD), Ominous (PAD), Dark Drone (PAD)
- **PLAITS** : Fold Lead (LEAD), Fold Bass (BASS), West Pluck (PLCK), Glass Fold (PAD), Buchla Bell (PLCK), Fold Drone (PAD), Super Swarm (LEAD), Swarm Pad (PAD), Gliss Cloud (PAD), Grain Rain (FX), Swarm Bass (BASS), Table Sweep (PAD), Table Bass (BASS), Digi Keys (KEYS), Vox Table (PAD), Table Lead (LEAD), Glass Organ (ORGN), Overtones (PAD), Spectral Pd (PAD), Add Bell (PLCK), String Machine (PAD), Solina Mineur (PAD), Organ Chord (ORGN), House Stab (STAB), Rave 5Th (STAB), Dream 69 (PAD), Virtual Analog Saw Lead (LEAD), Virtual Analog Pulse Pad (PAD), Vcf Bass (BASS), Vcf Sweep (PAD), Phase Distortion Keys (KEYS), Phase Distortion Reso (LEAD), Fm Bell (PLCK), Fm Bass (BASS), Dx Bank A (KEYS), Dx Bank B (KEYS), Dx Bank C (KEYS), Formant Vox (PAD), Grain Buzz (LEAD), Terrain (LEAD), Terrain Pad (PAD), String Machine (Plaits) (PAD), Poly String (PAD), Chip Lead (LEAD), Chip Arp (PLCK), Ks Guitar (PLCK), Ks Harp (PLCK), Modal Bell (PLCK), Modal Wood (PLCK), Noise Sweep (FX), Noise Tone (FX), Speech (FX), Robot Words (FX), Particles (FX), Droplets (FX), Plaits Kick (FX), Plaits Snare (FX), Plaits Hi-Hat (FX)
