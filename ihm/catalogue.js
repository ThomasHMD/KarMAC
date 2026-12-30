// Fichier généré par outils/catalogue.py (textes : outils/textes.json). Ne pas modifier à la main.
// SPDX-License-Identifier: GPL-3.0-only (étiquettes et tables issues du firmware KARMA 3.1.6)

export const META = {
 "firmware": "3.1.6",
 "pCount": 71,
 "gCount": 108,
 "pE0": 63,
 "nEngines": 16,
 "notes": [
  "Les ids ne valent que pour la 3.1.6 : vérifier INFO, P_COUNT et G_COUNT, sinon afficher l’étiquette brute de DESC.",
  "DESC (USB) renvoie toujours l’étiquette de base d’un moteur ; les libellés d’un mode (variantes) ne sont que sur l’écran de la machine.",
  "Formats : table[v] / diviseur ; pourcent = arrondi(v*100/sur) ; pourcent_bipolaire = v*100/sur tronqué vers zéro, signé ; tranches = valeurs[plancher((v-min)*n/(max-min+1))] ; filtre : 0 = coupé, v<0 passe-bas arrondi(-v*100/64) %, v>0 passe-haut arrondi(v*100/63) % ; demi_db = v/2 dB."
 ]
};

export const GROUPES = [
  {"id": "son", "nom": "Son", "portee": "piste", "cles": ["piste.-.LVL", "piste.-.TRIM", "piste.VOICE 2.PAN", "piste.VOICE 2.MUTE"]},
  {"id": "moteur", "nom": "Moteur", "portee": "piste", "cles": ["piste.EDIT 1.WAVE.ACID", "piste.EDIT 1.WAVE.JUNO", "piste.EDIT 1.MODEL.ELEMENTS", "piste.EDIT 1.MODEL.PLAITS", "piste.EDIT 1.KIT.BATTERIE", "piste.EDIT 1.CUT.ACID", "piste.EDIT 1.PW.JUNO", "piste.EDIT 1.STRC.ELEMENTS", "piste.EDIT 1.HARM.PLAITS", "piste.EDIT 1.-.BATTERIE", "piste.EDIT 1.RES.ACID", "piste.EDIT 1.SUB.JUNO", "piste.EDIT 1.BRIT.ELEMENTS", "piste.EDIT 1.TIMB.PLAITS", "piste.EDIT 1.-.BATTERIE#2", "piste.EDIT 1.ENV.ACID", "piste.EDIT 1.NOISE.JUNO", "piste.EDIT 1.DAMP.ELEMENTS", "piste.EDIT 1.MRPH.PLAITS", "piste.EDIT 1.-.BATTERIE#3", "piste.EDIT 2.DEC.ACID", "piste.EDIT 2.CUT.JUNO", "piste.EDIT 2.POS.ELEMENTS", "piste.EDIT 2.ENV.PLAITS", "piste.EDIT 2.-.BATTERIE", "piste.EDIT 2.ACC.ACID", "piste.EDIT 2.RES.JUNO", "piste.EDIT 2.ACC.ELEMENTS", "piste.EDIT 2.SUB.PLAITS", "piste.EDIT 2.-.BATTERIE#5", "piste.EDIT 2.DRV.ACID", "piste.EDIT 2.ENV.JUNO", "piste.EDIT 2.BOW.ELEMENTS", "piste.EDIT 2.-.PLAITS", "piste.EDIT 2.-.BATTERIE#6", "piste.EDIT 2.SLIDE.ACID", "piste.EDIT 2.CHOR.JUNO", "piste.EDIT 2.EXC.ELEMENTS", "piste.EDIT 2.-.PLAITS#7", "piste.EDIT 2.-.BATTERIE#7"]},
  {"id": "enveloppe", "nom": "Enveloppe", "portee": "piste", "cles": ["piste.ENV.ATK", "piste.ENV.DEC", "piste.ENV.SUS", "piste.ENV.REL", "piste.ENV DEST.ESYNC", "piste.ENV DEST.FLT", "piste.ENV DEST.PIT", "piste.ENV DEST.SHP"]},
  {"id": "filtre", "nom": "Filtre", "portee": "piste", "cles": ["piste.FILTER.FILT", "piste.FILTER.TYPE"]},
  {"id": "lfo", "nom": "LFO", "portee": "piste", "cles": ["piste.LFO.RATE", "piste.LFO.WAVE", "piste.LFO.PHS", "piste.LFO.FADE", "piste.LFO 2.SYNC", "piste.LFO 2.TRIG", "piste.LFO 2.POL"]},
  {"id": "lfo-dest", "nom": "LFO vers", "portee": "piste", "cles": ["piste.LFO DEST.PIT", "piste.LFO DEST.FLT", "piste.LFO DEST.SHP", "piste.LFO DEST.AMP"]},
  {"id": "voix", "nom": "Voix", "portee": "piste", "cles": ["piste.VOICE.VCE", "piste.VOICE.GLD", "piste.VOICE.GLMOD", "piste.VOICE.PRIO", "piste.VOICE 2.ALLOC", "piste.VOICE 2.DTUNE"]},
  {"id": "arpege", "nom": "Arpège", "portee": "piste", "cles": ["piste.ARP.MODE", "piste.ARP.RATE", "piste.ARP.OCT", "piste.ARP.GATE", "piste.ARP 2.SWG", "piste.ARP 2.PROB", "piste.ARP 2.HOLD", "piste.ARP 2.ORD"]},
  {"id": "slicer", "nom": "Slicer", "portee": "piste", "cles": ["piste.SLICER.SLCR", "piste.SLICER.PAT", "piste.SLICER.RATE", "piste.SLICER.DEPTH"]},
  {"id": "insert", "nom": "Insert", "portee": "piste", "cles": ["piste.INSERT.INSRT", "piste.INSERT.INS A", "piste.INSERT.INS B", "piste.INSERT.INS C", "piste.INSERT 2.MIX"]},
  {"id": "envois", "nom": "Envois", "portee": "piste", "cles": ["piste.FX.DST", "piste.FX.CHO", "piste.FX.DLY", "piste.FX.REV"]},
  {"id": "gamme", "nom": "Touches et gamme", "portee": "piste", "cles": ["piste.SEL.ROOT", "piste.SEL.SCL", "piste.SEL.QNT", "piste.SEL.CHORD", "piste.SEL 2.TRN", "piste.SEL 2.STRUM", "piste.SEL 2.VLEAD"]},
  {"id": "sequence", "nom": "Séquence", "portee": "piste", "cles": ["piste.PATTERN.LEN", "piste.PATTERN.DIV", "piste.PATTERN.SWG", "piste.PATTERN.GATE"]},
  {"id": "tempo", "nom": "Tempo", "portee": "global", "cles": ["global.GLOBAL.BPM", "global.GLOBAL.SWING", "global.GLOBAL.CLICK", "global.GLOBAL.TUNE"]},
  {"id": "delay", "nom": "Delay", "portee": "global", "cles": ["global.DLY.TIME", "global.DLY.FDBK", "global.DLY.COLR", "global.DLY.MIX"]},
  {"id": "reverb", "nom": "Reverb", "portee": "global", "cles": ["global.REV/CHO.SIZE", "global.REV/CHO.DAMP"]},
  {"id": "chorus", "nom": "Chorus", "portee": "global", "cles": ["global.REV/CHO.CRT", "global.REV/CHO.CDP"]},
  {"id": "cloud", "nom": "Cloud", "portee": "global", "cles": ["global.CLOUD.SEND", "global.CLOUD.POS", "global.CLOUD.SIZE", "global.CLOUD.PITCH", "global.CLOUD 2.DENS", "global.CLOUD 2.TEXT", "global.CLOUD 2.FDBK", "global.CLOUD 2.FRZ"]},
  {"id": "master", "nom": "Master", "portee": "global", "cles": ["global.MASTER.DUST", "global.MASTER.DUCK", "global.MASTER.FILT", "global.MASTER.ROLL"]},
  {"id": "texture", "nom": "Texture", "portee": "global", "cles": ["global.TEXTURE.SRC", "global.TEXTURE.LEVEL", "global.TEXTURE.TONE", "global.TEXTURE.MOVE", "global.TEXTURE 2.RATE", "global.TEXTURE 2.WHEN", "global.TEXTURE 2.DUCK"]},
  {"id": "batterie", "nom": "Batterie", "portee": "global", "cles": ["global.DRUMS.LVL", "global.DRUMS.REV", "global.DRUMS.DLY", "global.HEX OSC.MODEL", "global.HEX OSC.WAVE", "global.HEX OSC.TUNE", "global.HEX OSC.P.SLP", "global.HEX AEG.ATK", "global.HEX AEG.DEC", "global.HEX AEG.SLOPE", "global.HEX AEG.LEVEL", "global.HEX MOD.P.AMT", "global.HEX MOD.P.DEC", "global.HEX MOD.M.PIT", "global.HEX MOD.FM", "global.HEX CLICK.TRANS", "global.HEX CLICK.T.LVL", "global.HEX CLICK.T.PIT", "global.HEX CLICK.CRUSH", "global.HEX FILT.FILT", "global.HEX FILT.CUT", "global.HEX FILT.RES", "global.HEX FILT.DRIVE", "global.HEX MORE.MOD", "global.HEX MORE.DIST"]},
  {"id": "harmonie", "nom": "Suite d’accords", "portee": "global", "cles": ["global.HARMONY.KEY", "global.HARMONY.MODE", "global.HARMONY.PROG", "global.HARMONY.BARS"]},
  {"id": "generateurs", "nom": "Générateurs", "portee": "global", "cles": ["global.GEN.GEN", "global.GEN.DRIFT", "global.GEN.DENS", "global.GEN.RANGE", "global.GEN 2.OCT", "global.GEN 2.ACC", "global.GEN 2.SLIDE", "global.GEN 2.NEW", "global.ACID GEN.DENS", "global.ACID GEN.ACC", "global.ACID GEN.SLIDE", "global.ACID GEN.SEED", "global.ACID GEN 2.SCALE", "global.ACID GEN 2.OCT", "global.ACID GEN 2.ROOT", "global.ACID GEN 2.VARY", "global.DRUM GEN.MODE", "global.DRUM GEN.MAP X", "global.DRUM GEN.MAP Y", "global.DRUM GEN.CHAOS", "global.DRUM GEN 2.KICK", "global.DRUM GEN 2.SNARE", "global.DRUM GEN 2.HATS", "global.DRUM GEN 2.ROT", "global.PLAY.DIR", "global.PLAY.CHANCE", "global.PLAY.JUMP", "global.PLAY.STRIDE"]},
  {"id": "midi", "nom": "MIDI", "portee": "global", "cles": ["global.SYSTEM.SYNC", "global.SYSTEM.IN", "global.SYSTEM.OUT", "global.MIDI.CH1", "global.MIDI.CH2", "global.MIDI.CH3", "global.DRUMS.CH4", "global.MIDI 2.OTHER", "global.MIDI 2.BEND", "global.MIDI 3.KNOBS"]},
  {"id": "systeme", "nom": "Système", "portee": "global", "cles": ["global.SYSTEM.CPU", "global.TOOLS.CLRSQ", "global.TOOLS.INIT", "global.TOOLS.NEW", "global.-.ENG", "global.-.PART", "global.-.LOAD", "global.-.SAVE", "global.-.NAME", "global.-.SET"]},
];

export const PARAMETRES = [
  {"cle": "piste.-.LVL", "portee": "piste", "id": 0, "page": "-", "etiquette": "LVL", "symbole": "P_LEVEL", "nom": "Volume", "nomLong": "Volume de la piste", "aide": "Sert à équilibrer les pistes entre elles. À zéro, la piste ne s’entend plus.", "source": "GUIDE §12", "type": "bouton", "min": 0, "max": 127, "def": 104, "format": {"sorte": "table", "table": "NIVEAU_DB_X10", "diviseur": 10, "unite": "dB", "zero": "Coupé"}, "groupe": "son", "ordre": 0},
  {"cle": "piste.ENV.ATK", "portee": "piste", "id": 1, "page": "ENV", "etiquette": "ATK", "symbole": "P_ATK", "nom": "Attack", "nomLong": "Enveloppe : Attack", "aide": "Le temps que met la note à monter. À zéro elle claque, plus haut elle arrive en douceur.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 10, "format": {"sorte": "table", "table": "TEMPS_MS_X10", "diviseur": 10, "unite": "ms"}, "variantes": [{"si": {"cle": "piste.ENV DEST.ESYNC", "valeurs": [1]}, "etiquette": "ATK", "nom": "Attack", "nomLong": "Enveloppe : Attack (valeur de note)", "aide": "Le temps que met la note à monter. À zéro elle claque, plus haut elle arrive en douceur.", "source": "GUIDE §16 ; params.c ESYNC_NAMES", "type": "liste", "min": 0, "max": 127, "def": 10, "format": {"sorte": "tranches", "n": 25}, "valeurs": [{"v": 0, "brut": "0", "libelle": "Instantané"}, {"v": 6, "brut": "1/64T", "libelle": "Quadruple croche triolet"}, {"v": 11, "brut": "1/64", "libelle": "Quadruple croche"}, {"v": 16, "brut": "1/32T", "libelle": "Triple croche triolet"}, {"v": 21, "brut": "1/64D", "libelle": "Quadruple croche pointée"}, {"v": 26, "brut": "1/32", "libelle": "Triple croche"}, {"v": 31, "brut": "1/16T", "libelle": "Double croche triolet"}, {"v": 36, "brut": "1/32D", "libelle": "Triple croche pointée"}, {"v": 41, "brut": "1/16", "libelle": "Double croche"}, {"v": 47, "brut": "1/8T", "libelle": "Croche triolet"}, {"v": 52, "brut": "1/16D", "libelle": "Double croche pointée"}, {"v": 57, "brut": "1/8", "libelle": "Croche"}, {"v": 62, "brut": "1/4T", "libelle": "Noire triolet"}, {"v": 67, "brut": "1/8D", "libelle": "Croche pointée"}, {"v": 72, "brut": "1/4", "libelle": "Noire"}, {"v": 77, "brut": "1/2T", "libelle": "Blanche triolet"}, {"v": 82, "brut": "1/4D", "libelle": "Noire pointée"}, {"v": 88, "brut": "1/2", "libelle": "Blanche"}, {"v": 93, "brut": "1/1T", "libelle": "Ronde triolet"}, {"v": 98, "brut": "1/2D", "libelle": "Blanche pointée"}, {"v": 103, "brut": "1/1", "libelle": "Ronde"}, {"v": 108, "brut": "1/1D", "libelle": "Ronde pointée"}, {"v": 113, "brut": "2BAR", "libelle": "2 mesures"}, {"v": 118, "brut": "3BAR", "libelle": "3 mesures"}, {"v": 123, "brut": "4BAR", "libelle": "4 mesures"}]}], "groupe": "enveloppe", "ordre": 0},
  {"cle": "piste.ENV.DEC", "portee": "piste", "id": 2, "page": "ENV", "etiquette": "DEC", "symbole": "P_DEC", "nom": "Decay", "nomLong": "Enveloppe : Decay", "aide": "Après son pic, la note redescend jusqu’au niveau de Sustain. Bas, c’est un coup sec. Haut, une descente lente.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 70, "format": {"sorte": "table", "table": "TEMPS_MS_X10", "diviseur": 10, "unite": "ms"}, "variantes": [{"si": {"cle": "piste.ENV DEST.ESYNC", "valeurs": [1]}, "etiquette": "DEC", "nom": "Decay", "nomLong": "Enveloppe : Decay (valeur de note)", "aide": "Après son pic, la note redescend jusqu’au niveau de Sustain. Bas, c’est un coup sec. Haut, une descente lente.", "source": "GUIDE §16 ; params.c ESYNC_NAMES", "type": "liste", "min": 0, "max": 127, "def": 70, "format": {"sorte": "tranches", "n": 25}, "valeurs": [{"v": 0, "brut": "0", "libelle": "Instantané"}, {"v": 6, "brut": "1/64T", "libelle": "Quadruple croche triolet"}, {"v": 11, "brut": "1/64", "libelle": "Quadruple croche"}, {"v": 16, "brut": "1/32T", "libelle": "Triple croche triolet"}, {"v": 21, "brut": "1/64D", "libelle": "Quadruple croche pointée"}, {"v": 26, "brut": "1/32", "libelle": "Triple croche"}, {"v": 31, "brut": "1/16T", "libelle": "Double croche triolet"}, {"v": 36, "brut": "1/32D", "libelle": "Triple croche pointée"}, {"v": 41, "brut": "1/16", "libelle": "Double croche"}, {"v": 47, "brut": "1/8T", "libelle": "Croche triolet"}, {"v": 52, "brut": "1/16D", "libelle": "Double croche pointée"}, {"v": 57, "brut": "1/8", "libelle": "Croche"}, {"v": 62, "brut": "1/4T", "libelle": "Noire triolet"}, {"v": 67, "brut": "1/8D", "libelle": "Croche pointée"}, {"v": 72, "brut": "1/4", "libelle": "Noire"}, {"v": 77, "brut": "1/2T", "libelle": "Blanche triolet"}, {"v": 82, "brut": "1/4D", "libelle": "Noire pointée"}, {"v": 88, "brut": "1/2", "libelle": "Blanche"}, {"v": 93, "brut": "1/1T", "libelle": "Ronde triolet"}, {"v": 98, "brut": "1/2D", "libelle": "Blanche pointée"}, {"v": 103, "brut": "1/1", "libelle": "Ronde"}, {"v": 108, "brut": "1/1D", "libelle": "Ronde pointée"}, {"v": 113, "brut": "2BAR", "libelle": "2 mesures"}, {"v": 118, "brut": "3BAR", "libelle": "3 mesures"}, {"v": 123, "brut": "4BAR", "libelle": "4 mesures"}]}], "groupe": "enveloppe", "ordre": 1},
  {"cle": "piste.ENV.SUS", "portee": "piste", "id": 3, "page": "ENV", "etiquette": "SUS", "symbole": "P_SUS", "nom": "Sustain", "nomLong": "Enveloppe : Sustain", "aide": "Le volume de la note tant que tu gardes la touche enfoncée. À zéro, elle s’éteint toute seule.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 90, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "enveloppe", "ordre": 2},
  {"cle": "piste.ENV.REL", "portee": "piste", "id": 4, "page": "ENV", "etiquette": "REL", "symbole": "P_REL", "nom": "Release", "nomLong": "Enveloppe : Release", "aide": "Ce qui reste du son quand tu lâches la touche. Bas, il s’arrête net. Haut, il traîne.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 60, "format": {"sorte": "table", "table": "TEMPS_MS_X10", "diviseur": 10, "unite": "ms"}, "variantes": [{"si": {"cle": "piste.ENV DEST.ESYNC", "valeurs": [1]}, "etiquette": "REL", "nom": "Release", "nomLong": "Enveloppe : Release (valeur de note)", "aide": "Ce qui reste du son quand tu lâches la touche. Bas, il s’arrête net. Haut, il traîne.", "source": "GUIDE §16 ; params.c ESYNC_NAMES", "type": "liste", "min": 0, "max": 127, "def": 60, "format": {"sorte": "tranches", "n": 25}, "valeurs": [{"v": 0, "brut": "0", "libelle": "Instantané"}, {"v": 6, "brut": "1/64T", "libelle": "Quadruple croche triolet"}, {"v": 11, "brut": "1/64", "libelle": "Quadruple croche"}, {"v": 16, "brut": "1/32T", "libelle": "Triple croche triolet"}, {"v": 21, "brut": "1/64D", "libelle": "Quadruple croche pointée"}, {"v": 26, "brut": "1/32", "libelle": "Triple croche"}, {"v": 31, "brut": "1/16T", "libelle": "Double croche triolet"}, {"v": 36, "brut": "1/32D", "libelle": "Triple croche pointée"}, {"v": 41, "brut": "1/16", "libelle": "Double croche"}, {"v": 47, "brut": "1/8T", "libelle": "Croche triolet"}, {"v": 52, "brut": "1/16D", "libelle": "Double croche pointée"}, {"v": 57, "brut": "1/8", "libelle": "Croche"}, {"v": 62, "brut": "1/4T", "libelle": "Noire triolet"}, {"v": 67, "brut": "1/8D", "libelle": "Croche pointée"}, {"v": 72, "brut": "1/4", "libelle": "Noire"}, {"v": 77, "brut": "1/2T", "libelle": "Blanche triolet"}, {"v": 82, "brut": "1/4D", "libelle": "Noire pointée"}, {"v": 88, "brut": "1/2", "libelle": "Blanche"}, {"v": 93, "brut": "1/1T", "libelle": "Ronde triolet"}, {"v": 98, "brut": "1/2D", "libelle": "Blanche pointée"}, {"v": 103, "brut": "1/1", "libelle": "Ronde"}, {"v": 108, "brut": "1/1D", "libelle": "Ronde pointée"}, {"v": 113, "brut": "2BAR", "libelle": "2 mesures"}, {"v": 118, "brut": "3BAR", "libelle": "3 mesures"}, {"v": 123, "brut": "4BAR", "libelle": "4 mesures"}]}], "groupe": "enveloppe", "ordre": 3},
  {"cle": "piste.ENV DEST.FLT", "portee": "piste", "id": 5, "page": "ENV DEST", "etiquette": "FLT", "symbole": "P_ED_FLT", "nom": "Env vers Filtre", "nomLong": "Enveloppe vers filtre", "aide": "À droite, chaque note s’éclaircit. À gauche, elle s’assombrit. Au milieu, rien ne bouge.", "source": "GUIDE §16", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "pourcent_bipolaire", "sur": 64}, "groupe": "enveloppe", "ordre": 5},
  {"cle": "piste.ENV DEST.PIT", "portee": "piste", "id": 6, "page": "ENV DEST", "etiquette": "PIT", "symbole": "P_ED_PIT", "nom": "Env vers Pitch", "nomLong": "Enveloppe vers hauteur (Pitch)", "aide": "À droite, chaque note part de plus haut et tombe, comme un coup de grosse caisse. À gauche, elle part de plus bas.", "source": "GUIDE §16", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "pourcent_bipolaire", "sur": 64}, "groupe": "enveloppe", "ordre": 6},
  {"cle": "piste.ENV DEST.SHP", "portee": "piste", "id": 7, "page": "ENV DEST", "etiquette": "SHP", "symbole": "P_ED_SHP", "nom": "Env vers Forme", "nomLong": "Enveloppe vers forme du son (Shape)", "aide": "Le timbre se transforme pendant la note. Sur Juno, c’est la largeur de l’onde Impulsion. Sur Plaits, c’est Morph.", "source": "GUIDE §16, §17 ; voice.c m.shape", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "pourcent_bipolaire", "sur": 64}, "groupe": "enveloppe", "ordre": 7},
  {"cle": "piste.-.TRIM", "portee": "piste", "id": 8, "page": "-", "etiquette": "TRIM", "symbole": "P_ED_FX", "nom": "Trim du son", "nomLong": "Compensation de niveau du son (Trim)", "aide": "Met tous les sons à la même force. Chaque son arrive avec sa valeur, n’y touche que s’il est trop fort ou trop faible.", "source": "code: params.c P_ED_FX, fx.c (demi-dB ajoutés au volume)", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "demi_db", "unite": "dB"}, "groupe": "son", "ordre": 1},
  {"cle": "piste.LFO.RATE", "portee": "piste", "id": 9, "page": "LFO", "etiquette": "RATE", "symbole": "P_LRATE", "nom": "LFO Rate", "nomLong": "LFO : vitesse (Rate)", "aide": "La vitesse du va-et-vient. Lent, le son respire. Rapide, il tremble.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 60, "format": {"sorte": "table", "table": "LFO_HZ_X100", "diviseur": 100, "unite": "Hz"}, "groupe": "lfo", "ordre": 0},
  {"cle": "piste.LFO.WAVE", "portee": "piste", "id": 10, "page": "LFO", "etiquette": "WAVE", "symbole": "P_LWAVE", "nom": "LFO Waveform", "nomLong": "LFO : forme d’onde", "aide": "Le dessin du va-et-vient. Sinus monte et descend en douceur, Carrée saute d’un coup, Aléatoire change au hasard.", "source": "GUIDE §16", "type": "liste", "min": 0, "max": 4, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "SIN", "libelle": "Sinus"}, {"v": 1, "brut": "TRI", "libelle": "Triangle"}, {"v": 2, "brut": "SAW", "libelle": "Dent de scie"}, {"v": 3, "brut": "SQR", "libelle": "Carrée"}, {"v": 4, "brut": "S&H", "libelle": "Aléatoire (Sample & Hold)"}], "groupe": "lfo", "ordre": 1},
  {"cle": "piste.LFO.PHS", "portee": "piste", "id": 11, "page": "LFO", "etiquette": "PHS", "symbole": "P_LPHASE", "nom": "LFO Phase", "nomLong": "LFO : phase de départ", "aide": "L’endroit où le va-et-vient démarre quand tu joues après un silence. Il commence alors toujours pareil.", "source": "GUIDE §16 ; voice.c (LTRIG, nouvelle phrase)", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}, "groupe": "lfo", "ordre": 2},
  {"cle": "piste.LFO.FADE", "portee": "piste", "id": 12, "page": "LFO", "etiquette": "FADE", "symbole": "P_LFADE", "nom": "LFO Fade-in", "nomLong": "LFO : entrée progressive (Fade-in)", "aide": "Le va-et-vient arrive petit à petit. Pratique pour un vibrato qui n’entre que sur les notes longues.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "table", "table": "TEMPS_MS_X10", "diviseur": 10, "unite": "ms"}, "groupe": "lfo", "ordre": 3},
  {"cle": "piste.LFO DEST.PIT", "portee": "piste", "id": 13, "page": "LFO DEST", "etiquette": "PIT", "symbole": "P_LD_PIT", "nom": "LFO vers Pitch", "nomLong": "LFO vers hauteur (Pitch)", "aide": "La note vibre, comme un chanteur qui fait un vibrato. À fond, ça devient une sirène.", "source": "GUIDE §16", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "pourcent_bipolaire", "sur": 64}, "groupe": "lfo-dest", "ordre": 0},
  {"cle": "piste.LFO DEST.FLT", "portee": "piste", "id": 14, "page": "LFO DEST", "etiquette": "FLT", "symbole": "P_LD_FLT", "nom": "LFO vers Filtre", "nomLong": "LFO vers filtre", "aide": "Le son s’ouvre et se referme en boucle, comme un wah-wah automatique.", "source": "GUIDE §16", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "pourcent_bipolaire", "sur": 64}, "groupe": "lfo-dest", "ordre": 1},
  {"cle": "piste.LFO DEST.SHP", "portee": "piste", "id": 15, "page": "LFO DEST", "etiquette": "SHP", "symbole": "P_LD_SHP", "nom": "LFO vers Forme", "nomLong": "LFO vers forme du son (Shape)", "aide": "Le timbre va et vient. Sur Juno, c’est la largeur de l’onde Impulsion. Sur Plaits, c’est Morph.", "source": "GUIDE §16, §17 ; voice.c m.shape", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "pourcent_bipolaire", "sur": 64}, "groupe": "lfo-dest", "ordre": 2},
  {"cle": "piste.LFO DEST.AMP", "portee": "piste", "id": 16, "page": "LFO DEST", "etiquette": "AMP", "symbole": "P_LD_AMP", "nom": "LFO vers Volume", "nomLong": "LFO vers volume (tremolo)", "aide": "Le volume monte et descend tout seul. Avec un Rate rapide, le son tremble.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "lfo-dest", "ordre": 3},
  {"cle": "piste.ARP.MODE", "portee": "piste", "id": 17, "page": "ARP", "etiquette": "MODE", "symbole": "P_AMODE", "nom": "Arpège", "nomLong": "Arpège : mode", "aide": "Allume l’arpège et choisit l’ordre des notes que tu tiens : en montant, en descendant, en va-et-vient ou au hasard.", "source": "GUIDE §16", "type": "liste", "min": 0, "max": 5, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "UP", "libelle": "Montant"}, {"v": 2, "brut": "DN", "libelle": "Descendant"}, {"v": 3, "brut": "UPDN", "libelle": "Monte et descend"}, {"v": 4, "brut": "RND", "libelle": "Au hasard"}, {"v": 5, "brut": "ORD", "libelle": "Ordre de jeu"}], "groupe": "arpege", "ordre": 0},
  {"cle": "piste.ARP.RATE", "portee": "piste", "id": 18, "page": "ARP", "etiquette": "RATE", "symbole": "P_ARATE", "nom": "Arpège Rate", "nomLong": "Arpège : vitesse (Rate)", "aide": "Toujours calé sur le tempo. En doubles croches, tu entends quatre notes par temps.", "source": "GUIDE §16", "type": "liste", "min": 0, "max": 5, "def": 2, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "1/4", "libelle": "Noire"}, {"v": 1, "brut": "1/8", "libelle": "Croche"}, {"v": 2, "brut": "1/16", "libelle": "Double croche"}, {"v": 3, "brut": "1/32", "libelle": "Triple croche"}, {"v": 4, "brut": "8T", "libelle": "Croche triolet"}, {"v": 5, "brut": "16T", "libelle": "Double croche triolet"}], "groupe": "arpege", "ordre": 1},
  {"cle": "piste.ARP.OCT", "portee": "piste", "id": 19, "page": "ARP", "etiquette": "OCT", "symbole": "P_AOCT", "nom": "Arpège Octaves", "nomLong": "Arpège : nombre d’octaves", "aide": "Rejoue tes notes de plus en plus haut avant de recommencer, sur une à quatre octaves.", "source": "GUIDE §16", "type": "bouton", "min": 1, "max": 4, "def": 1, "format": {"sorte": "entier", "unite": "octaves"}, "groupe": "arpege", "ordre": 2},
  {"cle": "piste.ARP.GATE", "portee": "piste", "id": 20, "page": "ARP", "etiquette": "GATE", "symbole": "P_AGATE", "nom": "Arpège Gate", "nomLong": "Arpège : durée des notes (Gate)", "aide": "Bas, les notes sont courtes et piquées. Haut, elles sont longues et se touchent.", "source": "GUIDE §16", "type": "bouton", "min": 1, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "arpege", "ordre": 3},
  {"cle": "piste.ARP 2.SWG", "portee": "piste", "id": 21, "page": "ARP 2", "etiquette": "SWG", "symbole": "P_ASWING", "nom": "Arpège Swing", "nomLong": "Arpège : Swing", "aide": "Une note sur deux arrive un peu en retard. À zéro c’est droit, plus haut ça balance.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 100, "def": 0, "format": {"sorte": "entier"}, "groupe": "arpege", "ordre": 4},
  {"cle": "piste.ARP 2.PROB", "portee": "piste", "id": 22, "page": "ARP 2", "etiquette": "PROB", "symbole": "P_APROB", "nom": "Arpège Probabilité", "nomLong": "Arpège : probabilité de chaque note", "aide": "À fond, toutes les notes jouent. Plus bas, certaines sautent au hasard.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 127, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "arpege", "ordre": 5},
  {"cle": "piste.ARP 2.HOLD", "portee": "piste", "id": 23, "page": "ARP 2", "etiquette": "HOLD", "symbole": "P_AHOLD", "nom": "Arpège Hold", "nomLong": "Arpège : maintien (Hold / latch)", "aide": "L’arpège continue quand tu lâches les touches. Tu as les mains libres pour tourner les réglages.", "source": "GUIDE §16", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "ON", "libelle": "Activé"}], "groupe": "arpege", "ordre": 6},
  {"cle": "piste.ARP 2.ORD", "portee": "piste", "id": 24, "page": "ARP 2", "etiquette": "ORD", "symbole": "P_AORDER", "nom": "Arpège Ordre", "nomLong": "Arpège : ordre des notes", "aide": "Range tes notes de la plus grave à la plus aiguë, ou dans l’ordre où tu les as jouées.", "source": "GUIDE §16", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "NOTE", "libelle": "Par hauteur"}, {"v": 1, "brut": "PLAY", "libelle": "Ordre de jeu"}], "groupe": "arpege", "ordre": 7},
  {"cle": "piste.SEL.ROOT", "portee": "piste", "id": 25, "page": "SEL", "etiquette": "ROOT", "symbole": "P_ROOT", "nom": "Tonique", "nomLong": "Gamme : tonique (Root)", "aide": "La note de base de cette piste seule. Pour changer les trois synthés à la fois, prends le bouton de tonalité, en haut.", "source": "GUIDE §11", "type": "liste", "min": 0, "max": 11, "def": 0, "valeurs": [{"v": 0, "brut": "C", "libelle": "Do"}, {"v": 1, "brut": "C#", "libelle": "Do dièse"}, {"v": 2, "brut": "D", "libelle": "Ré"}, {"v": 3, "brut": "D#", "libelle": "Ré dièse"}, {"v": 4, "brut": "E", "libelle": "Mi"}, {"v": 5, "brut": "F", "libelle": "Fa"}, {"v": 6, "brut": "F#", "libelle": "Fa dièse"}, {"v": 7, "brut": "G", "libelle": "Sol"}, {"v": 8, "brut": "G#", "libelle": "Sol dièse"}, {"v": 9, "brut": "A", "libelle": "La"}, {"v": 10, "brut": "A#", "libelle": "La dièse"}, {"v": 11, "brut": "B", "libelle": "Si"}], "format": {"sorte": "note"}, "groupe": "gamme", "ordre": 0},
  {"cle": "piste.SEL.SCL", "portee": "piste", "id": 26, "page": "SEL", "etiquette": "SCL", "symbole": "P_SCALE", "nom": "Gamme", "nomLong": "Gamme de la piste (Scale)", "aide": "La couleur des notes. Majeur sonne clair, mineur plus sombre. Accord et Calage s’en servent.", "source": "GUIDE §11", "type": "liste", "min": 0, "max": 15, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "CHR", "libelle": "Chromatique"}, {"v": 1, "brut": "MAJ", "libelle": "Majeur"}, {"v": 2, "brut": "MIN", "libelle": "Mineur"}, {"v": 3, "brut": "DOR", "libelle": "Dorien"}, {"v": 4, "brut": "MIX", "libelle": "Mixolydien"}, {"v": 5, "brut": "PEN", "libelle": "Pentatonique majeur"}, {"v": 6, "brut": "MPEN", "libelle": "Pentatonique mineur"}, {"v": 7, "brut": "HARM", "libelle": "Mineur harmonique"}, {"v": 8, "brut": "PHRY", "libelle": "Phrygien"}, {"v": 9, "brut": "LYD", "libelle": "Lydien"}, {"v": 10, "brut": "LOC", "libelle": "Locrien"}, {"v": 11, "brut": "MEL", "libelle": "Mineur mélodique"}, {"v": 12, "brut": "BLUES", "libelle": "Blues"}, {"v": 13, "brut": "WHOLE", "libelle": "Par tons"}, {"v": 14, "brut": "DIMHW", "libelle": "Diminuée demi-ton / ton"}, {"v": 15, "brut": "DIMWH", "libelle": "Diminuée ton / demi-ton"}], "groupe": "gamme", "ordre": 1},
  {"cle": "piste.SEL.QNT", "portee": "piste", "id": 27, "page": "SEL", "etiquette": "QNT", "symbole": "P_QUANT", "nom": "Calage clavier", "nomLong": "Calage des touches sur la gamme (Keys)", "aide": "Évite les fausses notes sur le FM-1. Arrondi ramène chaque touche dans la gamme. Touches blanches fait taire les noires.", "source": "GUIDE §6 et §11", "type": "liste", "min": 0, "max": 2, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "SNAP", "libelle": "Arrondi à la gamme"}, {"v": 2, "brut": "WHITE", "libelle": "Touches blanches"}], "groupe": "gamme", "ordre": 2},
  {"cle": "piste.SEL 2.TRN", "portee": "piste", "id": 28, "page": "SEL 2", "etiquette": "TRN", "symbole": "P_TRANS", "nom": "Transpose", "nomLong": "Transposition de la piste", "aide": "Monte ou descend tout ce que joue la piste, demi-ton par demi-ton. Douze demi-tons font une octave.", "source": "GUIDE §11", "type": "bipolaire", "min": -24, "max": 24, "def": 0, "format": {"sorte": "entier", "signe": true, "unite": "demi-tons"}, "groupe": "gamme", "ordre": 4},
  {"cle": "piste.PATTERN.LEN", "portee": "piste", "id": 29, "page": "PATTERN", "etiquette": "LEN", "symbole": "P_SLEN", "nom": "Longueur", "nomLong": "Séquence : longueur en pas", "aide": "Le nombre de pas avant que la boucle recommence. Avec des longueurs différentes, les pistes se décalent à chaque tour.", "source": "GUIDE §10 (polymètres)", "type": "bouton", "min": 1, "max": 64, "def": 16, "format": {"sorte": "entier", "unite": "pas"}, "groupe": "sequence", "ordre": 0},
  {"cle": "piste.PATTERN.DIV", "portee": "piste", "id": 30, "page": "PATTERN", "etiquette": "DIV", "symbole": "P_SDIV", "nom": "Division", "nomLong": "Séquence : durée d’un pas (Division)", "aide": "Avec un pas plus court, la séquence défile plus vite. Le tempo, lui, ne change pas.", "source": "GUIDE §10", "type": "liste", "min": 0, "max": 8, "def": 2, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "1/4", "libelle": "Noire"}, {"v": 1, "brut": "1/8", "libelle": "Croche"}, {"v": 2, "brut": "1/16", "libelle": "Double croche"}, {"v": 3, "brut": "1/32", "libelle": "Triple croche"}, {"v": 4, "brut": "8T", "libelle": "Croche triolet"}, {"v": 5, "brut": "16T", "libelle": "Double croche triolet"}, {"v": 6, "brut": "1/2", "libelle": "Blanche"}, {"v": 7, "brut": "1BAR", "libelle": "1 mesure"}, {"v": 8, "brut": "2BAR", "libelle": "2 mesures"}], "groupe": "sequence", "ordre": 1},
  {"cle": "piste.PATTERN.SWG", "portee": "piste", "id": 31, "page": "PATTERN", "etiquette": "SWG", "symbole": "P_SSWING", "nom": "Swing de piste", "nomLong": "Séquence : Swing de la piste", "aide": "Un pas sur deux arrive en retard, et la piste balance. S’ajoute au Swing général.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 100, "def": 0, "format": {"sorte": "entier"}, "groupe": "sequence", "ordre": 2},
  {"cle": "piste.PATTERN.GATE", "portee": "piste", "id": 32, "page": "PATTERN", "etiquette": "GATE", "symbole": "P_SGATE", "nom": "Gate séquence", "nomLong": "Séquence : durée des notes (Gate)", "aide": "Bas, les notes sont courtes et détachées. Haut, elles sont longues et se touchent.", "source": "GUIDE §16", "type": "bouton", "min": 1, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "sequence", "ordre": 3},
  {"cle": "piste.FX.DST", "portee": "piste", "id": 33, "page": "FX", "etiquette": "DST", "symbole": "P_DIST", "nom": "Drive", "nomLong": "Drive (saturation) de la piste", "aide": "Un peu, le son grossit. Beaucoup, il se salit.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "envois", "ordre": 0},
  {"cle": "piste.FX.CHO", "portee": "piste", "id": 34, "page": "FX", "etiquette": "CHO", "symbole": "P_CHOR", "nom": "Envoi Chorus", "nomLong": "Envoi vers le Chorus", "aide": "Plus tu montes, plus le son de la piste est épais et large.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "envois", "ordre": 1},
  {"cle": "piste.FX.DLY", "portee": "piste", "id": 35, "page": "FX", "etiquette": "DLY", "symbole": "P_DLY", "nom": "Envoi Delay", "nomLong": "Envoi vers le Delay", "aide": "La dose d’écho de cette piste. L’écho lui-même se règle dans Delay.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "envois", "ordre": 2},
  {"cle": "piste.FX.REV", "portee": "piste", "id": 36, "page": "FX", "etiquette": "REV", "symbole": "P_REV", "nom": "Envoi Reverb", "nomLong": "Envoi vers la Reverb", "aide": "Un peu, la piste reste devant. Beaucoup, elle s’éloigne dans une grande pièce.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "envois", "ordre": 3},
  {"cle": "piste.VOICE.VCE", "portee": "piste", "id": 37, "page": "VOICE", "etiquette": "VCE", "symbole": "P_VOICE", "nom": "Voix", "nomLong": "Mode de voix (Voice)", "aide": "Polyphonique joue des accords. Mono et Legato jouent une note à la fois. Unisson empile plusieurs voix sur une seule note.", "source": "GUIDE §16", "type": "liste", "min": 0, "max": 3, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "POLY", "libelle": "Polyphonique"}, {"v": 1, "brut": "MONO", "libelle": "Mono"}, {"v": 2, "brut": "LEG", "libelle": "Legato"}, {"v": 3, "brut": "UNI", "libelle": "Unisson"}], "groupe": "voix", "ordre": 0},
  {"cle": "piste.VOICE.GLD", "portee": "piste", "id": 38, "page": "VOICE", "etiquette": "GLD", "symbole": "P_GLIDE", "nom": "Glide", "nomLong": "Glide (portamento)", "aide": "La hauteur glisse jusqu’à la note suivante au lieu de sauter. Plus haut, la glissade est plus lente.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "table", "table": "TEMPS_MS_X10", "diviseur": 10, "unite": "ms"}, "groupe": "voix", "ordre": 1},
  {"cle": "piste.VOICE 2.PAN", "portee": "piste", "id": 39, "page": "VOICE 2", "etiquette": "PAN", "symbole": "P_PAN", "nom": "Panoramique", "nomLong": "Panoramique gauche / droite (Pan)", "aide": "Place la piste à gauche ou à droite. Écarter les pistes aide à les distinguer.", "source": "GUIDE §12", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "pourcent_bipolaire", "sur": 64}, "groupe": "son", "ordre": 2},
  {"cle": "piste.VOICE 2.MUTE", "portee": "piste", "id": 40, "page": "VOICE 2", "etiquette": "MUTE", "symbole": "P_MUTE", "nom": "Mute", "nomLong": "Mute de la piste", "aide": "La piste se tait, mais sa séquence continue d’avancer. Quand tu la rallumes, elle tombe au bon endroit.", "source": "GUIDE §12", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "ON", "libelle": "Activé"}], "groupe": "son", "ordre": 3},
  {"cle": "piste.VOICE.GLMOD", "portee": "piste", "id": 41, "page": "VOICE", "etiquette": "GLMOD", "symbole": "P_GLMODE", "nom": "Mode de Glide", "nomLong": "Mode de Glide : vitesse ou durée", "aide": "Vitesse constante : un grand écart glisse plus longtemps qu’un petit. Durée constante : toutes les glissades durent autant.", "source": "GUIDE §16 ; voice.c (P_GLMODE)", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "RATE", "libelle": "Vitesse constante"}, {"v": 1, "brut": "TIME", "libelle": "Durée constante"}], "groupe": "voix", "ordre": 2},
  {"cle": "piste.VOICE.PRIO", "portee": "piste", "id": 42, "page": "VOICE", "etiquette": "PRIO", "symbole": "P_PRIO", "nom": "Priorité de note", "nomLong": "Priorité des notes en mode mono", "aide": "Quand tu tiens plusieurs touches, une seule sonne : la dernière jouée, la plus grave ou la plus aiguë.", "source": "GUIDE §16 ; voice.c", "type": "liste", "min": 0, "max": 2, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "LAST", "libelle": "Dernière note"}, {"v": 1, "brut": "LOW", "libelle": "Plus grave"}, {"v": 2, "brut": "HIGH", "libelle": "Plus aiguë"}], "groupe": "voix", "ordre": 3},
  {"cle": "piste.VOICE 2.ALLOC", "portee": "piste", "id": 43, "page": "VOICE 2", "etiquette": "ALLOC", "symbole": "P_ALLOC", "nom": "Attribution de voix", "nomLong": "Attribution des voix (Allocation)", "aide": "Choisit quelle voix libre joue la note suivante : chacune son tour, ou celle qui jouait la hauteur la plus proche.", "source": "voice.c voice_alloc (REUSE : la voix libre à la hauteur la plus proche)", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "ROT", "libelle": "Rotation des voix"}, {"v": 1, "brut": "REUSE", "libelle": "Réutilise la voix"}], "groupe": "voix", "ordre": 4},
  {"cle": "piste.VOICE 2.DTUNE", "portee": "piste", "id": 44, "page": "VOICE 2", "etiquette": "DTUNE", "symbole": "P_DETUNE", "nom": "Detune unisson", "nomLong": "Désaccord de l’unisson (Detune)", "aide": "Les voix empilées ne sont plus tout à fait à la même hauteur. Le son s’élargit et se met à flotter.", "source": "GUIDE §16 ; voice.c", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "entier"}, "groupe": "voix", "ordre": 5},
  {"cle": "piste.SLICER.SLCR", "portee": "piste", "id": 45, "page": "SLICER", "etiquette": "SLCR", "symbole": "P_SLCR", "nom": "Slicer", "nomLong": "Slicer : mode", "aide": "Gate coupe le son par moments. Stutter répète un petit bout, comme un bégaiement.", "source": "GUIDE §18", "type": "liste", "min": 0, "max": 2, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "GATE", "libelle": "Gate"}, {"v": 2, "brut": "STUT", "libelle": "Stutter (bégaiement)"}], "groupe": "slicer", "ordre": 0},
  {"cle": "piste.SLICER.PAT", "portee": "piste", "id": 46, "page": "SLICER", "etiquette": "PAT", "symbole": "P_SLPAT", "nom": "Motif du Slicer", "nomLong": "Slicer : motif rythmique", "aide": "Seize rythmes au choix. Le dessin au-dessus montre quand le son passe et quand il se coupe.", "source": "GUIDE §16 ; slicer.c SL_PAT", "type": "bouton", "min": 1, "max": 16, "def": 1, "format": {"sorte": "entier"}, "groupe": "slicer", "ordre": 1},
  {"cle": "piste.SLICER.RATE", "portee": "piste", "id": 47, "page": "SLICER", "etiquette": "RATE", "symbole": "P_SLRATE", "nom": "Rate du Slicer", "nomLong": "Slicer : durée d’un pas (Rate)", "aide": "La vitesse du hachage, calée sur le tempo. Un pas plus court donne un battement plus serré.", "source": "GUIDE §16", "type": "liste", "min": 0, "max": 5, "def": 1, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "1/8", "libelle": "Croche"}, {"v": 1, "brut": "1/16", "libelle": "Double croche"}, {"v": 2, "brut": "1/32", "libelle": "Triple croche"}, {"v": 3, "brut": "8T", "libelle": "Croche triolet"}, {"v": 4, "brut": "16T", "libelle": "Double croche triolet"}, {"v": 5, "brut": "32T", "libelle": "Triple croche triolet"}], "groupe": "slicer", "ordre": 2},
  {"cle": "piste.SLICER.DEPTH", "portee": "piste", "id": 48, "page": "SLICER", "etiquette": "DEPTH", "symbole": "P_SLDEPTH", "nom": "Depth du Slicer", "nomLong": "Slicer : profondeur (Depth)", "aide": "En Gate, à fond, le son disparaît dans les trous. En Stutter, plus tu montes, plus la répétition s’entend.", "source": "code: slicer.c P_SLDEPTH", "type": "bouton", "min": 0, "max": 127, "def": 127, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "slicer", "ordre": 3},
  {"cle": "piste.SEL.CHORD", "portee": "piste", "id": 49, "page": "SEL", "etiquette": "CHORD", "symbole": "P_CHORD", "nom": "Accord", "nomLong": "Mode accord (Chord)", "aide": "Chaque touche blanche du FM-1 joue un accord entier de la gamme. Une touche noire tenue en même temps le modifie.", "source": "GUIDE §11 (CHORD+)", "type": "liste", "min": 0, "max": 5, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "TRIAD", "libelle": "Accord de 3 notes"}, {"v": 2, "brut": "7TH", "libelle": "Septième"}, {"v": 3, "brut": "9TH", "libelle": "Neuvième"}, {"v": 4, "brut": "SUS4", "libelle": "Sus4"}, {"v": 5, "brut": "POWER", "libelle": "Power chord (quinte)"}], "groupe": "gamme", "ordre": 3},
  {"cle": "piste.FILTER.FILT", "portee": "piste", "id": 50, "page": "FILTER", "etiquette": "FILT", "symbole": "P_TFLT", "nom": "Filtre de piste", "nomLong": "Filtre de la piste (passe-bas / passe-haut)", "aide": "À gauche, le son perd ses aigus et s’étouffe. À droite, il perd ses graves et s’amincit. Au centre, rien ne change.", "source": "GUIDE §18", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "filtre"}, "groupe": "filtre", "ordre": 0},
  {"cle": "piste.SEL 2.STRUM", "portee": "piste", "id": 51, "page": "SEL 2", "etiquette": "STRUM", "symbole": "P_STRUM", "nom": "Strum", "nomLong": "Strum (accord égrené)", "aide": "Les notes de l’accord partent l’une après l’autre, comme sur une guitare. À droite vers l’aigu, à gauche vers le grave.", "source": "GUIDE §11", "type": "bipolaire", "min": -60, "max": 60, "def": 0, "format": {"sorte": "entier", "unite": "ms par note", "signe": true}, "groupe": "gamme", "ordre": 5},
  {"cle": "piste.SEL 2.VLEAD", "portee": "piste", "id": 52, "page": "SEL 2", "etiquette": "VLEAD", "symbole": "P_VLEAD", "nom": "Voice leading", "nomLong": "Enchaînement doux des accords (Voice leading)", "aide": "Chaque accord est joué au plus près du précédent. La suite coule au lieu de sauter.", "source": "GUIDE §11", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "ON", "libelle": "Activé"}], "groupe": "gamme", "ordre": 6},
  {"cle": "piste.INSERT.INSRT", "portee": "piste", "id": 53, "page": "INSERT", "etiquette": "INSRT", "symbole": "P_ITYPE", "nom": "Insert", "nomLong": "Effet Insert : type", "aide": "Salit le son, l’écrase ou le fait onduler. Coupé, la piste sonne comme sans lui.", "source": "GUIDE §18", "type": "liste", "min": 0, "max": 8, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "SOFT", "libelle": "Saturation douce"}, {"v": 2, "brut": "HARD", "libelle": "Saturation dure"}, {"v": 3, "brut": "FOLD", "libelle": "Wavefolder"}, {"v": 4, "brut": "FUZZ", "libelle": "Fuzz"}, {"v": 5, "brut": "CRUSH", "libelle": "Bitcrusher"}, {"v": 6, "brut": "PHASR", "libelle": "Phaser"}, {"v": 7, "brut": "FLANG", "libelle": "Flanger"}, {"v": 8, "brut": "CHOR", "libelle": "Chorus"}], "groupe": "insert", "ordre": 0},
  {"cle": "piste.INSERT.INS A", "portee": "piste", "id": 54, "page": "INSERT", "etiquette": "INS A", "symbole": "P_IA", "nom": "Insert A", "nomLong": "Insert : réglage A", "aide": "Prend un nom et un rôle dès que tu choisis un effet.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.INSERT.INSRT", "valeurs": [1, 2, 3, 4]}, "etiquette": "DRIVE", "type": "bouton", "nom": "Insert Drive", "nomLong": "Insert (saturation) : Drive", "aide": "Bas, le son chauffe un peu. Haut, il se déchire.", "source": "GUIDE §18", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}}, {"si": {"cle": "piste.INSERT.INSRT", "valeurs": [5]}, "etiquette": "BITS", "type": "liste", "nom": "Résolution (bits)", "nomLong": "Insert (Crush) : résolution en bits", "aide": "Moins il y a de bits, plus le son est grossier et granuleux.", "source": "GUIDE §18", "min": 0, "max": 127, "def": 64, "format": {"sorte": "tranches", "n": 16}, "valeurs": [{"v": 0, "brut": "1", "libelle": "1 bit"}, {"v": 8, "brut": "2", "libelle": "2 bits"}, {"v": 16, "brut": "3", "libelle": "3 bits"}, {"v": 24, "brut": "4", "libelle": "4 bits"}, {"v": 32, "brut": "5", "libelle": "5 bits"}, {"v": 40, "brut": "6", "libelle": "6 bits"}, {"v": 48, "brut": "7", "libelle": "7 bits"}, {"v": 56, "brut": "8", "libelle": "8 bits"}, {"v": 64, "brut": "9", "libelle": "9 bits"}, {"v": 72, "brut": "10", "libelle": "10 bits"}, {"v": 80, "brut": "11", "libelle": "11 bits"}, {"v": 88, "brut": "12", "libelle": "12 bits"}, {"v": 96, "brut": "13", "libelle": "13 bits"}, {"v": 104, "brut": "14", "libelle": "14 bits"}, {"v": 112, "brut": "15", "libelle": "15 bits"}, {"v": 120, "brut": "16", "libelle": "16 bits"}]}, {"si": {"cle": "piste.INSERT.INSRT", "valeurs": [6, 7, 8]}, "etiquette": "RATE", "type": "bouton", "nom": "Insert Rate", "nomLong": "Insert (modulation) : vitesse", "aide": "Lent, l’effet balaie le son en douceur. Rapide, il le fait trembler.", "source": "GUIDE §18", "min": 0, "max": 127, "def": 64, "format": {"sorte": "table", "table": "LFO_HZ_X100", "diviseur": 100, "unite": "Hz"}}], "groupe": "insert", "ordre": 1},
  {"cle": "piste.INSERT.INS B", "portee": "piste", "id": 55, "page": "INSERT", "etiquette": "INS B", "symbole": "P_IB", "nom": "Insert B", "nomLong": "Insert : réglage B", "aide": "Prend un nom et un rôle dès que tu choisis un effet.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 96, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.INSERT.INSRT", "valeurs": [1, 2, 3, 4]}, "etiquette": "TONE", "type": "bouton", "nom": "Insert Tone", "nomLong": "Insert (saturation) : Tone", "aide": "Rend le son saturé plus sourd ou plus brillant.", "source": "GUIDE §18", "min": 0, "max": 127, "def": 96, "format": {"sorte": "table", "table": "COUPURE_HZ", "diviseur": 1, "unite": "Hz"}}, {"si": {"cle": "piste.INSERT.INSRT", "valeurs": [5]}, "etiquette": "RATE", "type": "liste", "nom": "Échantillonnage", "nomLong": "Insert (Crush) : fréquence d’échantillonnage", "aide": "Plus tu descends, plus le son est sombre et grésille, comme dans un vieux jeu vidéo.", "source": "GUIDE §18", "min": 0, "max": 127, "def": 96, "format": {"sorte": "tranches", "n": 16}, "valeurs": [{"v": 0, "brut": "689", "libelle": "689 Hz"}, {"v": 8, "brut": "919", "libelle": "919 Hz"}, {"v": 16, "brut": "1.1k", "libelle": "1,1 kHz"}, {"v": 24, "brut": "1.4k", "libelle": "1,4 kHz"}, {"v": 32, "brut": "1.8k", "libelle": "1,8 kHz"}, {"v": 40, "brut": "2.2k", "libelle": "2,2 kHz"}, {"v": 48, "brut": "2.8k", "libelle": "2,8 kHz"}, {"v": 56, "brut": "3.7k", "libelle": "3,7 kHz"}, {"v": 64, "brut": "4.4k", "libelle": "4,4 kHz"}, {"v": 72, "brut": "5.5k", "libelle": "5,5 kHz"}, {"v": 80, "brut": "7.4k", "libelle": "7,4 kHz"}, {"v": 88, "brut": "8.8k", "libelle": "8,8 kHz"}, {"v": 96, "brut": "11k", "libelle": "11 kHz"}, {"v": 104, "brut": "15k", "libelle": "15 kHz"}, {"v": 112, "brut": "22k", "libelle": "22 kHz"}, {"v": 120, "brut": "44k", "libelle": "44 kHz"}]}, {"si": {"cle": "piste.INSERT.INSRT", "valeurs": [6, 7, 8]}, "etiquette": "DEPTH", "type": "bouton", "nom": "Insert Depth", "nomLong": "Insert (modulation) : profondeur", "aide": "Bas, l’effet est discret. Haut, il s’entend nettement.", "source": "GUIDE §18", "min": 0, "max": 127, "def": 96, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "insert", "ordre": 2},
  {"cle": "piste.INSERT.INS C", "portee": "piste", "id": 56, "page": "INSERT", "etiquette": "INS C", "symbole": "P_IC", "nom": "Insert C", "nomLong": "Insert : réglage C", "aide": "Prend un nom et un rôle dès que tu choisis un effet.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 96, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.INSERT.INSRT", "valeurs": [1, 2, 3, 4]}, "etiquette": "LEVEL", "type": "bouton", "nom": "Insert Volume", "nomLong": "Insert (saturation) : volume de sortie", "aide": "La saturation change le volume. Rattrape-le ici.", "source": "GUIDE §18", "min": 0, "max": 127, "def": 96, "format": {"sorte": "table", "table": "NIVEAU_DB_X10", "diviseur": 10, "unite": "dB", "zero": "Coupé"}}, {"si": {"cle": "piste.INSERT.INSRT", "valeurs": [5]}, "etiquette": "LPF", "type": "bouton", "nom": "Passe-bas Crush", "nomLong": "Insert (Crush) : filtre passe-bas", "aide": "Adoucit les aigus qui grincent une fois le son écrasé.", "source": "GUIDE §18", "min": 0, "max": 127, "def": 96, "format": {"sorte": "table", "table": "COUPURE_HZ", "diviseur": 1, "unite": "Hz"}}, {"si": {"cle": "piste.INSERT.INSRT", "valeurs": [6, 7, 8]}, "etiquette": "FDBK", "type": "bouton", "nom": "Insert Feedback", "nomLong": "Insert (modulation) : réinjection (Feedback)", "aide": "Plus tu montes, plus l’effet résonne et sonne métallique.", "source": "GUIDE §18", "min": 0, "max": 127, "def": 96, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "insert", "ordre": 3},
  {"cle": "piste.INSERT 2.MIX", "portee": "piste", "id": 57, "page": "INSERT 2", "etiquette": "MIX", "symbole": "P_IMIX", "nom": "Insert Mix", "nomLong": "Insert : dosage (Mix)", "aide": "À zéro, tu entends le son d’origine. À fond, seulement le son avec l’effet.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 127, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "insert", "ordre": 4},
  {"cle": "piste.FILTER.TYPE", "portee": "piste", "id": 58, "page": "FILTER", "etiquette": "TYPE", "symbole": "P_FTYPE", "nom": "Type filtre ANALOG", "nomLong": "Type de filtre du moteur ANALOG (supprimé)", "aide": "Ne fait plus rien : le moteur ANALOG n’existe plus dans cette version.", "source": "params.c page FILTER (ANALOG seul) ; engines.c (moteur retiré)", "type": "inutilisé", "min": 0, "max": 2, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "LP", "libelle": "Passe-bas"}, {"v": 1, "brut": "BP", "libelle": "Passe-bande"}, {"v": 2, "brut": "HP", "libelle": "Passe-haut"}], "groupe": "filtre", "ordre": 1},
  {"cle": "piste.ENV DEST.ESYNC", "portee": "piste", "id": 59, "page": "ENV DEST", "etiquette": "ESYNC", "symbole": "P_ESYNC", "nom": "Env calée tempo", "nomLong": "Enveloppe calée sur le tempo (Env Sync)", "aide": "Attack, Decay et Release se règlent alors en durées de note, comme la noire ou la croche. Ils suivent le tempo.", "source": "GUIDE §16", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "ON", "libelle": "Activé"}], "note": "Change le sens des réglages Attack, Decay et Release (voir leurs variantes).", "groupe": "enveloppe", "ordre": 4},
  {"cle": "piste.LFO 2.SYNC", "portee": "piste", "id": 60, "page": "LFO 2", "etiquette": "SYNC", "symbole": "P_LSYNC", "nom": "LFO Sync", "nomLong": "LFO : synchronisation au tempo", "aide": "Cale le va-et-vient sur le tempo, par exemple un aller-retour par mesure. Rate ne sert plus.", "source": "GUIDE §16", "type": "liste", "min": 0, "max": 10, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "4BAR", "libelle": "4 mesures"}, {"v": 2, "brut": "2BAR", "libelle": "2 mesures"}, {"v": 3, "brut": "1BAR", "libelle": "1 mesure"}, {"v": 4, "brut": "1/2", "libelle": "Blanche"}, {"v": 5, "brut": "1/4", "libelle": "Noire"}, {"v": 6, "brut": "1/8", "libelle": "Croche"}, {"v": 7, "brut": "8T", "libelle": "Croche triolet"}, {"v": 8, "brut": "1/16", "libelle": "Double croche"}, {"v": 9, "brut": "16T", "libelle": "Double croche triolet"}, {"v": 10, "brut": "1/32", "libelle": "Triple croche"}], "groupe": "lfo", "ordre": 4},
  {"cle": "piste.LFO 2.TRIG", "portee": "piste", "id": 61, "page": "LFO 2", "etiquette": "TRIG", "symbole": "P_LTRIG", "nom": "LFO Trigger", "nomLong": "LFO : redémarrage", "aide": "À chaque note, le va-et-vient repart du début quand tu joues après un silence. En continu, il tourne sans s’arrêter.", "source": "GUIDE §16 ; voice.c (LTRIG, nouvelle phrase)", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "NOTE", "libelle": "À chaque note"}, {"v": 1, "brut": "FREE", "libelle": "En continu"}], "groupe": "lfo", "ordre": 5},
  {"cle": "piste.LFO 2.POL", "portee": "piste", "id": 62, "page": "LFO 2", "etiquette": "POL", "symbole": "P_LPOL", "nom": "LFO Polarité", "nomLong": "LFO : polarité", "aide": "Bipolaire, le va-et-vient passe au-dessus et en dessous du réglage. Unipolaire, il reste au-dessus.", "source": "GUIDE §16", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "BI", "libelle": "Bipolaire"}, {"v": 1, "brut": "UNI", "libelle": "Unipolaire"}], "groupe": "lfo", "ordre": 6},
  {"cle": "global.GLOBAL.BPM", "portee": "global", "id": 0, "page": "GLOBAL", "etiquette": "BPM", "symbole": "G_BPM", "nom": "Tempo", "nomLong": "Tempo (BPM)", "aide": "La vitesse du morceau. Les échos, l’arpège et le Slicer la suivent.", "source": "GUIDE §12", "type": "bouton", "min": 40, "max": 240, "def": 90, "format": {"sorte": "entier", "unite": "BPM"}, "groupe": "tempo", "ordre": 0},
  {"cle": "global.GLOBAL.SWING", "portee": "global", "id": 1, "page": "GLOBAL", "etiquette": "SWING", "symbole": "G_SWING", "nom": "Swing", "nomLong": "Swing général (toutes les pistes)", "aide": "Un pas sur deux arrive en retard, et tout le morceau balance. À zéro, il est droit.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 100, "def": 0, "format": {"sorte": "entier"}, "groupe": "tempo", "ordre": 1},
  {"cle": "global.GLOBAL.CLICK", "portee": "global", "id": 2, "page": "GLOBAL", "etiquette": "CLICK", "symbole": "G_CLOCK", "nom": "Métronome", "nomLong": "Métronome (Click)", "aide": "Un tic à chaque temps, pour jouer en place. Il ne s’enregistre jamais dans la séquence.", "source": "GUIDE §8, §16", "type": "liste", "min": 0, "max": 2, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "REC", "libelle": "Pendant l’enregistrement"}, {"v": 2, "brut": "ON", "libelle": "Activé"}], "groupe": "tempo", "ordre": 2},
  {"cle": "global.GLOBAL.TUNE", "portee": "global", "id": 3, "page": "GLOBAL", "etiquette": "TUNE", "symbole": "G_TUNE", "nom": "Accord général", "nomLong": "Accord fin général (Tune)", "aide": "Accorde le FM-1 avec un autre instrument. Il monte ou descend d’un quart de ton au plus.", "source": "GUIDE §16", "type": "bipolaire", "min": -50, "max": 50, "def": 0, "format": {"sorte": "entier", "unite": "cents", "signe": true}, "groupe": "tempo", "ordre": 3},
  {"cle": "global.DLY.TIME", "portee": "global", "id": 4, "page": "DLY", "etiquette": "TIME", "symbole": "G_DTIME", "nom": "Delay Time", "nomLong": "Delay : temps entre les échos", "aide": "Toujours calé sur le tempo. Quand le morceau est lent, l’écart entre deux échos ne dépasse pas une seconde et demie.", "source": "GUIDE §16", "type": "liste", "min": 0, "max": 8, "def": 1, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "1/4", "libelle": "Noire"}, {"v": 1, "brut": "1/8", "libelle": "Croche"}, {"v": 2, "brut": "1/16", "libelle": "Double croche"}, {"v": 3, "brut": "1/32", "libelle": "Triple croche"}, {"v": 4, "brut": "8T", "libelle": "Croche triolet"}, {"v": 5, "brut": "16T", "libelle": "Double croche triolet"}, {"v": 6, "brut": "1/8D", "libelle": "Croche pointée"}, {"v": 7, "brut": "1/16D", "libelle": "Double croche pointée"}, {"v": 8, "brut": "1/4D", "libelle": "Noire pointée"}], "groupe": "delay", "ordre": 0},
  {"cle": "global.DLY.FDBK", "portee": "global", "id": 5, "page": "DLY", "etiquette": "FDBK", "symbole": "G_DFDBK", "nom": "Delay Feedback", "nomLong": "Delay : nombre de répétitions (Feedback)", "aide": "Bas, l’écho s’arrête vite. Haut, il se répète longtemps.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 120, "def": 60, "format": {"sorte": "pourcent", "sur": 120}, "groupe": "delay", "ordre": 1},
  {"cle": "global.DLY.COLR", "portee": "global", "id": 6, "page": "DLY", "etiquette": "COLR", "symbole": "G_DCOLOR", "nom": "Delay Color", "nomLong": "Delay : couleur des échos", "aide": "Rend les répétitions plus sourdes ou plus claires.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 70, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "delay", "ordre": 2},
  {"cle": "global.DLY.MIX", "portee": "global", "id": 7, "page": "DLY", "etiquette": "MIX", "symbole": "G_DMIX", "nom": "Delay Mix", "nomLong": "Delay : niveau des échos", "aide": "Le volume des échos pour tout le morceau. À zéro, aucune piste n’a d’écho.", "source": "GUIDE §16 ; fx.c G_DMIX", "type": "bouton", "min": 0, "max": 127, "def": 90, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "delay", "ordre": 3},
  {"cle": "global.REV/CHO.SIZE", "portee": "global", "id": 8, "page": "REV/CHO", "etiquette": "SIZE", "symbole": "G_RSIZE", "nom": "Reverb Size", "nomLong": "Reverb : taille", "aide": "Petite, une chambre. Grande, une église où le son traîne longtemps.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 90, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "reverb", "ordre": 0},
  {"cle": "global.REV/CHO.DAMP", "portee": "global", "id": 9, "page": "REV/CHO", "etiquette": "DAMP", "symbole": "G_RDAMP", "nom": "Reverb Damping", "nomLong": "Reverb : amortissement", "aide": "Bas, la pièce sonne claire. Haut, les aigus s’éteignent vite et elle devient sourde.", "source": "GUIDE §16 ; fx.c G_RDAMP", "type": "bouton", "min": 0, "max": 127, "def": 60, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "reverb", "ordre": 1},
  {"cle": "global.REV/CHO.CRT", "portee": "global", "id": 10, "page": "REV/CHO", "etiquette": "CRT", "symbole": "G_CRATE", "nom": "Chorus Rate", "nomLong": "Chorus : vitesse (Rate)", "aide": "Lent, le son flotte. Rapide, il se met à trembler.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "table", "table": "LFO_HZ_X100", "diviseur": 100, "unite": "Hz"}, "groupe": "chorus", "ordre": 0},
  {"cle": "global.REV/CHO.CDP", "portee": "global", "id": 11, "page": "REV/CHO", "etiquette": "CDP", "symbole": "G_CDEPTH", "nom": "Chorus Depth", "nomLong": "Chorus : profondeur (Depth)", "aide": "Un peu, le son s’élargit. Beaucoup, il ondule nettement.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 60, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "chorus", "ordre": 1},
  {"cle": "global.SYSTEM.OUT", "portee": "global", "id": 12, "page": "SYSTEM", "etiquette": "OUT", "symbole": "G_MIDI", "nom": "MIDI Out", "nomLong": "MIDI : ce qui sort (Out)", "aide": "Ce que le FM-1 envoie à tes autres appareils : seulement les touches que tu joues, ou aussi la séquence et l’arpège.", "source": "GUIDE §21", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "KEYS", "libelle": "Touches seulement"}, {"v": 1, "brut": "SEQ", "libelle": "Touches, séquence et arpège"}], "groupe": "midi", "ordre": 2},
  {"cle": "global.SYSTEM.SYNC", "portee": "global", "id": 13, "page": "SYSTEM", "etiquette": "SYNC", "symbole": "G_SYNC", "nom": "Horloge MIDI", "nomLong": "Source du tempo (Sync)", "aide": "Qui donne le tempo : le FM-1 lui-même, le Mac par l’USB, ou un appareil sur la prise MIDI.", "source": "GUIDE §21", "type": "liste", "min": 0, "max": 2, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "INT", "libelle": "Interne"}, {"v": 1, "brut": "USB", "libelle": "USB"}, {"v": 2, "brut": "TRS", "libelle": "Prise MIDI (TRS)"}], "groupe": "midi", "ordre": 0},
  {"cle": "global.SYSTEM.IN", "portee": "global", "id": 14, "page": "SYSTEM", "etiquette": "IN", "symbole": "G_ROUTE", "nom": "MIDI In", "nomLong": "MIDI : ce qui entre (In)", "aide": "Le canal choisi ici joue la piste sélectionnée. Notes et horloge : chaque canal joue sa piste. Horloge seule : aucune note ne passe.", "source": "GUIDE §21", "type": "liste", "min": 0, "max": 17, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "NOTES", "libelle": "Notes et horloge"}, {"v": 1, "brut": "CLOCK", "libelle": "Horloge seule"}, {"v": 2, "brut": "CH 1", "libelle": "Canal 1"}, {"v": 3, "brut": "CH 2", "libelle": "Canal 2"}, {"v": 4, "brut": "CH 3", "libelle": "Canal 3"}, {"v": 5, "brut": "CH 4", "libelle": "Canal 4"}, {"v": 6, "brut": "CH 5", "libelle": "Canal 5"}, {"v": 7, "brut": "CH 6", "libelle": "Canal 6"}, {"v": 8, "brut": "CH 7", "libelle": "Canal 7"}, {"v": 9, "brut": "CH 8", "libelle": "Canal 8"}, {"v": 10, "brut": "CH 9", "libelle": "Canal 9"}, {"v": 11, "brut": "CH 10", "libelle": "Canal 10"}, {"v": 12, "brut": "CH 11", "libelle": "Canal 11"}, {"v": 13, "brut": "CH 12", "libelle": "Canal 12"}, {"v": 14, "brut": "CH 13", "libelle": "Canal 13"}, {"v": 15, "brut": "CH 14", "libelle": "Canal 14"}, {"v": 16, "brut": "CH 15", "libelle": "Canal 15"}, {"v": 17, "brut": "CH 16", "libelle": "Canal 16"}], "groupe": "midi", "ordre": 1},
  {"cle": "global.SYSTEM.CPU", "portee": "global", "id": 15, "page": "SYSTEM", "etiquette": "CPU", "symbole": "G_INFO", "nom": "Charge CPU", "nomLong": "Charge du processeur (lecture)", "aide": "À lire seulement. Près de 100 %, le FM-1 écourte des notes pour ne pas craquer.", "source": "GUIDE §21", "type": "lecture seule", "min": 0, "max": 0, "def": 0, "format": {"sorte": "lecture"}, "groupe": "systeme", "ordre": 0},
  {"cle": "global.-.PART", "portee": "global", "id": 16, "page": "-", "etiquette": "PART", "symbole": "G_SLOT", "nom": "Section visée", "nomLong": "Section A à D visée par Load / Save", "aide": "Ne fait rien depuis l’ordinateur. La machine n’a plus cette page.", "source": "params.c (3.0.5 : sections sur l’écran SONG)", "type": "inutilisé", "min": 1, "max": 4, "def": 1, "format": {"sorte": "liste"}, "valeurs": [{"v": 1, "brut": "A", "libelle": "La"}, {"v": 2, "brut": "B", "libelle": "Si"}, {"v": 3, "brut": "C", "libelle": "Do"}, {"v": 4, "brut": "D", "libelle": "Ré"}], "groupe": "systeme", "ordre": 5},
  {"cle": "global.-.NAME", "portee": "global", "id": 17, "page": "-", "etiquette": "NAME", "symbole": "G_NAME", "nom": "Name (inutilisé)", "nomLong": "Nom de section (inutilisé)", "aide": "Ne fait rien.", "source": "params.c G_NAME (valeur « -- »)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "--", "libelle": "(rien)"}], "groupe": "systeme", "ordre": 8},
  {"cle": "global.-.LOAD", "portee": "global", "id": 18, "page": "-", "etiquette": "LOAD", "symbole": "G_LOAD", "nom": "Charger section", "nomLong": "Charger la section visée", "aide": "Ne fait rien depuis l’ordinateur. Pour charger une partie, clique A, B, C ou D dans la barre du haut.", "source": "ui_input.c edit_param G_LOAD ; editor.c ED_SET ; composants/barre.js", "type": "action", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "--", "libelle": "(rien)"}, {"v": 1, "brut": "GO", "libelle": "Lancer"}], "effet": "Sur la machine seulement, deux crans : charge la section A à D visée (le travail non enregistré est remplacé). Aucune page ne l’affiche. Écrire la valeur par USB ne déclenche rien.", "groupe": "systeme", "ordre": 6},
  {"cle": "global.-.SAVE", "portee": "global", "id": 19, "page": "-", "etiquette": "SAVE", "symbole": "G_SAVE", "nom": "Enregistrer section", "nomLong": "Enregistrer dans la section visée", "aide": "Ne fait rien depuis l’ordinateur. Pour sauver ta boucle dans A à D, ouvre Chanson dans la barre du haut.", "source": "ui_input.c edit_param G_SAVE ; editor.c ED_SET ; composants/barre.js", "type": "action", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "--", "libelle": "(rien)"}, {"v": 1, "brut": "GO", "libelle": "Lancer"}], "effet": "Sur la machine seulement, deux crans : écrit la boucle dans la section A à D visée. Aucune page ne l’affiche. Écrire la valeur par USB ne déclenche rien.", "groupe": "systeme", "ordre": 7},
  {"cle": "global.-.ENG", "portee": "global", "id": 20, "page": "-", "etiquette": "ENG", "symbole": "G_ENGSEL", "nom": "Moteur", "nomLong": "Moteur de la piste sélectionnée", "aide": "La façon de fabriquer le son. Seule la piste 1 a le choix, entre Acid et Juno.", "source": "GUIDE §17 ; editor.c ED_SET G_ENGSEL ; engines.c eng_allowed", "type": "liste", "min": 0, "max": 15, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 12, "brut": "PLAITS", "libelle": "Plaits", "piste": 2}, {"v": 13, "brut": "ELEMENTS", "libelle": "Elements", "piste": 1}, {"v": 14, "brut": "ACID", "libelle": "Acid", "piste": 0}, {"v": 15, "brut": "JUNO", "libelle": "Juno", "piste": 0}], "porteeReelle": "piste", "groupe": "systeme", "ordre": 4},
  {"cle": "global.-.SET", "portee": "global", "id": 21, "page": "-", "etiquette": "SET", "symbole": "G_ENGGO", "nom": "Set moteur (inutilisé)", "nomLong": "Validation du moteur (inutilisé)", "aide": "Ne fait rien : le moteur change dès que tu le choisis.", "source": "params.c G_ENGGO (aucune lecture dans le code)", "type": "inutilisé", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "--", "libelle": "(rien)"}, {"v": 1, "brut": "GO", "libelle": "Lancer"}], "groupe": "systeme", "ordre": 9},
  {"cle": "global.TOOLS.CLRSQ", "portee": "global", "id": 22, "page": "TOOLS", "etiquette": "CLRSQ", "symbole": "G_CLRSEQ", "nom": "Effacer la séquence", "nomLong": "Effacer la séquence de la piste (Clear Sequence)", "aide": "Vide la séquence de la piste choisie. Le son de la piste ne change pas.", "source": "GUIDE §13 ; ui_input.c", "type": "action", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "--", "libelle": "(rien)"}, {"v": 1, "brut": "GO", "libelle": "Lancer"}], "effet": "Sur la machine, deux crans : efface le motif de la piste sélectionnée (annulable). Écrire la valeur par USB ne déclenche rien.", "porteeReelle": "piste", "groupe": "systeme", "ordre": 1},
  {"cle": "global.TOOLS.INIT", "portee": "global", "id": 23, "page": "TOOLS", "etiquette": "INIT", "symbole": "G_INITSND", "nom": "Réinitialiser le son", "nomLong": "Réinitialiser le son (Init)", "aide": "Remet la piste sur le premier son de son moteur, avec ses réglages d’usine.", "source": "GUIDE §13 ; ui_input.c", "type": "action", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "--", "libelle": "(rien)"}, {"v": 1, "brut": "GO", "libelle": "Lancer"}], "effet": "Sur la machine, deux crans : moteur par défaut et premier son sur la piste sélectionnée. Écrire la valeur par USB ne déclenche rien.", "porteeReelle": "piste", "groupe": "systeme", "ordre": 2},
  {"cle": "global.DRUMS.CH4", "portee": "global", "id": 24, "page": "DRUMS", "etiquette": "CH4", "symbole": "G_DRCH", "nom": "Canal MIDI batterie", "nomLong": "Canal MIDI de la batterie", "aide": "Le canal sur lequel la batterie reçoit et envoie ses notes. Coupé, elle n’en reçoit ni n’en envoie.", "source": "GUIDE §21", "type": "liste", "min": 0, "max": 16, "def": 10, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "1", "libelle": "1"}, {"v": 2, "brut": "2", "libelle": "2"}, {"v": 3, "brut": "3", "libelle": "3"}, {"v": 4, "brut": "4", "libelle": "4"}, {"v": 5, "brut": "5", "libelle": "5"}, {"v": 6, "brut": "6", "libelle": "6"}, {"v": 7, "brut": "7", "libelle": "7"}, {"v": 8, "brut": "8", "libelle": "8"}, {"v": 9, "brut": "9", "libelle": "9"}, {"v": 10, "brut": "10", "libelle": "10"}, {"v": 11, "brut": "11", "libelle": "11"}, {"v": 12, "brut": "12", "libelle": "12"}, {"v": 13, "brut": "13", "libelle": "13"}, {"v": 14, "brut": "14", "libelle": "14"}, {"v": 15, "brut": "15", "libelle": "15"}, {"v": 16, "brut": "16", "libelle": "16"}], "groupe": "midi", "ordre": 6},
  {"cle": "global.DRUMS.LVL", "portee": "global", "id": 25, "page": "DRUMS", "etiquette": "LVL", "symbole": "G_DRLVL", "nom": "Volume batterie", "nomLong": "Volume de la batterie", "aide": "Sert à équilibrer la batterie avec les synthés. À zéro, elle ne s’entend plus.", "source": "GUIDE §12", "type": "bouton", "min": 0, "max": 127, "def": 100, "format": {"sorte": "pourcent", "sur": 127, "unite": "%", "tronque": true}, "groupe": "batterie", "ordre": 0},
  {"cle": "global.DRUMS.REV", "portee": "global", "id": 26, "page": "DRUMS", "etiquette": "REV", "symbole": "G_DRREV", "nom": "Reverb batterie", "nomLong": "Envoi de la batterie vers la Reverb", "aide": "Met toute la batterie dans la pièce. S’ajoute à la dose de chaque son, réglée sur le FM-1.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}, "groupe": "batterie", "ordre": 1},
  {"cle": "global.MASTER.DUST", "portee": "global", "id": 27, "page": "MASTER", "etiquette": "DUST", "symbole": "G_DUST", "nom": "Dust", "nomLong": "Dust (vieux sampler et vinyle)", "aide": "Vieillit tout le morceau : moins d’aigus, du grain, du souffle et des craquements.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "master", "ordre": 0},
  {"cle": "global.MASTER.DUCK", "portee": "global", "id": 28, "page": "MASTER", "etiquette": "DUCK", "symbole": "G_DUCK", "nom": "Duck", "nomLong": "Duck (pompage sur la grosse caisse)", "aide": "À chaque grosse caisse, les synthés baissent puis remontent. Le kick ressort mieux.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "master", "ordre": 1},
  {"cle": "global.MASTER.FILT", "portee": "global", "id": 29, "page": "MASTER", "etiquette": "FILT", "symbole": "G_FILT", "nom": "Filtre général", "nomLong": "Filtre DJ sur tout le mix", "aide": "À gauche, tout le morceau s’étouffe. À droite, il perd ses graves. Au centre, rien ne change.", "source": "GUIDE §18", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "filtre"}, "groupe": "master", "ordre": 2},
  {"cle": "global.MASTER.ROLL", "portee": "global", "id": 30, "page": "MASTER", "etiquette": "ROLL", "symbole": "G_ROLL", "nom": "Vitesse de roll", "nomLong": "Répétition de note : vitesse (Roll)", "aide": "Sur le FM-1, tiens ARP et une touche : la note se répète à cette vitesse.", "source": "GUIDE §18", "type": "liste", "min": 0, "max": 4, "def": 1, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "1/8", "libelle": "Croche"}, {"v": 1, "brut": "1/16", "libelle": "Double croche"}, {"v": 2, "brut": "1/32", "libelle": "Triple croche"}, {"v": 3, "brut": "32T", "libelle": "Triple croche triolet"}, {"v": 4, "brut": "1/64", "libelle": "Quadruple croche"}], "groupe": "master", "ordre": 3},
  {"cle": "global.TOOLS.NEW", "portee": "global", "id": 31, "page": "TOOLS", "etiquette": "NEW", "symbole": "G_NEWPRJ", "nom": "Nouveau projet", "nomLong": "Nouveau projet (New Project)", "aide": "Repart de zéro : sons de départ, séquences vides, 90 BPM.", "source": "GUIDE §13 ; ui_input.c", "type": "action", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "--", "libelle": "(rien)"}, {"v": 1, "brut": "GO", "libelle": "Lancer"}], "effet": "Sur la machine, deux crans : les quatre pistes reviennent aux sons de départ, motifs vides, 90 BPM (seul le dernier motif est annulable). Écrire la valeur par USB ne déclenche rien.", "groupe": "systeme", "ordre": 3},
  {"cle": "global.DRUMS.DLY", "portee": "global", "id": 32, "page": "DRUMS", "etiquette": "DLY", "symbole": "G_DRDLY", "nom": "Delay batterie", "nomLong": "Envoi de la batterie vers le Delay", "aide": "Met toute la batterie dans l’écho. S’ajoute à la dose de chaque son, réglée sur le FM-1.", "source": "GUIDE §16", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}, "groupe": "batterie", "ordre": 2},
  {"cle": "global.MIDI.CH1", "portee": "global", "id": 33, "page": "MIDI", "etiquette": "CH1", "symbole": "G_CH1", "nom": "Canal MIDI piste 1", "nomLong": "Canal MIDI de la piste 1", "aide": "Le canal sur lequel cette piste reçoit et envoie ses notes. Coupé, elle n’en reçoit ni n’en envoie.", "source": "GUIDE §21", "type": "liste", "min": 0, "max": 16, "def": 1, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "1", "libelle": "1"}, {"v": 2, "brut": "2", "libelle": "2"}, {"v": 3, "brut": "3", "libelle": "3"}, {"v": 4, "brut": "4", "libelle": "4"}, {"v": 5, "brut": "5", "libelle": "5"}, {"v": 6, "brut": "6", "libelle": "6"}, {"v": 7, "brut": "7", "libelle": "7"}, {"v": 8, "brut": "8", "libelle": "8"}, {"v": 9, "brut": "9", "libelle": "9"}, {"v": 10, "brut": "10", "libelle": "10"}, {"v": 11, "brut": "11", "libelle": "11"}, {"v": 12, "brut": "12", "libelle": "12"}, {"v": 13, "brut": "13", "libelle": "13"}, {"v": 14, "brut": "14", "libelle": "14"}, {"v": 15, "brut": "15", "libelle": "15"}, {"v": 16, "brut": "16", "libelle": "16"}], "groupe": "midi", "ordre": 3},
  {"cle": "global.MIDI.CH2", "portee": "global", "id": 34, "page": "MIDI", "etiquette": "CH2", "symbole": "G_CH2", "nom": "Canal MIDI piste 2", "nomLong": "Canal MIDI de la piste 2", "aide": "Le canal sur lequel cette piste reçoit et envoie ses notes. Coupé, elle n’en reçoit ni n’en envoie.", "source": "GUIDE §21", "type": "liste", "min": 0, "max": 16, "def": 2, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "1", "libelle": "1"}, {"v": 2, "brut": "2", "libelle": "2"}, {"v": 3, "brut": "3", "libelle": "3"}, {"v": 4, "brut": "4", "libelle": "4"}, {"v": 5, "brut": "5", "libelle": "5"}, {"v": 6, "brut": "6", "libelle": "6"}, {"v": 7, "brut": "7", "libelle": "7"}, {"v": 8, "brut": "8", "libelle": "8"}, {"v": 9, "brut": "9", "libelle": "9"}, {"v": 10, "brut": "10", "libelle": "10"}, {"v": 11, "brut": "11", "libelle": "11"}, {"v": 12, "brut": "12", "libelle": "12"}, {"v": 13, "brut": "13", "libelle": "13"}, {"v": 14, "brut": "14", "libelle": "14"}, {"v": 15, "brut": "15", "libelle": "15"}, {"v": 16, "brut": "16", "libelle": "16"}], "groupe": "midi", "ordre": 4},
  {"cle": "global.MIDI.CH3", "portee": "global", "id": 35, "page": "MIDI", "etiquette": "CH3", "symbole": "G_CH3", "nom": "Canal MIDI piste 3", "nomLong": "Canal MIDI de la piste 3", "aide": "Le canal sur lequel cette piste reçoit et envoie ses notes. Coupé, elle n’en reçoit ni n’en envoie.", "source": "GUIDE §21", "type": "liste", "min": 0, "max": 16, "def": 3, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "1", "libelle": "1"}, {"v": 2, "brut": "2", "libelle": "2"}, {"v": 3, "brut": "3", "libelle": "3"}, {"v": 4, "brut": "4", "libelle": "4"}, {"v": 5, "brut": "5", "libelle": "5"}, {"v": 6, "brut": "6", "libelle": "6"}, {"v": 7, "brut": "7", "libelle": "7"}, {"v": 8, "brut": "8", "libelle": "8"}, {"v": 9, "brut": "9", "libelle": "9"}, {"v": 10, "brut": "10", "libelle": "10"}, {"v": 11, "brut": "11", "libelle": "11"}, {"v": 12, "brut": "12", "libelle": "12"}, {"v": 13, "brut": "13", "libelle": "13"}, {"v": 14, "brut": "14", "libelle": "14"}, {"v": 15, "brut": "15", "libelle": "15"}, {"v": 16, "brut": "16", "libelle": "16"}], "groupe": "midi", "ordre": 5},
  {"cle": "global.MIDI 2.OTHER", "portee": "global", "id": 36, "page": "MIDI 2", "etiquette": "OTHER", "symbole": "G_CHOTH", "nom": "Autres canaux MIDI", "nomLong": "Que font les autres canaux MIDI", "aide": "Les canaux qui n’ont pas de piste jouent la piste choisie, ou sont ignorés.", "source": "GUIDE §21", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "SEL", "libelle": "Piste sélectionnée"}, {"v": 1, "brut": "OFF", "libelle": "Ignorés"}], "groupe": "midi", "ordre": 7},
  {"cle": "global.TEXTURE.SRC", "portee": "global", "id": 37, "page": "TEXTURE", "etiquette": "SRC", "symbole": "G_TXSRC", "nom": "Texture", "nomLong": "Texture : source d’ambiance", "aide": "Le bruit de fond qui tourne sous le morceau. Les échantillons utilisateur sont tes propres sons.", "source": "GUIDE §18", "type": "liste", "min": 0, "max": 10, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "VINYL", "libelle": "Vinyle"}, {"v": 2, "brut": "TAPE", "libelle": "Bande"}, {"v": 3, "brut": "RAIN", "libelle": "Pluie"}, {"v": 4, "brut": "WIND", "libelle": "Vent"}, {"v": 5, "brut": "RADIO", "libelle": "Radio"}, {"v": 6, "brut": "ROOM", "libelle": "Pièce"}, {"v": 7, "brut": "USR1", "libelle": "Échantillon utilisateur 1"}, {"v": 8, "brut": "USR2", "libelle": "Échantillon utilisateur 2"}, {"v": 9, "brut": "USR3", "libelle": "Échantillon utilisateur 3"}, {"v": 10, "brut": "USR4", "libelle": "Échantillon utilisateur 4"}], "groupe": "texture", "ordre": 0},
  {"cle": "global.TEXTURE.LEVEL", "portee": "global", "id": 38, "page": "TEXTURE", "etiquette": "LEVEL", "symbole": "G_TXLVL", "nom": "Texture Volume", "nomLong": "Texture : niveau", "aide": "Bas, le fond reste discret. Haut, il passe devant.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "texture", "ordre": 1},
  {"cle": "global.TEXTURE.TONE", "portee": "global", "id": 39, "page": "TEXTURE", "etiquette": "TONE", "symbole": "G_TXTONE", "nom": "Texture Tone", "nomLong": "Texture : couleur (filtre)", "aide": "À gauche, le fond est sourd. À droite, il est mince et aigu. Au centre, il garde sa couleur.", "source": "GUIDE §18", "type": "bipolaire", "min": -64, "max": 63, "def": 0, "format": {"sorte": "filtre"}, "groupe": "texture", "ordre": 2},
  {"cle": "global.TEXTURE.MOVE", "portee": "global", "id": 40, "page": "TEXTURE", "etiquette": "MOVE", "symbole": "G_TXMOVE", "nom": "Texture Mouvement", "nomLong": "Texture : respiration (Move)", "aide": "Le fond monte et descend tout seul, en volume et en clarté. À zéro, il ne bouge pas.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "texture", "ordre": 3},
  {"cle": "global.TEXTURE 2.RATE", "portee": "global", "id": 41, "page": "TEXTURE 2", "etiquette": "RATE", "symbole": "G_TXRATE", "nom": "Texture Rate", "nomLong": "Texture : durée d’une respiration", "aide": "Une respiration dure de une à seize mesures. Monte d’abord Mouvement, sinon rien ne bouge.", "source": "GUIDE §18", "type": "liste", "min": 0, "max": 4, "def": 2, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "1BAR", "libelle": "1 mesure"}, {"v": 1, "brut": "2BAR", "libelle": "2 mesures"}, {"v": 2, "brut": "4BAR", "libelle": "4 mesures"}, {"v": 3, "brut": "8BAR", "libelle": "8 mesures"}, {"v": 4, "brut": "16BAR", "libelle": "16 mesures"}], "groupe": "texture", "ordre": 4},
  {"cle": "global.TEXTURE 2.WHEN", "portee": "global", "id": 42, "page": "TEXTURE 2", "etiquette": "WHEN", "symbole": "G_TXWHEN", "nom": "Texture quand", "nomLong": "Texture : quand elle joue", "aide": "Seulement pendant la lecture, ou tout le temps, même à l’arrêt.", "source": "GUIDE §18", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "PLAY", "libelle": "Pendant la lecture"}, {"v": 1, "brut": "ALWAYS", "libelle": "Toujours"}], "groupe": "texture", "ordre": 5},
  {"cle": "global.TEXTURE 2.DUCK", "portee": "global", "id": 43, "page": "TEXTURE 2", "etiquette": "DUCK", "symbole": "G_TXDUCK", "nom": "Texture Duck", "nomLong": "Texture : pompée par le Duck", "aide": "La grosse caisse fait aussi baisser le fond. Il faut que Duck soit monté dans Master et tempo.", "source": "GUIDE §18 (DUCK de TEXTURE 2 et de MASTER)", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "ON", "libelle": "Activé"}], "groupe": "texture", "ordre": 6},
  {"cle": "global.MIDI 2.BEND", "portee": "global", "id": 44, "page": "MIDI 2", "etiquette": "BEND", "symbole": "G_BEND", "nom": "Plage de Bend", "nomLong": "Plage du Pitch Bend", "aide": "De combien la note monte quand tu pousses la molette de pitch à fond. 12 donne une octave.", "source": "GUIDE §21", "type": "bouton", "min": 1, "max": 12, "def": 2, "format": {"sorte": "entier", "signe": true, "unite": "demi-tons"}, "groupe": "midi", "ordre": 8},
  {"cle": "global.CLOUD.SEND", "portee": "global", "id": 45, "page": "CLOUD", "etiquette": "SEND", "symbole": "G_CLSEND", "nom": "Envoi Cloud", "nomLong": "Envoi de la piste vers Cloud", "aide": "La dose de la piste choisie dans le nuage. En batterie, seulement le son choisi sur le FM-1.", "source": "GUIDE §18 ; cloud.c drum_cloud, drum_lane", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "porteeReelle": "piste ou son de batterie", "groupe": "cloud", "ordre": 0},
  {"cle": "global.CLOUD.POS", "portee": "global", "id": 46, "page": "CLOUD", "etiquette": "POS", "symbole": "G_CLPOS", "nom": "Cloud Position", "nomLong": "Cloud : position des grains", "aide": "Bas, les grains viennent de ce que tu viens de jouer. Haut, ils sont pris jusqu’à une seconde et demie plus tôt.", "source": "GUIDE §18 ; cloud.c", "type": "bouton", "min": 0, "max": 127, "def": 24, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "cloud", "ordre": 1},
  {"cle": "global.CLOUD.SIZE", "portee": "global", "id": 47, "page": "CLOUD", "etiquette": "SIZE", "symbole": "G_CLSIZE", "nom": "Cloud Size", "nomLong": "Cloud : taille des grains", "aide": "Petits, les grains crépitent. Grands, ils se fondent en une nappe floue.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "cloud", "ordre": 2},
  {"cle": "global.CLOUD.PITCH", "portee": "global", "id": 48, "page": "CLOUD", "etiquette": "PITCH", "symbole": "G_CLPIT", "nom": "Cloud Pitch", "nomLong": "Cloud : hauteur des grains", "aide": "Monte ou descend le nuage, de deux octaves au plus. La piste garde sa hauteur.", "source": "GUIDE §18", "type": "bipolaire", "min": -24, "max": 24, "def": 0, "format": {"sorte": "entier", "signe": true, "unite": "demi-tons"}, "groupe": "cloud", "ordre": 3},
  {"cle": "global.CLOUD 2.DENS", "portee": "global", "id": 49, "page": "CLOUD 2", "etiquette": "DENS", "symbole": "G_CLDENS", "nom": "Cloud Densité", "nomLong": "Cloud : densité des grains", "aide": "Au milieu, aucun grain. À gauche, ils tombent régulièrement. À droite, au hasard. Plus tu t’écartes du milieu, plus il y en a.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 104, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "cloud", "ordre": 4},
  {"cle": "global.CLOUD 2.TEXT", "portee": "global", "id": 50, "page": "CLOUD 2", "etiquette": "TEXT", "symbole": "G_CLTEX", "nom": "Cloud Texture", "nomLong": "Cloud : forme des grains", "aide": "Bas, les grains claquent. Haut, leurs bords s’adoucissent et le nuage devient lisse.", "source": "GUIDE §18 ; cloud.c (fenêtre du grain)", "type": "bouton", "min": 0, "max": 127, "def": 90, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "cloud", "ordre": 5},
  {"cle": "global.CLOUD 2.FDBK", "portee": "global", "id": 51, "page": "CLOUD 2", "etiquette": "FDBK", "symbole": "G_CLFB", "nom": "Cloud Feedback", "nomLong": "Cloud : réinjection (Feedback)", "aide": "Le nuage s’enregistre lui-même et s’épaissit.", "source": "GUIDE §18", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "cloud", "ordre": 6},
  {"cle": "global.CLOUD 2.FRZ", "portee": "global", "id": 52, "page": "CLOUD 2", "etiquette": "FRZ", "symbole": "G_CLFRZ", "nom": "Cloud Freeze", "nomLong": "Cloud : gel de l’enregistrement", "aide": "Le nuage continue avec ce qu’il a déjà. Ce que tu joues ensuite n’y entre plus.", "source": "GUIDE §18", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "ON", "libelle": "Activé"}], "groupe": "cloud", "ordre": 7},
  {"cle": "global.ACID GEN.DENS", "portee": "global", "id": 53, "page": "ACID GEN", "etiquette": "DENS", "symbole": "G_AGDENS", "nom": "Acid densité", "nomLong": "Générateur acid : densité", "aide": "Bas, la ligne a beaucoup de trous. Haut, presque chaque pas joue.", "source": "GUIDE §10", "type": "bouton", "min": 0, "max": 127, "def": 89, "format": {"sorte": "pourcent", "sur": 127}, "porteeReelle": "piste", "note": "La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c.", "groupe": "generateurs", "ordre": 8},
  {"cle": "global.ACID GEN.ACC", "portee": "global", "id": 54, "page": "ACID GEN", "etiquette": "ACC", "symbole": "G_AGACC", "nom": "Acid accents", "nomLong": "Générateur acid : accents", "aide": "Le nombre de notes qui ressortent. Elles donnent du relief à la ligne.", "source": "GUIDE §10", "type": "bouton", "min": 0, "max": 127, "def": 51, "format": {"sorte": "pourcent", "sur": 127}, "porteeReelle": "piste", "note": "La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c.", "groupe": "generateurs", "ordre": 9},
  {"cle": "global.ACID GEN.SLIDE", "portee": "global", "id": 55, "page": "ACID GEN", "etiquette": "SLIDE", "symbole": "G_AGSLD", "nom": "Acid slides", "nomLong": "Générateur acid : slides", "aide": "Le nombre de notes qui glissent vers la suivante.", "source": "GUIDE §10", "type": "bouton", "min": 0, "max": 127, "def": 32, "format": {"sorte": "pourcent", "sur": 127}, "porteeReelle": "piste", "note": "La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c.", "groupe": "generateurs", "ordre": 10},
  {"cle": "global.ACID GEN.SEED", "portee": "global", "id": 56, "page": "ACID GEN", "etiquette": "SEED", "symbole": "G_AGSEED", "nom": "Acid Seed", "nomLong": "Générateur acid : graine (Seed)", "aide": "Change-la pour une autre ligne. Reviens au même chiffre, et tu retrouves la même ligne.", "source": "GUIDE §10", "type": "bouton", "min": 0, "max": 999, "def": 0, "format": {"sorte": "entier"}, "porteeReelle": "piste", "note": "La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c.", "groupe": "generateurs", "ordre": 11},
  {"cle": "global.ACID GEN 2.SCALE", "portee": "global", "id": 57, "page": "ACID GEN 2", "etiquette": "SCALE", "symbole": "G_AGSCALE", "nom": "Gamme acid", "nomLong": "Générateur acid : notes permises à la ligne", "aide": "Les couleurs de la ligne : mineur sonne sombre, majeur sonne clair.", "source": "GUIDE §10", "type": "liste", "min": 0, "max": 5, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "MIN", "libelle": "Mineur"}, {"v": 1, "brut": "PHRY", "libelle": "Phrygien"}, {"v": 2, "brut": "HARM", "libelle": "Mineur harmonique"}, {"v": 3, "brut": "MPEN", "libelle": "Pentatonique mineur"}, {"v": 4, "brut": "DOR", "libelle": "Dorien"}, {"v": 5, "brut": "MAJ", "libelle": "Majeur"}], "porteeReelle": "piste", "note": "La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c.", "groupe": "generateurs", "ordre": 12},
  {"cle": "global.ACID GEN 2.OCT", "portee": "global", "id": 58, "page": "ACID GEN 2", "etiquette": "OCT", "symbole": "G_AGOCT", "nom": "Acid octaves", "nomLong": "Générateur acid : octaves", "aide": "À 1, la ligne reste serrée. À 3, elle s’étale sur trois octaves.", "source": "GUIDE §10", "type": "bouton", "min": 1, "max": 3, "def": 2, "format": {"sorte": "entier"}, "porteeReelle": "piste", "note": "La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c.", "groupe": "generateurs", "ordre": 13},
  {"cle": "global.ACID GEN 2.ROOT", "portee": "global", "id": 59, "page": "ACID GEN 2", "etiquette": "ROOT", "symbole": "G_AGROOT", "nom": "Tonique acid", "nomLong": "Générateur acid : note centrale de la ligne", "aide": "La note autour de laquelle tourne la ligne.", "source": "GUIDE §10", "type": "liste", "min": 0, "max": 11, "def": 0, "valeurs": [{"v": 0, "brut": "C", "libelle": "Do"}, {"v": 1, "brut": "C#", "libelle": "Do dièse"}, {"v": 2, "brut": "D", "libelle": "Ré"}, {"v": 3, "brut": "D#", "libelle": "Ré dièse"}, {"v": 4, "brut": "E", "libelle": "Mi"}, {"v": 5, "brut": "F", "libelle": "Fa"}, {"v": 6, "brut": "F#", "libelle": "Fa dièse"}, {"v": 7, "brut": "G", "libelle": "Sol"}, {"v": 8, "brut": "G#", "libelle": "Sol dièse"}, {"v": 9, "brut": "A", "libelle": "La"}, {"v": 10, "brut": "A#", "libelle": "La dièse"}, {"v": 11, "brut": "B", "libelle": "Si"}], "format": {"sorte": "note"}, "porteeReelle": "piste", "note": "La ligne n’est réécrite que si la page ACID GEN est affichée sur la machine (vrai aussi pour un changement par USB). Sinon le réglage est seulement mémorisé. Source : acid_gen.c.", "groupe": "generateurs", "ordre": 14},
  {"cle": "global.ACID GEN 2.VARY", "portee": "global", "id": 60, "page": "ACID GEN 2", "etiquette": "VARY", "symbole": "G_AGMUT", "nom": "Acid varier", "nomLong": "Générateur acid : varier un quart (Vary)", "aide": "Réécrit un quart des pas et garde les autres.", "source": "GUIDE §10 ; acid_gen.c", "type": "action", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "--", "libelle": "(rien)"}, {"v": 1, "brut": "GO", "libelle": "Lancer"}], "effet": "Réécrit un quart des pas de la ligne. N’agit que si la page ACID GEN 2 (ou ACID GEN) est affichée sur la machine, y compris quand la valeur est écrite par USB.", "porteeReelle": "piste", "groupe": "generateurs", "ordre": 15},
  {"cle": "global.HEX OSC.MODEL", "portee": "global", "id": 61, "page": "HEX OSC", "etiquette": "MODEL", "symbole": "G_HXMODEL", "nom": "Modèle HEX", "nomLong": "Batterie HEX : modèle du son", "aide": "Le type de son : tambour, caisse claire, clap, cymbale ou charleston. Certains réglages changent de nom avec lui.", "source": "code: hex_drums.c", "type": "liste", "min": 0, "max": 4, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "DRUM", "libelle": "Tambour"}, {"v": 1, "brut": "SNARE", "libelle": "Caisse claire"}, {"v": 2, "brut": "CLAP", "libelle": "Clap"}, {"v": 3, "brut": "CYM", "libelle": "Cymbale"}, {"v": 4, "brut": "HAT", "libelle": "Charleston"}], "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 3},
  {"cle": "global.HEX OSC.WAVE", "portee": "global", "id": 62, "page": "HEX OSC", "etiquette": "WAVE", "symbole": "G_HXWAVE", "nom": "Onde HEX", "nomLong": "Batterie HEX : forme d’onde", "aide": "La matière de départ. Sinus est rond, Carrée est plus creuse, Bruit est un souffle.", "source": "code: hex_drums.c", "type": "liste", "min": 0, "max": 7, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "SIN", "libelle": "Sinus"}, {"v": 1, "brut": "TRI", "libelle": "Triangle"}, {"v": 2, "brut": "SAW", "libelle": "Dent de scie"}, {"v": 3, "brut": "SQR", "libelle": "Carrée"}, {"v": 4, "brut": "NOIS", "libelle": "Bruit"}, {"v": 5, "brut": "P12", "libelle": "Impulsion 12 %"}, {"v": 6, "brut": "P25", "libelle": "Impulsion 25 %"}, {"v": 7, "brut": "P37", "libelle": "Impulsion 37 %"}], "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 4},
  {"cle": "global.HEX OSC.TUNE", "portee": "global", "id": 63, "page": "HEX OSC", "etiquette": "TUNE", "symbole": "G_HXTUNE", "nom": "Pitch HEX", "nomLong": "Batterie HEX : hauteur (Pitch)", "aide": "Grave pour une grosse caisse, aigu pour une petite percussion.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 36, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 5},
  {"cle": "global.HEX OSC.P.SLP", "portee": "global", "id": 64, "page": "HEX OSC", "etiquette": "P.SLP", "symbole": "G_HXFINE", "nom": "Courbe de Pitch", "nomLong": "Batterie HEX : courbe de la chute de hauteur", "aide": "Sert quand Pitch quantité est monté. À zéro, la hauteur tombe en ligne droite, sinon en courbe.", "source": "code: hex_drums.c", "type": "bipolaire", "min": -64, "max": 62, "def": 0, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "variantes": [{"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [3, 4]}, "etiquette": "FINE", "nom": "Accord fin", "nomLong": "Batterie HEX (cymbales) : accord fin", "aide": "Monte ou descend le son très finement, d’un quart de ton au plus.", "source": "code: hex_drums.c (FINE, ± un demi demi-ton)", "type": "bipolaire", "min": -64, "max": 62, "def": 0, "format": {"sorte": "entier"}}], "groupe": "batterie", "ordre": 6},
  {"cle": "global.HEX AEG.ATK", "portee": "global", "id": 65, "page": "HEX AEG", "etiquette": "ATK", "symbole": "G_HXATK", "nom": "Attack HEX", "nomLong": "Batterie HEX : Attack", "aide": "À zéro, le coup démarre net. Plus haut, il arrive en douceur.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 7},
  {"cle": "global.HEX AEG.DEC", "portee": "global", "id": 66, "page": "HEX AEG", "etiquette": "DEC", "symbole": "G_HXDEC", "nom": "Decay HEX", "nomLong": "Batterie HEX : Decay", "aide": "Bas, un coup sec. Haut, un coup qui traîne.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 30, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 8},
  {"cle": "global.HEX AEG.SLOPE", "portee": "global", "id": 67, "page": "HEX AEG", "etiquette": "SLOPE", "symbole": "G_HXSLOPE", "nom": "Courbe du volume", "nomLong": "Batterie HEX : courbe du volume", "aide": "Bas, le son chute d’un coup puis traîne. Haut, il tient puis tombe.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 9},
  {"cle": "global.HEX AEG.LEVEL", "portee": "global", "id": 68, "page": "HEX AEG", "etiquette": "LEVEL", "symbole": "G_HXLVL", "nom": "Volume du son", "nomLong": "Batterie HEX : volume du son", "aide": "Équilibre ce son avec les autres sons du kit.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 110, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 10},
  {"cle": "global.HEX MOD.P.AMT", "portee": "global", "id": 69, "page": "HEX MOD", "etiquette": "P.AMT", "symbole": "G_HXPAMT", "nom": "Quantité de Pitch", "nomLong": "Batterie HEX : ampleur de la chute de hauteur", "aide": "Le coup part de plus haut et plonge. Un peu lui donne du punch, beaucoup fait un effet laser.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "variantes": [{"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [3, 4]}, "etiquette": "MOD2", "nom": "Niveau modulateur 2", "nomLong": "Batterie HEX (cymbales) : dose de la 2e onde", "aide": "Une des deux ondes qui rendent la cymbale métallique. Plus haut, le son est plus dense.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 60, "format": {"sorte": "entier"}}], "groupe": "batterie", "ordre": 11},
  {"cle": "global.HEX MOD.P.DEC", "portee": "global", "id": 70, "page": "HEX MOD", "etiquette": "P.DEC", "symbole": "G_HXPDEC", "nom": "Decay de Pitch", "nomLong": "Batterie HEX : durée de la chute de hauteur", "aide": "Bas, la chute est brève et le coup claque. Haut, on entend la hauteur descendre.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 30, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "variantes": [{"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [3, 4]}, "etiquette": "PIT2", "nom": "Pitch modulateur 2", "nomLong": "Batterie HEX (cymbales) : hauteur de la 2e onde", "aide": "Change la couleur du métal. Monte d’abord Niveau modulateur 2, sinon rien ne s’entend.", "source": "code: hex_drums.c hex_par", "type": "bouton", "min": 0, "max": 127, "def": 120, "format": {"sorte": "entier"}}], "groupe": "batterie", "ordre": 12},
  {"cle": "global.HEX MOD.M.PIT", "portee": "global", "id": 71, "page": "HEX MOD", "etiquette": "M.PIT", "symbole": "G_HXRATIO", "nom": "Pitch modulant", "nomLong": "Batterie HEX : hauteur de la seconde onde", "aide": "Change la couleur métallique du son. Monte d’abord Quantité FM, sinon rien ne s’entend.", "source": "code: hex_drums.c hex_par (fmratio, fmamt)", "type": "bouton", "min": 0, "max": 127, "def": 48, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "variantes": [{"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [1, 2]}, "etiquette": "N.FRQ", "nom": "Fréquence du bruit", "nomLong": "Batterie HEX (snare, clap) : fréquence du bruit", "aide": "Bas, le bruit grésille dans le grave. Haut, c’est un souffle clair.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 120, "format": {"sorte": "entier"}}, {"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [3, 4]}, "etiquette": "PIT1", "nom": "Pitch modulateur 1", "nomLong": "Batterie HEX (cymbales) : hauteur de la 1re onde", "aide": "Change la couleur du métal. Monte d’abord Niveau modulateur 1, sinon rien ne s’entend.", "source": "code: hex_drums.c hex_par", "type": "bouton", "min": 0, "max": 127, "def": 90, "format": {"sorte": "entier"}}], "groupe": "batterie", "ordre": 13},
  {"cle": "global.HEX MOD.FM", "portee": "global", "id": 72, "page": "HEX MOD", "etiquette": "FM", "symbole": "G_HXFM", "nom": "Quantité de FM", "nomLong": "Batterie HEX : dose de la seconde onde (FM)", "aide": "Mêle une seconde onde au son. Il devient plus riche, puis métallique.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "variantes": [{"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [1, 2]}, "etiquette": "MIX", "nom": "Dose de bruit", "nomLong": "Batterie HEX (snare, clap) : part du bruit", "aide": "Bas, on entend surtout la peau du tambour. Haut, surtout le bruit.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 90, "format": {"sorte": "entier"}}, {"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [3, 4]}, "etiquette": "MOD1", "nom": "Niveau modulateur 1", "nomLong": "Batterie HEX (cymbales) : dose de la 1re onde", "aide": "Une des deux ondes qui rendent la cymbale métallique. Plus haut, le son est plus dense.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 60, "format": {"sorte": "entier"}}], "groupe": "batterie", "ordre": 14},
  {"cle": "global.HEX CLICK.TRANS", "portee": "global", "id": 73, "page": "HEX CLICK", "etiquette": "TRANS", "symbole": "G_HXCLICK", "nom": "Transitoire", "nomLong": "Batterie HEX : début du coup (Transient)", "aide": "Le petit choc ajouté au début : un clic, ou un bout de kick, de tom ou de caisse claire.", "source": "code: hex_drums.c", "type": "liste", "min": 0, "max": 13, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "SNAP", "libelle": "Snap (clic synthétique)"}, {"v": 1, "brut": "OFFS", "libelle": "Offset"}, {"v": 2, "brut": "CLK", "libelle": "Clic 1"}, {"v": 3, "brut": "CK2", "libelle": "Clic 2"}, {"v": 4, "brut": "TICK", "libelle": "Tick"}, {"v": 5, "brut": "KICK", "libelle": "Kick"}, {"v": 6, "brut": "RIM", "libelle": "Rim"}, {"v": 7, "brut": "DRIP*", "libelle": "Goutte (absent : non joué)"}, {"v": 8, "brut": "HAT", "libelle": "Charleston"}, {"v": 9, "brut": "CLAP", "libelle": "Clap"}, {"v": 10, "brut": "KK2*", "libelle": "Kick 2 (absent : non joué)"}, {"v": 11, "brut": "SNR", "libelle": "Caisse claire"}, {"v": 12, "brut": "TOM", "libelle": "Tom"}, {"v": 13, "brut": "SP2*", "libelle": "Snare 2 (absent : non joué)"}], "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 15},
  {"cle": "global.HEX CLICK.T.LVL", "portee": "global", "id": 74, "page": "HEX CLICK", "etiquette": "T.LVL", "symbole": "G_HXCLVL", "nom": "Volume du clic", "nomLong": "Batterie HEX : volume du clic", "aide": "À zéro, pas de choc au début. Plus haut, le coup perce mieux.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 60, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 16},
  {"cle": "global.HEX CLICK.T.PIT", "portee": "global", "id": 75, "page": "HEX CLICK", "etiquette": "T.PIT", "symbole": "G_HXCTONE", "nom": "Pitch du clic", "nomLong": "Batterie HEX : hauteur du clic", "aide": "Rend le choc du début plus grave ou plus aigu. Avec Snap, il le rend plus ou moins rapide.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 25, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 17},
  {"cle": "global.HEX FILT.FILT", "portee": "global", "id": 76, "page": "HEX FILT", "etiquette": "FILT", "symbole": "G_HXFTYPE", "nom": "Type de filtre HEX", "nomLong": "Batterie HEX : type de filtre", "aide": "Passe-bas étouffe le son. Passe-haut l’amincit. Passe-bande ne garde que le milieu.", "source": "code: hex_drums.c", "type": "liste", "min": 0, "max": 7, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "LP", "libelle": "Passe-bas"}, {"v": 1, "brut": "HP", "libelle": "Passe-haut"}, {"v": 2, "brut": "BP", "libelle": "Passe-bande"}, {"v": 3, "brut": "UBP", "libelle": "Passe-bande 2"}, {"v": 4, "brut": "NTCH", "libelle": "Coupe-bande (Notch)"}, {"v": 5, "brut": "PEAK", "libelle": "Crête (Peak)"}, {"v": 6, "brut": "LP2", "libelle": "Passe-bas 2"}, {"v": 7, "brut": "OFF", "libelle": "Sans filtre"}], "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 19},
  {"cle": "global.HEX FILT.CUT", "portee": "global", "id": 77, "page": "HEX FILT", "etiquette": "CUT", "symbole": "G_HXCUT", "nom": "Cutoff HEX", "nomLong": "Batterie HEX : Cutoff", "aide": "L’endroit où le filtre coupe. Avec Passe-bas, plus tu descends, plus le son est sourd.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 110, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 20},
  {"cle": "global.HEX FILT.RES", "portee": "global", "id": 78, "page": "HEX FILT", "etiquette": "RES", "symbole": "G_HXRES", "nom": "Resonance HEX", "nomLong": "Batterie HEX : Resonance", "aide": "Le filtre se met à siffler à l’endroit où il coupe.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 21},
  {"cle": "global.HEX FILT.DRIVE", "portee": "global", "id": 79, "page": "HEX FILT", "etiquette": "DRIVE", "symbole": "G_HXDRIVE", "nom": "Drive du filtre", "nomLong": "Batterie HEX : saturation du filtre", "aide": "Le filtre sature : le son s’épaissit, puis se salit.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 22},
  {"cle": "global.HEX MORE.MOD", "portee": "global", "id": 80, "page": "HEX MORE", "etiquette": "MOD", "symbole": "G_HXAUX1", "nom": "Onde de modulation", "nomLong": "Batterie HEX : seconde onde (FM ou Mix)", "aide": "Les choix FM déforment le son avec une seconde onde. Les choix Mix l’ajoutent par-dessus.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "variantes": [{"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [0]}, "etiquette": "MOD", "nom": "Onde de modulation", "nomLong": "Batterie HEX : seconde onde (FM ou Mix)", "aide": "Les choix FM déforment le son avec une seconde onde. Les choix Mix l’ajoutent par-dessus.", "source": "code: hex_drums.c", "type": "liste", "min": 0, "max": 11, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "FMSIN", "libelle": "FM sinus"}, {"v": 1, "brut": "FMTRI", "libelle": "FM triangle"}, {"v": 2, "brut": "FMSAW", "libelle": "FM dent de scie"}, {"v": 3, "brut": "FMSQR", "libelle": "FM carrée"}, {"v": 4, "brut": "FMNOI", "libelle": "FM bruit"}, {"v": 5, "brut": "FMPWM", "libelle": "FM impulsion"}, {"v": 6, "brut": "MXSIN", "libelle": "Mix sinus"}, {"v": 7, "brut": "MXTRI", "libelle": "Mix triangle"}, {"v": 8, "brut": "MXSAW", "libelle": "Mix dent de scie"}, {"v": 9, "brut": "MXSQR", "libelle": "Mix carrée"}, {"v": 10, "brut": "MXNOI", "libelle": "Mix bruit"}, {"v": 11, "brut": "MXPWM", "libelle": "Mix impulsion"}]}, {"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [1, 2]}, "etiquette": "REPT", "nom": "Répétition du clap", "nomLong": "Batterie HEX (snare, clap) : nombre de salves (Repeat)", "aide": "Le début du coup se répète très vite, comme plusieurs mains qui claquent. À zéro, un seul coup.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}}, {"si": {"cle": "global.HEX OSC.MODEL", "valeurs": [3, 4]}, "etiquette": "WAVES", "nom": "Ondes modulantes", "nomLong": "Batterie HEX (cymbales) : les deux ondes du métal", "aide": "La forme des deux ondes qui rendent la cymbale métallique. Le mélange change sa couleur.", "source": "code: hex_drums.c", "type": "liste", "min": 0, "max": 35, "def": 22, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "SI/SI", "libelle": "Sinus + sinus"}, {"v": 1, "brut": "SI/TR", "libelle": "Sinus + triangle"}, {"v": 2, "brut": "SI/SA", "libelle": "Sinus + dent de scie"}, {"v": 3, "brut": "SI/SQ", "libelle": "Sinus + carrée"}, {"v": 4, "brut": "SI/NO", "libelle": "Sinus + bruit"}, {"v": 5, "brut": "SI/PW", "libelle": "Sinus + impulsion"}, {"v": 6, "brut": "TR/SI", "libelle": "Triangle + sinus"}, {"v": 7, "brut": "TR/TR", "libelle": "Triangle + triangle"}, {"v": 8, "brut": "TR/SA", "libelle": "Triangle + dent de scie"}, {"v": 9, "brut": "TR/SQ", "libelle": "Triangle + carrée"}, {"v": 10, "brut": "TR/NO", "libelle": "Triangle + bruit"}, {"v": 11, "brut": "TR/PW", "libelle": "Triangle + impulsion"}, {"v": 12, "brut": "SA/SI", "libelle": "Dent de scie + sinus"}, {"v": 13, "brut": "SA/TR", "libelle": "Dent de scie + triangle"}, {"v": 14, "brut": "SA/SA", "libelle": "Dent de scie + dent de scie"}, {"v": 15, "brut": "SA/SQ", "libelle": "Dent de scie + carrée"}, {"v": 16, "brut": "SA/NO", "libelle": "Dent de scie + bruit"}, {"v": 17, "brut": "SA/PW", "libelle": "Dent de scie + impulsion"}, {"v": 18, "brut": "SQ/SI", "libelle": "Carrée + sinus"}, {"v": 19, "brut": "SQ/TR", "libelle": "Carrée + triangle"}, {"v": 20, "brut": "SQ/SA", "libelle": "Carrée + dent de scie"}, {"v": 21, "brut": "SQ/SQ", "libelle": "Carrée + carrée"}, {"v": 22, "brut": "SQ/NO", "libelle": "Carrée + bruit"}, {"v": 23, "brut": "SQ/PW", "libelle": "Carrée + impulsion"}, {"v": 24, "brut": "NO/SI", "libelle": "Bruit + sinus"}, {"v": 25, "brut": "NO/TR", "libelle": "Bruit + triangle"}, {"v": 26, "brut": "NO/SA", "libelle": "Bruit + dent de scie"}, {"v": 27, "brut": "NO/SQ", "libelle": "Bruit + carrée"}, {"v": 28, "brut": "NO/NO", "libelle": "Bruit + bruit"}, {"v": 29, "brut": "NO/PW", "libelle": "Bruit + impulsion"}, {"v": 30, "brut": "PW/SI", "libelle": "Impulsion + sinus"}, {"v": 31, "brut": "PW/TR", "libelle": "Impulsion + triangle"}, {"v": 32, "brut": "PW/SA", "libelle": "Impulsion + dent de scie"}, {"v": 33, "brut": "PW/SQ", "libelle": "Impulsion + carrée"}, {"v": 34, "brut": "PW/NO", "libelle": "Impulsion + bruit"}, {"v": 35, "brut": "PW/PW", "libelle": "Impulsion + impulsion"}]}], "groupe": "batterie", "ordre": 23},
  {"cle": "global.HEX MORE.DIST", "portee": "global", "id": 81, "page": "HEX MORE", "etiquette": "DIST", "symbole": "G_HXAUX2", "nom": "Distorsion HEX", "nomLong": "Batterie HEX : distorsion du son", "aide": "Le coup devient plus dur et plus sale.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 24},
  {"cle": "global.HEX CLICK.CRUSH", "portee": "global", "id": 82, "page": "HEX CLICK", "etiquette": "CRUSH", "symbole": "G_HXCRUSH", "nom": "Crush HEX", "nomLong": "Batterie HEX : grain (Crush)", "aide": "Rend le son granuleux, comme dans un vieux jeu vidéo. À zéro, rien.", "source": "code: hex_drums.c", "type": "bouton", "min": 0, "max": 126, "def": 0, "format": {"sorte": "entier"}, "porteeReelle": "son de batterie", "note": "Agit sur le son de batterie sélectionné du kit en cours, si c’est un kit HEX. Modifier un kit HEX d’usine le copie dans un kit « Mon HEX » libre. Source : ui_studio.c hex_ui_sync.", "groupe": "batterie", "ordre": 18},
  {"cle": "global.GEN.GEN", "portee": "global", "id": 83, "page": "GEN", "etiquette": "GEN", "symbole": "G_GNON", "nom": "Générateur", "nomLong": "Générateur de boucle (GEN) sur la piste", "aide": "Actif, la machine écrit une boucle à la place de la séquence. Coupé, la dernière boucle écrite reste.", "source": "GUIDE §10", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "ON", "libelle": "Actif"}], "porteeReelle": "piste", "groupe": "generateurs", "ordre": 0},
  {"cle": "global.GEN.DRIFT", "portee": "global", "id": 84, "page": "GEN", "etiquette": "DRIFT", "symbole": "G_GNCHG", "nom": "Dérive", "nomLong": "Générateur : variation au fil des tours (Drift)", "aide": "À zéro, la boucle reste la même. Plus haut, elle change au fil des tours en gardant son allure.", "source": "GUIDE §10", "type": "bouton", "min": 0, "max": 127, "def": 32, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "generateurs", "ordre": 1},
  {"cle": "global.GEN.DENS", "portee": "global", "id": 85, "page": "GEN", "etiquette": "DENS", "symbole": "G_GNDENS", "nom": "Densité GEN", "nomLong": "Générateur : densité", "aide": "Bas, peu de notes. Haut, une boucle chargée. Vaut pour les trois synthés. Clique Nouvelle boucle pour l’entendre.", "source": "GUIDE §10 ; gen_seq.c", "type": "bouton", "min": 0, "max": 127, "def": 45, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "generateurs", "ordre": 2},
  {"cle": "global.GEN.RANGE", "portee": "global", "id": 86, "page": "GEN", "etiquette": "RANGE", "symbole": "G_GNRANGE", "nom": "Étendue du lead", "nomLong": "Générateur : étendue (Range)", "aide": "Jusqu’où la mélodie de la piste 3 monte et descend. Clique Nouvelle boucle pour l’entendre.", "source": "GUIDE §10 ; gen_seq.c gen_lead_motif", "type": "bouton", "min": 1, "max": 3, "def": 2, "format": {"sorte": "entier"}, "groupe": "generateurs", "ordre": 3},
  {"cle": "global.GEN 2.OCT", "portee": "global", "id": 87, "page": "GEN 2", "etiquette": "OCT", "symbole": "G_GNOCT", "nom": "Octave GEN", "nomLong": "Générateur : octave", "aide": "Monte ou descend les boucles des trois synthés, une octave à la fois. Clique Nouvelle boucle pour l’entendre.", "source": "GUIDE §10 ; gen_seq.c", "type": "bouton", "min": 1, "max": 5, "def": 3, "format": {"sorte": "entier"}, "groupe": "generateurs", "ordre": 4},
  {"cle": "global.GEN 2.ACC", "portee": "global", "id": 88, "page": "GEN 2", "etiquette": "ACC", "symbole": "G_GNACC", "nom": "Accents GEN", "nomLong": "Générateur : accents", "aide": "Le nombre de notes qui ressortent, dans la basse et la mélodie. Clique Nouvelle boucle pour l’entendre.", "source": "GUIDE §10 ; gen_seq.c (basse et lead seulement)", "type": "bouton", "min": 0, "max": 127, "def": 25, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "generateurs", "ordre": 5},
  {"cle": "global.GEN 2.SLIDE", "portee": "global", "id": 89, "page": "GEN 2", "etiquette": "SLIDE", "symbole": "G_GNSLD", "nom": "Slides GEN", "nomLong": "Générateur : slides", "aide": "Le nombre de notes de basse qui glissent vers la suivante. Clique Nouvelle boucle pour l’entendre.", "source": "GUIDE §10 ; gen_seq.c gen_bass_step (basse seulement)", "type": "bouton", "min": 0, "max": 127, "def": 13, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "generateurs", "ordre": 6},
  {"cle": "global.GEN 2.NEW", "portee": "global", "id": 90, "page": "GEN 2", "etiquette": "NEW", "symbole": "G_GNNEW", "nom": "Nouvelle boucle", "nomLong": "Générateur : nouvelle boucle", "aide": "Compose une autre boucle avec les mêmes réglages. Elle remplace la séquence de la piste.", "source": "GUIDE §10 ; ui_studio.c G_GNNEW", "type": "action", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "--", "libelle": "(rien)"}, {"v": 1, "brut": "GO", "libelle": "Lancer"}], "effet": "Écrit une nouvelle boucle sur la piste de synthé sélectionnée (annulable), que la valeur vienne de la machine ou de l’USB. La valeur revient à zéro.", "porteeReelle": "piste", "groupe": "generateurs", "ordre": 7},
  {"cle": "global.DRUM GEN.MODE", "portee": "global", "id": 91, "page": "DRUM GEN", "etiquette": "MODE", "symbole": "G_DGMODE", "nom": "Générateur batterie", "nomLong": "Générateur de batterie : mode", "aide": "Carte de grooves mélange des rythmes tout prêts. Euclidien étale les coups le plus régulièrement possible.", "source": "GUIDE §10", "type": "liste", "min": 0, "max": 2, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "MAP", "libelle": "Carte de grooves"}, {"v": 2, "brut": "EUCL", "libelle": "Euclidien"}], "groupe": "generateurs", "ordre": 16},
  {"cle": "global.DRUM GEN.MAP X", "portee": "global", "id": 92, "page": "DRUM GEN", "etiquette": "MAP X", "symbole": "G_DGX", "nom": "Carte, de côté", "nomLong": "Carte de grooves : vers la gauche ou la droite", "aide": "Passe d’un rythme à son voisin de gauche ou de droite.", "source": "GUIDE §10 ; gen_seq.c", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "entier"}, "groupe": "generateurs", "ordre": 17},
  {"cle": "global.DRUM GEN.MAP Y", "portee": "global", "id": 93, "page": "DRUM GEN", "etiquette": "MAP Y", "symbole": "G_DGY", "nom": "Carte, de haut en bas", "nomLong": "Carte de grooves : vers le haut ou le bas", "aide": "Passe d’un rythme à son voisin du dessus ou du dessous.", "source": "GUIDE §10 ; gen_seq.c", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "entier"}, "groupe": "generateurs", "ordre": 18},
  {"cle": "global.DRUM GEN.CHAOS", "portee": "global", "id": 94, "page": "DRUM GEN", "etiquette": "CHAOS", "symbole": "G_DGCHAOS", "nom": "Chaos", "nomLong": "Générateur batterie : hasard (Chaos)", "aide": "À zéro, le rythme est le même à chaque tour. Plus haut, des coups imprévus s’y glissent.", "source": "GUIDE §10 ; gen_seq.c dg_hit", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "generateurs", "ordre": 19},
  {"cle": "global.DRUM GEN 2.KICK", "portee": "global", "id": 95, "page": "DRUM GEN 2", "etiquette": "KICK", "symbole": "G_DGK", "nom": "Densité Kick", "nomLong": "Générateur batterie : densité de grosse caisse", "aide": "À zéro, aucun coup. À fond, la grosse caisse joue presque partout.", "source": "GUIDE §10 ; gen_seq.c dg_hit", "type": "bouton", "min": 0, "max": 127, "def": 80, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "generateurs", "ordre": 20},
  {"cle": "global.DRUM GEN 2.SNARE", "portee": "global", "id": 96, "page": "DRUM GEN 2", "etiquette": "SNARE", "symbole": "G_DGS", "nom": "Densité Snare", "nomLong": "Générateur batterie : densité de caisse claire", "aide": "À zéro, aucun coup. À fond, la caisse claire joue presque partout.", "source": "GUIDE §10 ; gen_seq.c dg_hit", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "generateurs", "ordre": 21},
  {"cle": "global.DRUM GEN 2.HATS", "portee": "global", "id": 97, "page": "DRUM GEN 2", "etiquette": "HATS", "symbole": "G_DGH", "nom": "Densité Hats", "nomLong": "Générateur batterie : densité de charleston", "aide": "À zéro, aucun coup. À fond, le charleston joue presque partout.", "source": "GUIDE §10 ; gen_seq.c dg_hit", "type": "bouton", "min": 0, "max": 127, "def": 80, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "generateurs", "ordre": 22},
  {"cle": "global.DRUM GEN 2.ROT", "portee": "global", "id": 98, "page": "DRUM GEN 2", "etiquette": "ROT", "symbole": "G_DGROT", "nom": "Rotation", "nomLong": "Générateur batterie : décalage (Rotate)", "aide": "Décale la caisse claire et le charleston par rapport à la grosse caisse.", "source": "GUIDE §10 ; gen_seq.c (EUCL seulement)", "type": "bouton", "min": 0, "max": 15, "def": 4, "format": {"sorte": "entier"}, "groupe": "generateurs", "ordre": 23},
  {"cle": "global.PLAY.DIR", "portee": "global", "id": 99, "page": "PLAY", "etiquette": "DIR", "symbole": "G_PLDIR", "nom": "Sens de lecture", "nomLong": "Séquence : sens de lecture", "aide": "Au hasard saute n’importe où dans la boucle. Marche aléatoire avance, recule ou reste sur place.", "source": "GUIDE §10 ; seq.c PD_WALK", "type": "liste", "min": 0, "max": 4, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "FWD", "libelle": "À l’endroit"}, {"v": 1, "brut": "REV", "libelle": "À l’envers"}, {"v": 2, "brut": "PEND", "libelle": "Aller-retour"}, {"v": 3, "brut": "RAND", "libelle": "Au hasard"}, {"v": 4, "brut": "WALK", "libelle": "Marche aléatoire"}], "porteeReelle": "piste", "groupe": "generateurs", "ordre": 24},
  {"cle": "global.PLAY.CHANCE", "portee": "global", "id": 100, "page": "PLAY", "etiquette": "CHANCE", "symbole": "G_PLCHN", "nom": "Chance", "nomLong": "Séquence : probabilité des pas Chance", "aide": "Ne concerne que les pas marqués CHANCE sur le FM-1 (tiens SEQ et le pas, puis OCT+ trois fois). Plus haut, ils jouent plus souvent.", "source": "GUIDE §10 ; ui_layers.c (OCT+, pas tenu : normal, fill, sans fill, chance)", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "porteeReelle": "piste", "groupe": "generateurs", "ordre": 25},
  {"cle": "global.PLAY.JUMP", "portee": "global", "id": 101, "page": "PLAY", "etiquette": "JUMP", "symbole": "G_PLJMP", "nom": "Sauts d’octave", "nomLong": "Séquence : sauts d’une octave", "aide": "De temps en temps, une note saute une octave plus haut. À zéro, jamais.", "source": "GUIDE §10", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "porteeReelle": "piste", "groupe": "generateurs", "ordre": 26},
  {"cle": "global.PLAY.STRIDE", "portee": "global", "id": 102, "page": "PLAY", "etiquette": "STRIDE", "symbole": "G_PLSTR", "nom": "Enjambée", "nomLong": "Séquence : pas avancés à chaque coup", "aide": "À 1, tous les pas jouent dans l’ordre. À 3, la séquence avance de trois en trois et donne un autre rythme.", "source": "GUIDE §10", "type": "bouton", "min": 1, "max": 7, "def": 1, "format": {"sorte": "entier"}, "porteeReelle": "piste", "groupe": "generateurs", "ordre": 27},
  {"cle": "global.MIDI 3.KNOBS", "portee": "global", "id": 103, "page": "MIDI 3", "etiquette": "KNOBS", "symbole": "G_KNOBS", "nom": "Boutons contrôleur", "nomLong": "Rôle des boutons d’un contrôleur MIDI", "aide": "Ce que règlent les huit potards d’un clavier relié à la prise MIDI du FM-1. L’appli ne transmet pas ceux d’un clavier branché au Mac.", "source": "GUIDE §21 ; appli : README (potards non transmis)", "type": "liste", "min": 0, "max": 4, "def": 4, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "GM", "libelle": "Table General MIDI"}, {"v": 1, "brut": "70-77", "libelle": "CC 70 à 77"}, {"v": 2, "brut": "1-8", "libelle": "CC 1 à 8"}, {"v": 3, "brut": "AUTO", "libelle": "Automatique"}, {"v": 4, "brut": "PANEL", "libelle": "Potards du FM-1"}], "groupe": "midi", "ordre": 9},
  {"cle": "global.HARMONY.KEY", "portee": "global", "id": 104, "page": "HARMONY", "etiquette": "KEY", "symbole": "G_GKROOT", "nom": "Tonique générale", "nomLong": "Tonalité des trois synthés et des accords : la note de base", "aide": "La note de base des boucles du générateur. Elle change aussi pour les trois synthés.", "source": "GUIDE §10", "type": "liste", "min": 0, "max": 11, "def": 0, "valeurs": [{"v": 0, "brut": "C", "libelle": "Do"}, {"v": 1, "brut": "C#", "libelle": "Do dièse"}, {"v": 2, "brut": "D", "libelle": "Ré"}, {"v": 3, "brut": "D#", "libelle": "Ré dièse"}, {"v": 4, "brut": "E", "libelle": "Mi"}, {"v": 5, "brut": "F", "libelle": "Fa"}, {"v": 6, "brut": "F#", "libelle": "Fa dièse"}, {"v": 7, "brut": "G", "libelle": "Sol"}, {"v": 8, "brut": "G#", "libelle": "Sol dièse"}, {"v": 9, "brut": "A", "libelle": "La"}, {"v": 10, "brut": "A#", "libelle": "La dièse"}, {"v": 11, "brut": "B", "libelle": "Si"}], "format": {"sorte": "note"}, "note": "Change aussi la tonique et la gamme des trois synthés et du générateur acid, et réécrit les parties générées.", "groupe": "harmonie", "ordre": 0},
  {"cle": "global.HARMONY.MODE", "portee": "global", "id": 105, "page": "HARMONY", "etiquette": "MODE", "symbole": "G_GKMODE", "nom": "Gamme générale", "nomLong": "Tonalité des trois synthés et des accords : la gamme (5 choix)", "aide": "Mineur sonne sombre, majeur sonne clair. La gamme des trois synthés change aussi.", "source": "GUIDE §10", "type": "liste", "min": 0, "max": 4, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "MIN", "libelle": "Mineur"}, {"v": 1, "brut": "DOR", "libelle": "Dorien"}, {"v": 2, "brut": "PHRY", "libelle": "Phrygien"}, {"v": 3, "brut": "MAJ", "libelle": "Majeur"}, {"v": 4, "brut": "MIX", "libelle": "Mixolydien"}], "note": "Change aussi la tonique et la gamme des trois synthés et du générateur acid, et réécrit les parties générées.", "groupe": "harmonie", "ordre": 1},
  {"cle": "global.HARMONY.PROG", "portee": "global", "id": 106, "page": "HARMONY", "etiquette": "PROG", "symbole": "G_GKPROG", "nom": "Progression", "nomLong": "Suite d’accords : progression", "aide": "Les accords que suivent les boucles du générateur. Bourdon reste sur un seul.", "source": "GUIDE §10", "type": "liste", "min": 0, "max": 5, "def": 1, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "DRONE", "libelle": "Bourdon (i)"}, {"v": 1, "brut": "SWAY", "libelle": "Balancement (i, bVII)"}, {"v": 2, "brut": "DEEP", "libelle": "Profond (i, iv)"}, {"v": 3, "brut": "EPIC", "libelle": "Épique (i, bVI, bVII)"}, {"v": 4, "brut": "POP", "libelle": "Pop (i, bVI, III, bVII)"}, {"v": 5, "brut": "MOOD", "libelle": "Ambiance (i, iv, bVI, v)"}], "groupe": "harmonie", "ordre": 2},
  {"cle": "global.HARMONY.BARS", "portee": "global", "id": 107, "page": "HARMONY", "etiquette": "BARS", "symbole": "G_GKBARS", "nom": "Mesures", "nomLong": "Suite d’accords : longueur de la boucle", "aide": "Donne la même longueur à toutes les boucles du générateur : une, deux ou quatre mesures.", "source": "GUIDE §10", "type": "liste", "min": 0, "max": 2, "def": 1, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "1", "libelle": "1"}, {"v": 1, "brut": "2", "libelle": "2"}, {"v": 2, "brut": "4", "libelle": "4"}], "groupe": "harmonie", "ordre": 3},
  {"cle": "piste.EDIT 1.WAVE.ACID", "portee": "piste", "id": 63, "moteur": "ACID", "page": "EDIT 1", "pageEcran": "303", "etiquette": "WAVE", "symbole": "P_E0", "nom": "Onde", "nomLong": "Acid : forme d’onde", "aide": "Dent de scie est riche et mordante. Carrée est plus creuse.", "source": "GUIDE §17", "type": "bascule", "min": 0, "max": 1, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "SAW", "libelle": "Dent de scie"}, {"v": 1, "brut": "SQR", "libelle": "Carrée"}], "groupe": "moteur", "ordre": 0},
  {"cle": "piste.EDIT 1.CUT.ACID", "portee": "piste", "id": 64, "moteur": "ACID", "page": "EDIT 1", "pageEcran": "303", "etiquette": "CUT", "symbole": "P_E1", "nom": "Cutoff", "nomLong": "Acid : Cutoff", "aide": "Bas, le son est sourd. Haut, il s’ouvre et devient brillant.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 1},
  {"cle": "piste.EDIT 1.RES.ACID", "portee": "piste", "id": 65, "moteur": "ACID", "page": "EDIT 1", "pageEcran": "303", "etiquette": "RES", "symbole": "P_E2", "nom": "Resonance", "nomLong": "Acid : Resonance", "aide": "Fait couiner le filtre. C’est le cri des lignes acid.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 2},
  {"cle": "piste.EDIT 1.ENV.ACID", "portee": "piste", "id": 66, "moteur": "ACID", "page": "EDIT 1", "pageEcran": "303", "etiquette": "ENV", "symbole": "P_E3", "nom": "Env Mod", "nomLong": "Acid : quantité d’enveloppe du filtre", "aide": "À chaque note, le filtre s’ouvre puis se referme. Plus haut, l’effet wah-wah est plus fort.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 3},
  {"cle": "piste.EDIT 2.DEC.ACID", "portee": "piste", "id": 67, "moteur": "ACID", "page": "EDIT 2", "pageEcran": "MORE", "etiquette": "DEC", "symbole": "P_E4", "nom": "Decay", "nomLong": "Acid : Decay de l’enveloppe du filtre", "aide": "Le temps que met le filtre à se refermer. Bas, la note est sèche. Haut, elle miaule.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 4},
  {"cle": "piste.EDIT 2.ACC.ACID", "portee": "piste", "id": 68, "moteur": "ACID", "page": "EDIT 2", "pageEcran": "MORE", "etiquette": "ACC", "symbole": "P_E5", "nom": "Accent", "nomLong": "Acid : force de l’accent", "aide": "À quel point les notes accentuées de la séquence ressortent.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 5},
  {"cle": "piste.EDIT 2.DRV.ACID", "portee": "piste", "id": 69, "moteur": "ACID", "page": "EDIT 2", "pageEcran": "MORE", "etiquette": "DRV", "symbole": "P_E6", "nom": "Drive", "nomLong": "Acid : saturation douce", "aide": "Salit et épaissit le son. À zéro, rien.", "source": "eng_acid.c ; GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 6},
  {"cle": "piste.EDIT 2.SLIDE.ACID", "portee": "piste", "id": 70, "moteur": "ACID", "page": "EDIT 2", "pageEcran": "MORE", "etiquette": "SLIDE", "symbole": "P_E7", "nom": "Temps de Slide", "nomLong": "Acid : durée du slide", "aide": "Le temps que met la hauteur à glisser d’une note à l’autre, sur les pas marqués Glissé.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 21, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 7},
  {"cle": "piste.EDIT 1.WAVE.JUNO", "portee": "piste", "id": 63, "moteur": "JUNO", "page": "EDIT 1", "pageEcran": "DCO", "etiquette": "WAVE", "symbole": "P_E0", "nom": "Onde", "nomLong": "Juno : forme d’onde", "aide": "Dent de scie est riche, Impulsion est plus creuse. Les deux ensemble donnent un son plus plein.", "source": "GUIDE §17", "type": "liste", "min": 0, "max": 2, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "SAW", "libelle": "Dent de scie"}, {"v": 1, "brut": "PLS", "libelle": "Impulsion"}, {"v": 2, "brut": "S+P", "libelle": "Dent de scie + impulsion"}], "groupe": "moteur", "ordre": 0},
  {"cle": "piste.EDIT 1.PW.JUNO", "portee": "piste", "id": 64, "moteur": "JUNO", "page": "EDIT 1", "pageEcran": "DCO", "etiquette": "PW", "symbole": "P_E1", "nom": "Pulse Width", "nomLong": "Juno : largeur d’impulsion", "aide": "Rend l’onde Impulsion plus fine et plus nasale. Sur Dent de scie, on n’entend rien changer.", "source": "GUIDE §17 ; eng_juno.c", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 1},
  {"cle": "piste.EDIT 1.SUB.JUNO", "portee": "piste", "id": 65, "moteur": "JUNO", "page": "EDIT 1", "pageEcran": "DCO", "etiquette": "SUB", "symbole": "P_E2", "nom": "Sub Oscillator", "nomLong": "Juno : octave en dessous (Sub)", "aide": "Ajoute la même note une octave plus bas. Donne du poids aux basses.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 2},
  {"cle": "piste.EDIT 1.NOISE.JUNO", "portee": "piste", "id": 66, "moteur": "JUNO", "page": "EDIT 1", "pageEcran": "DCO", "etiquette": "NOISE", "symbole": "P_E3", "nom": "Noise", "nomLong": "Juno : bruit", "aide": "Ajoute du souffle au son, comme du vent.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 3},
  {"cle": "piste.EDIT 2.CUT.JUNO", "portee": "piste", "id": 67, "moteur": "JUNO", "page": "EDIT 2", "pageEcran": "VCF", "etiquette": "CUT", "symbole": "P_E4", "nom": "Cutoff", "nomLong": "Juno : Cutoff", "aide": "Bas, le son est sourd. Haut, il s’ouvre et devient brillant.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 4},
  {"cle": "piste.EDIT 2.RES.JUNO", "portee": "piste", "id": 68, "moteur": "JUNO", "page": "EDIT 2", "pageEcran": "VCF", "etiquette": "RES", "symbole": "P_E5", "nom": "Resonance", "nomLong": "Juno : Resonance", "aide": "Fait ressortir l’endroit où le filtre coupe. À fond, il siffle tout seul.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 5},
  {"cle": "piste.EDIT 2.ENV.JUNO", "portee": "piste", "id": 69, "moteur": "JUNO", "page": "EDIT 2", "pageEcran": "VCF", "etiquette": "ENV", "symbole": "P_E6", "nom": "Env vers Filtre", "nomLong": "Juno : enveloppe vers le filtre", "aide": "À chaque note, le filtre s’ouvre en suivant l’enveloppe de la piste. À zéro, il ne bouge pas.", "source": "GUIDE §17 (l’ENV de la piste est son enveloppe)", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 6},
  {"cle": "piste.EDIT 2.CHOR.JUNO", "portee": "piste", "id": 70, "moteur": "JUNO", "page": "EDIT 2", "pageEcran": "VCF", "etiquette": "CHOR", "symbole": "P_E7", "nom": "Chorus Juno", "nomLong": "Juno : Chorus", "aide": "Le grand son large du Juno. I + II ajoute un vibrato rapide.", "source": "GUIDE §17", "type": "liste", "min": 0, "max": 3, "def": 1, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "OFF", "libelle": "Coupé"}, {"v": 1, "brut": "I", "libelle": "Chorus I"}, {"v": 2, "brut": "II", "libelle": "Chorus II"}, {"v": 3, "brut": "I+II", "libelle": "Chorus I + II"}], "groupe": "moteur", "ordre": 7},
  {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "portee": "piste", "id": 63, "moteur": "ELEMENTS", "page": "EDIT 1", "pageEcran": "BODY", "etiquette": "MODEL", "symbole": "P_E0", "nom": "Modèle", "nomLong": "Elements : modèle", "aide": "La façon de faire sonner l’objet : rebonds, plectre, archet ou souffle. Voix inquiétante est un son à part, sombre et mouvant.", "source": "GUIDE §17", "type": "liste", "min": 0, "max": 4, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "BOUNC", "libelle": "Rebonds"}, {"v": 1, "brut": "PICK", "libelle": "Pincé"}, {"v": 2, "brut": "BOW", "libelle": "Archet"}, {"v": 3, "brut": "BLOW", "libelle": "Souffle"}, {"v": 4, "brut": "OMIN", "libelle": "Voix inquiétante (Ominous)"}], "groupe": "moteur", "ordre": 0},
  {"cle": "piste.EDIT 1.STRC.ELEMENTS", "portee": "piste", "id": 64, "moteur": "ELEMENTS", "page": "EDIT 1", "pageEcran": "BODY", "etiquette": "STRC", "symbole": "P_E1", "nom": "Structure", "nomLong": "Elements : structure du corps", "aide": "Change l’objet qui résonne, d’une corde à une cloche.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [4]}, "etiquette": "RATIO", "nom": "Ratio FM", "nomLong": "Elements (Ominous) : écart entre les deux ondes (Ratio)", "aide": "Deux ondes fabriquent ce son. Leur écart de hauteur change son timbre.", "source": "GUIDE §17 ; eng_elem.c", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "moteur", "ordre": 1},
  {"cle": "piste.EDIT 1.BRIT.ELEMENTS", "portee": "piste", "id": 65, "moteur": "ELEMENTS", "page": "EDIT 1", "pageEcran": "BODY", "etiquette": "BRIT", "symbole": "P_E2", "nom": "Brillance", "nomLong": "Elements : brillance", "aide": "Bas, l’objet sonne mat. Haut, il sonne clair.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 80, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [4]}, "etiquette": "FM", "nom": "Quantité de FM", "nomLong": "Elements (Ominous) : quantité de FM", "aide": "Bas, le son est simple. Haut, il devient riche et métallique.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "moteur", "ordre": 2},
  {"cle": "piste.EDIT 1.DAMP.ELEMENTS", "portee": "piste", "id": 66, "moteur": "ELEMENTS", "page": "EDIT 1", "pageEcran": "BODY", "etiquette": "DAMP", "symbole": "P_E3", "nom": "Damping", "nomLong": "Elements : durée de résonance (Damping)", "aide": "Bas, le son s’étouffe vite. À fond, il résonne sans fin.", "source": "GUIDE §17 ; eng_phys.c (127 sonne sans fin)", "type": "bouton", "min": 0, "max": 127, "def": 80, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [4]}, "etiquette": "FDBK", "nom": "Feedback FM", "nomLong": "Elements (Ominous) : réinjection (Feedback)", "aide": "Plus tu montes, plus le son devient rugueux.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "moteur", "ordre": 3},
  {"cle": "piste.EDIT 2.POS.ELEMENTS", "portee": "piste", "id": 67, "moteur": "ELEMENTS", "page": "EDIT 2", "pageEcran": "EXCT", "etiquette": "POS", "symbole": "P_E4", "nom": "Position", "nomLong": "Elements : endroit frappé (Position)", "aide": "L’endroit où l’objet est frappé ou frotté. Le timbre change, comme entre le centre et le bord d’un tambour.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 20, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [4]}, "etiquette": "DTUNE", "nom": "Detune", "nomLong": "Elements (Ominous) : désaccord", "aide": "Les deux ondes ne sont plus tout à fait à la même hauteur. Le son se met à battre.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 30, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "moteur", "ordre": 4},
  {"cle": "piste.EDIT 2.ACC.ELEMENTS", "portee": "piste", "id": 68, "moteur": "ELEMENTS", "page": "EDIT 2", "pageEcran": "EXCT", "etiquette": "ACC", "symbole": "P_E5", "nom": "Accent", "nomLong": "Elements : accent", "aide": "Rend la frappe plus forte, plus claire et plus longue, surtout quand la note est jouée fort.", "source": "eng_phys.c (selon la vélocité)", "type": "bouton", "min": 0, "max": 127, "def": 90, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [4]}, "etiquette": "BRIT", "nom": "Brillance", "nomLong": "Elements : brillance", "aide": "Bas, l’objet sonne mat. Haut, il sonne clair.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "moteur", "ordre": 5},
  {"cle": "piste.EDIT 2.BOW.ELEMENTS", "portee": "piste", "id": 69, "moteur": "ELEMENTS", "page": "EDIT 2", "pageEcran": "EXCT", "etiquette": "BOW", "symbole": "P_E6", "nom": "Pression d’archet", "nomLong": "Elements : pression de l’archet", "aide": "Léger, on entend surtout le frottement. Appuyé, l’objet chante.", "source": "GUIDE §17 ; eng_phys.c", "type": "bouton", "min": 0, "max": 127, "def": 100, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [0]}, "etiquette": "LAST", "nom": "Durée des rebonds", "nomLong": "Elements : durée des rebonds (Last)", "aide": "Combien de temps l’objet continue de rebondir tant que tu tiens la touche.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}}, {"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [1]}, "etiquette": "GAP", "nom": "Durée pincée", "nomLong": "Elements : attente du plectre (Gap)", "aide": "Le temps entre le moment où le plectre touche l’objet et celui où il le lâche.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}}, {"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [3]}, "etiquette": "BLOW", "nom": "Force du souffle", "nomLong": "Elements : force du souffle (Blow)", "aide": "Bas, un simple souffle. Au-dessus des deux tiers, une anche se met à chanter, comme sur une clarinette.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}}, {"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [4]}, "etiquette": "SHAPE", "nom": "Forme", "nomLong": "Elements (Ominous) : forme du filtre (Shape)", "aide": "Bas, le son garde ses graves. Au milieu, il devient nasal. Haut, il ne garde que ses aigus.", "source": "code: mi/elx.h (shape)", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "moteur", "ordre": 6},
  {"cle": "piste.EDIT 2.EXC.ELEMENTS", "portee": "piste", "id": 70, "moteur": "ELEMENTS", "page": "EDIT 2", "pageEcran": "EXCT", "etiquette": "EXC", "symbole": "P_E7", "nom": "Frappe audible", "nomLong": "Elements : volume de la frappe", "aide": "Ajoute le bruit du choc lui-même. À zéro, on n’entend que l’objet qui résonne.", "source": "GUIDE §17 ; eng_phys.c", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [2, 3]}, "etiquette": "TONE", "nom": "Couleur du souffle", "nomLong": "Elements : couleur du souffle ou du frottement (Tone)", "aide": "Rend le souffle ou le frottement plus sourd ou plus clair.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}}, {"si": {"cle": "piste.EDIT 1.MODEL.ELEMENTS", "valeurs": [4]}, "etiquette": "SPACE", "nom": "Espace", "nomLong": "Elements (Ominous) : espace", "aide": "Les deux ondes tournent l’une autour de l’autre. Plus tu montes, plus le son bouge.", "source": "code: mi/elx.h (space)", "type": "bouton", "min": 0, "max": 127, "def": 50, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "moteur", "ordre": 7},
  {"cle": "piste.EDIT 1.MODEL.PLAITS", "portee": "piste", "id": 63, "moteur": "PLAITS", "page": "EDIT 1", "pageEcran": "TONE", "etiquette": "MODEL", "symbole": "P_E0", "nom": "Modèle", "nomLong": "Plaits : modèle", "aide": "Vingt-quatre façons de fabriquer un son. Harmonics, Timbre et Morph changent d’effet avec lui.", "source": "GUIDE §17", "type": "liste", "min": 0, "max": 23, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "FOLD", "libelle": "Wavefolder"}, {"v": 1, "brut": "SWARM", "libelle": "Essaim de dents de scie (Swarm)"}, {"v": 2, "brut": "WAVE", "libelle": "Tables d’onde"}, {"v": 3, "brut": "HARM", "libelle": "Harmoniques additives"}, {"v": 4, "brut": "CHORD", "libelle": "Accord"}, {"v": 5, "brut": "VA", "libelle": "Analogique virtuel"}, {"v": 6, "brut": "VCF", "libelle": "Analogique virtuel filtré"}, {"v": 7, "brut": "PHDIS", "libelle": "Distorsion de phase"}, {"v": 8, "brut": "FM", "libelle": "FM"}, {"v": 9, "brut": "6OP A", "libelle": "FM 6 opérateurs A"}, {"v": 10, "brut": "6OP B", "libelle": "FM 6 opérateurs B"}, {"v": 11, "brut": "6OP C", "libelle": "FM 6 opérateurs C"}, {"v": 12, "brut": "GRAIN", "libelle": "Granulaire"}, {"v": 13, "brut": "TERRN", "libelle": "Wave terrain"}, {"v": 14, "brut": "STRMC", "libelle": "Machine à cordes"}, {"v": 15, "brut": "CHIP", "libelle": "Chiptune"}, {"v": 16, "brut": "STRNG", "libelle": "Corde"}, {"v": 17, "brut": "MODAL", "libelle": "Modal"}, {"v": 18, "brut": "NOISE", "libelle": "Bruit filtré"}, {"v": 19, "brut": "SPECH", "libelle": "Parole"}, {"v": 20, "brut": "PARTC", "libelle": "Particules"}, {"v": 21, "brut": "KICK", "libelle": "Grosse caisse"}, {"v": 22, "brut": "SNARE", "libelle": "Caisse claire"}, {"v": 23, "brut": "HIHAT", "libelle": "Charleston"}], "groupe": "moteur", "ordre": 0},
  {"cle": "piste.EDIT 1.HARM.PLAITS", "portee": "piste", "id": 64, "moteur": "PLAITS", "page": "EDIT 1", "pageEcran": "TONE", "etiquette": "HARM", "symbole": "P_E1", "nom": "Harmonics", "nomLong": "Plaits : Harmonics", "aide": "Change la richesse du son. L’effet dépend du modèle, tourne-le à l’oreille.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.PLAITS", "valeurs": [4]}, "etiquette": "CHORD", "nom": "Type d’accord", "nomLong": "Plaits (Accord) : type d’accord", "aide": "L’accord que joue chaque touche.", "source": "GUIDE §17", "type": "liste", "min": 0, "max": 127, "def": 64, "format": {"sorte": "tranches", "n": 11}, "valeurs": [{"v": 0, "brut": "OCT", "libelle": "Octave"}, {"v": 12, "brut": "5TH", "libelle": "Quinte"}, {"v": 24, "brut": "SUS4", "libelle": "Sus4"}, {"v": 35, "brut": "MIN", "libelle": "Mineur"}, {"v": 47, "brut": "MIN7", "libelle": "Mineur 7"}, {"v": 59, "brut": "MIN9", "libelle": "Mineur 9"}, {"v": 70, "brut": "MIN11", "libelle": "Mineur 11"}, {"v": 82, "brut": "6/9", "libelle": "6/9"}, {"v": 94, "brut": "MAJ9", "libelle": "Majeur 9"}, {"v": 105, "brut": "MAJ7", "libelle": "Majeur 7"}, {"v": 117, "brut": "MAJ", "libelle": "Majeur"}]}], "groupe": "moteur", "ordre": 1},
  {"cle": "piste.EDIT 1.TIMB.PLAITS", "portee": "piste", "id": 65, "moteur": "PLAITS", "page": "EDIT 1", "pageEcran": "TONE", "etiquette": "TIMB", "symbole": "P_E2", "nom": "Timbre", "nomLong": "Plaits : Timbre", "aide": "Souvent, plus tu montes, plus le son est brillant. L’effet dépend du modèle.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.PLAITS", "valeurs": [4]}, "etiquette": "INVRT", "nom": "Renversement", "nomLong": "Plaits (Accord) : renversement", "aide": "Déplace des notes de l’accord d’une octave. L’accord reste le même, sa couleur change.", "source": "GUIDE §17 (INVRT)", "type": "bouton", "min": 0, "max": 127, "def": 40, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "moteur", "ordre": 2},
  {"cle": "piste.EDIT 1.MRPH.PLAITS", "portee": "piste", "id": 66, "moteur": "PLAITS", "page": "EDIT 1", "pageEcran": "TONE", "etiquette": "MRPH", "symbole": "P_E3", "nom": "Morph", "nomLong": "Plaits : Morph", "aide": "Transforme peu à peu le son en un autre. L’effet dépend du modèle.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "variantes": [{"si": {"cle": "piste.EDIT 1.MODEL.PLAITS", "valeurs": [4]}, "etiquette": "SOUND", "nom": "Timbre d’accord", "nomLong": "Plaits (Accord) : timbre du son", "aide": "Change la matière du son sans changer les notes de l’accord.", "source": "GUIDE §17 (SOUND)", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}}], "groupe": "moteur", "ordre": 3},
  {"cle": "piste.EDIT 2.ENV.PLAITS", "portee": "piste", "id": 67, "moteur": "PLAITS", "page": "EDIT 2", "pageEcran": "MOD", "etiquette": "ENV", "symbole": "P_E4", "nom": "Env vers Timbre", "nomLong": "Plaits : enveloppe vers le Timbre", "aide": "À chaque note, Timbre s’ouvre puis se referme. À zéro, il ne bouge pas.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 64, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 4},
  {"cle": "piste.EDIT 2.SUB.PLAITS", "portee": "piste", "id": 68, "moteur": "PLAITS", "page": "EDIT 2", "pageEcran": "MOD", "etiquette": "SUB", "symbole": "P_E5", "nom": "Sub Oscillator", "nomLong": "Plaits : octave en dessous (Sub)", "aide": "Ajoute une note ronde une octave plus bas. Donne du poids au son.", "source": "GUIDE §17", "type": "bouton", "min": 0, "max": 127, "def": 0, "format": {"sorte": "pourcent", "sur": 127}, "groupe": "moteur", "ordre": 5},
  {"cle": "piste.EDIT 2.-.PLAITS", "portee": "piste", "id": 69, "moteur": "PLAITS", "page": "EDIT 2", "pageEcran": "MOD", "etiquette": "-", "symbole": "P_E6", "nom": "Inutilisé", "nomLong": "Sans réglage", "aide": "KARMA n’a rien mis sur ce bouton.", "source": "GUIDE §17 (tiret = bouton libre)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "entier"}, "groupe": "moteur", "ordre": 6},
  {"cle": "piste.EDIT 2.-.PLAITS#7", "portee": "piste", "id": 70, "moteur": "PLAITS", "page": "EDIT 2", "pageEcran": "MOD", "etiquette": "-", "symbole": "P_E7", "nom": "Inutilisé", "nomLong": "Sans réglage", "aide": "KARMA n’a rien mis sur ce bouton.", "source": "GUIDE §17 (tiret = bouton libre)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "entier"}, "groupe": "moteur", "ordre": 7},
  {"cle": "piste.EDIT 1.KIT.BATTERIE", "portee": "piste", "id": 63, "moteur": "BATTERIE", "page": "EDIT 1", "pageEcran": "KIT", "etiquette": "KIT", "symbole": "P_E0", "nom": "Kit", "nomLong": "Batterie : kit de sons", "aide": "Change les 16 sons d’un coup. Le rythme reste le même.", "source": "GUIDE §7", "type": "liste", "min": 0, "max": 45, "def": 0, "format": {"sorte": "liste"}, "valeurs": [{"v": 0, "brut": "HEX BOOM", "libelle": "HEX BOOM", "style": "ELECTRO"}, {"v": 1, "brut": "HEX ACID", "libelle": "HEX ACID", "style": "TECHNO"}, {"v": 2, "brut": "HEX METAL", "libelle": "HEX METAL", "style": "INDUSTRIAL"}, {"v": 3, "brut": "HEX GLITCH", "libelle": "HEX GLITCH", "style": "GLITCH"}, {"v": 4, "brut": "HEX ROOM", "libelle": "HEX ROOM", "style": "SOFT"}, {"v": 5, "brut": "808", "libelle": "808", "style": "HIP HOP"}, {"v": 6, "brut": "909", "libelle": "909", "style": "HOUSE"}, {"v": 7, "brut": "606", "libelle": "606", "style": "ACID"}, {"v": 8, "brut": "80S", "libelle": "Années 80", "style": "80S POP"}, {"v": 9, "brut": "VINTAGE", "libelle": "Vintage", "style": "RHYTHM BOX"}, {"v": 10, "brut": "TRAP", "libelle": "Trap", "style": "TRAP"}, {"v": 11, "brut": "DRILL", "libelle": "Drill", "style": "UK DRILL"}, {"v": 12, "brut": "BOOMBAP", "libelle": "Boombap", "style": "HIP HOP"}, {"v": 13, "brut": "LO-FI", "libelle": "Lo-Fi", "style": "LO-FI"}, {"v": 14, "brut": "PHONK", "libelle": "Phonk", "style": "PHONK"}, {"v": 15, "brut": "HOUSE", "libelle": "House", "style": "HOUSE"}, {"v": 16, "brut": "D.HOUSE", "libelle": "Deep House", "style": "DEEP HOUSE"}, {"v": 17, "brut": "TECHNO", "libelle": "Techno", "style": "TECHNO"}, {"v": 18, "brut": "MINIMAL", "libelle": "Minimal", "style": "MINIMAL"}, {"v": 19, "brut": "ELECTRO", "libelle": "Electro", "style": "ELECTRO"}, {"v": 20, "brut": "DISCO", "libelle": "Disco", "style": "DISCO"}, {"v": 21, "brut": "GARAGE", "libelle": "Garage", "style": "UK GARAGE"}, {"v": 22, "brut": "JUNGLE", "libelle": "Jungle", "style": "DRUM & BASS"}, {"v": 23, "brut": "DUBSTEP", "libelle": "Dubstep", "style": "BASS MUSIC"}, {"v": 24, "brut": "DEMBOW", "libelle": "Dembow", "style": "REGGAETON"}, {"v": 25, "brut": "AMAPIANO", "libelle": "Amapiano", "style": "AMAPIANO"}, {"v": 26, "brut": "AFRO", "libelle": "Afro", "style": "AFROBEAT"}, {"v": 27, "brut": "LATIN", "libelle": "Latin", "style": "LATIN"}, {"v": 28, "brut": "TRIBAL", "libelle": "Tribal", "style": "TRIBAL"}, {"v": 29, "brut": "SYNTHWV", "libelle": "Synthwave", "style": "SYNTHWAVE"}, {"v": 30, "brut": "CHIP", "libelle": "Chiptune", "style": "CHIPTUNE"}, {"v": 31, "brut": "ARCADE", "libelle": "Arcade", "style": "VIDEO GAME"}, {"v": 32, "brut": "GLITCH", "libelle": "Glitch", "style": "GLITCH"}, {"v": 33, "brut": "INDUSTR", "libelle": "Industrial", "style": "INDUSTRIAL"}, {"v": 34, "brut": "HYPER", "libelle": "Hyperpop", "style": "HYPERPOP"}, {"v": 35, "brut": "AMBIENT", "libelle": "Ambient", "style": "AMBIENT"}, {"v": 36, "brut": "JAZZ", "libelle": "Jazz", "style": "JAZZ"}, {"v": 37, "brut": "USR1", "libelle": "Kit utilisateur 1", "style": "YOUR KIT"}, {"v": 38, "brut": "USR2", "libelle": "Kit utilisateur 2", "style": "YOUR KIT"}, {"v": 39, "brut": "USR3", "libelle": "Kit utilisateur 3", "style": "YOUR KIT"}, {"v": 40, "brut": "USR4", "libelle": "Kit utilisateur 4", "style": "YOUR KIT"}, {"v": 41, "brut": "USR3+4", "libelle": "Grand kit utilisateur (3+4)", "style": "BIG KIT"}, {"v": 42, "brut": "MY HEX 1", "libelle": "Mon kit HEX 1", "style": "YOUR HEX"}, {"v": 43, "brut": "MY HEX 2", "libelle": "Mon kit HEX 2", "style": "YOUR HEX"}, {"v": 44, "brut": "MY HEX 3", "libelle": "Mon kit HEX 3", "style": "YOUR HEX"}, {"v": 45, "brut": "MY HEX 4", "libelle": "Mon kit HEX 4", "style": "YOUR HEX"}], "groupe": "moteur", "ordre": 0},
  {"cle": "piste.EDIT 1.-.BATTERIE", "portee": "piste", "id": 64, "moteur": "BATTERIE", "page": "EDIT 1", "pageEcran": "KIT", "etiquette": "-", "symbole": "P_E1", "nom": "Inutilisé", "nomLong": "Sans réglage", "aide": "KARMA n’a rien mis sur ce bouton.", "source": "drums.c (P_E1..E7 sans usage)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "entier"}, "groupe": "moteur", "ordre": 1},
  {"cle": "piste.EDIT 1.-.BATTERIE#2", "portee": "piste", "id": 65, "moteur": "BATTERIE", "page": "EDIT 1", "pageEcran": "KIT", "etiquette": "-", "symbole": "P_E2", "nom": "Inutilisé", "nomLong": "Sans réglage", "aide": "KARMA n’a rien mis sur ce bouton.", "source": "drums.c (P_E1..E7 sans usage)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "entier"}, "groupe": "moteur", "ordre": 2},
  {"cle": "piste.EDIT 1.-.BATTERIE#3", "portee": "piste", "id": 66, "moteur": "BATTERIE", "page": "EDIT 1", "pageEcran": "KIT", "etiquette": "-", "symbole": "P_E3", "nom": "Inutilisé", "nomLong": "Sans réglage", "aide": "KARMA n’a rien mis sur ce bouton.", "source": "drums.c (P_E1..E7 sans usage)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "entier"}, "groupe": "moteur", "ordre": 3},
  {"cle": "piste.EDIT 2.-.BATTERIE", "portee": "piste", "id": 67, "moteur": "BATTERIE", "page": "EDIT 2", "pageEcran": "KIT", "etiquette": "-", "symbole": "P_E4", "nom": "Inutilisé", "nomLong": "Sans réglage", "aide": "KARMA n’a rien mis sur ce bouton.", "source": "drums.c (P_E1..E7 sans usage)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "entier"}, "groupe": "moteur", "ordre": 4},
  {"cle": "piste.EDIT 2.-.BATTERIE#5", "portee": "piste", "id": 68, "moteur": "BATTERIE", "page": "EDIT 2", "pageEcran": "KIT", "etiquette": "-", "symbole": "P_E5", "nom": "Inutilisé", "nomLong": "Sans réglage", "aide": "KARMA n’a rien mis sur ce bouton.", "source": "drums.c (P_E1..E7 sans usage)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "entier"}, "groupe": "moteur", "ordre": 5},
  {"cle": "piste.EDIT 2.-.BATTERIE#6", "portee": "piste", "id": 69, "moteur": "BATTERIE", "page": "EDIT 2", "pageEcran": "KIT", "etiquette": "-", "symbole": "P_E6", "nom": "Inutilisé", "nomLong": "Sans réglage", "aide": "KARMA n’a rien mis sur ce bouton.", "source": "drums.c (P_E1..E7 sans usage)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "entier"}, "groupe": "moteur", "ordre": 6},
  {"cle": "piste.EDIT 2.-.BATTERIE#7", "portee": "piste", "id": 70, "moteur": "BATTERIE", "page": "EDIT 2", "pageEcran": "KIT", "etiquette": "-", "symbole": "P_E7", "nom": "Inutilisé", "nomLong": "Sans réglage", "aide": "KARMA n’a rien mis sur ce bouton.", "source": "drums.c (P_E1..E7 sans usage)", "type": "inutilisé", "min": 0, "max": 0, "def": 0, "format": {"sorte": "entier"}, "groupe": "moteur", "ordre": 7},
];

export const MOTEURS = {
 "ACID": {
  "numero": 14,
  "pistes": [
   0
  ],
  "pages": [
   "303",
   "MORE"
  ],
  "cles": [
   "piste.EDIT 1.WAVE.ACID",
   "piste.EDIT 1.CUT.ACID",
   "piste.EDIT 1.RES.ACID",
   "piste.EDIT 1.ENV.ACID",
   "piste.EDIT 2.DEC.ACID",
   "piste.EDIT 2.ACC.ACID",
   "piste.EDIT 2.DRV.ACID",
   "piste.EDIT 2.SLIDE.ACID"
  ],
  "sons": [
   {
    "n": 0,
    "brut": "TB ACID",
    "nom": "Tb Acid",
    "categorie": "BASS"
   },
   {
    "n": 1,
    "brut": "TB SQUARE",
    "nom": "Tb Square",
    "categorie": "BASS"
   },
   {
    "n": 2,
    "brut": "TB DIRTY",
    "nom": "Tb Dirty",
    "categorie": "BASS"
   },
   {
    "n": 3,
    "brut": "TB DEEP",
    "nom": "Tb Deep",
    "categorie": "BASS"
   },
   {
    "n": 4,
    "brut": "TB SQUELCH",
    "nom": "Tb Squelch",
    "categorie": "BASS"
   },
   {
    "n": 5,
    "brut": "TB RUBBER",
    "nom": "Tb Rubber",
    "categorie": "BASS"
   }
  ]
 },
 "JUNO": {
  "numero": 15,
  "pistes": [
   0
  ],
  "pages": [
   "DCO",
   "VCF"
  ],
  "cles": [
   "piste.EDIT 1.WAVE.JUNO",
   "piste.EDIT 1.PW.JUNO",
   "piste.EDIT 1.SUB.JUNO",
   "piste.EDIT 1.NOISE.JUNO",
   "piste.EDIT 2.CUT.JUNO",
   "piste.EDIT 2.RES.JUNO",
   "piste.EDIT 2.ENV.JUNO",
   "piste.EDIT 2.CHOR.JUNO"
  ],
  "sons": [
   {
    "n": 0,
    "brut": "JUNO BRASS",
    "nom": "Juno Brass",
    "categorie": "STAB"
   },
   {
    "n": 1,
    "brut": "JUNO STRING",
    "nom": "Juno String",
    "categorie": "PAD"
   },
   {
    "n": 2,
    "brut": "JUNO PAD",
    "nom": "Juno Pad",
    "categorie": "PAD"
   },
   {
    "n": 3,
    "brut": "JUNO BASS",
    "nom": "Juno Bass",
    "categorie": "BASS"
   },
   {
    "n": 4,
    "brut": "SUB 106",
    "nom": "Sub Juno-106",
    "categorie": "BASS"
   },
   {
    "n": 5,
    "brut": "JUNO KEYS",
    "nom": "Juno Keys",
    "categorie": "KEYS"
   },
   {
    "n": 6,
    "brut": "JUNO STAB",
    "nom": "Juno Stab",
    "categorie": "STAB"
   },
   {
    "n": 7,
    "brut": "JUNO LEAD",
    "nom": "Juno Lead",
    "categorie": "LEAD"
   },
   {
    "n": 8,
    "brut": "JUNO SWEEP",
    "nom": "Juno Sweep",
    "categorie": "PAD"
   },
   {
    "n": 9,
    "brut": "JUNO ORGAN",
    "nom": "Juno Organ",
    "categorie": "ORGN"
   },
   {
    "n": 10,
    "brut": "JUNO HOOVER",
    "nom": "Juno Hoover",
    "categorie": "LEAD"
   }
  ]
 },
 "ELEMENTS": {
  "numero": 13,
  "pistes": [
   1
  ],
  "pages": [
   "BODY",
   "EXCT"
  ],
  "cles": [
   "piste.EDIT 1.MODEL.ELEMENTS",
   "piste.EDIT 1.STRC.ELEMENTS",
   "piste.EDIT 1.BRIT.ELEMENTS",
   "piste.EDIT 1.DAMP.ELEMENTS",
   "piste.EDIT 2.POS.ELEMENTS",
   "piste.EDIT 2.ACC.ELEMENTS",
   "piste.EDIT 2.BOW.ELEMENTS",
   "piste.EDIT 2.EXC.ELEMENTS"
  ],
  "sons": [
   {
    "n": 0,
    "brut": "BOUNCE BAR",
    "nom": "Bounce Bar",
    "categorie": "FX"
   },
   {
    "n": 1,
    "brut": "MARBLES",
    "nom": "Marbles",
    "categorie": "FX"
   },
   {
    "n": 2,
    "brut": "RATTLE BELL",
    "nom": "Rattle Bell",
    "categorie": "PLCK"
   },
   {
    "n": 3,
    "brut": "PICKED BAR",
    "nom": "Picked Bar",
    "categorie": "PLCK"
   },
   {
    "n": 4,
    "brut": "PICK CHIME",
    "nom": "Pick Chime",
    "categorie": "PLCK"
   },
   {
    "n": 5,
    "brut": "BOW STRING",
    "nom": "Bow String",
    "categorie": "PAD"
   },
   {
    "n": 6,
    "brut": "BOW GLASS",
    "nom": "Bow Glass",
    "categorie": "PAD"
   },
   {
    "n": 7,
    "brut": "BOW BASS",
    "nom": "Bow Bass",
    "categorie": "BASS"
   },
   {
    "n": 8,
    "brut": "PIPE",
    "nom": "Pipe",
    "categorie": "LEAD"
   },
   {
    "n": 9,
    "brut": "BREATHY",
    "nom": "Breathy",
    "categorie": "LEAD"
   },
   {
    "n": 10,
    "brut": "BLOWN BELL",
    "nom": "Blown Bell",
    "categorie": "LEAD"
   },
   {
    "n": 11,
    "brut": "OMINOUS",
    "nom": "Ominous",
    "categorie": "PAD"
   },
   {
    "n": 12,
    "brut": "DARK DRONE",
    "nom": "Dark Drone",
    "categorie": "PAD"
   }
  ]
 },
 "PLAITS": {
  "numero": 12,
  "pistes": [
   2
  ],
  "pages": [
   "TONE",
   "MOD"
  ],
  "cles": [
   "piste.EDIT 1.MODEL.PLAITS",
   "piste.EDIT 1.HARM.PLAITS",
   "piste.EDIT 1.TIMB.PLAITS",
   "piste.EDIT 1.MRPH.PLAITS",
   "piste.EDIT 2.ENV.PLAITS",
   "piste.EDIT 2.SUB.PLAITS",
   "piste.EDIT 2.-.PLAITS",
   "piste.EDIT 2.-.PLAITS#7"
  ],
  "sons": [
   {
    "n": 0,
    "brut": "FOLD LEAD",
    "nom": "Fold Lead",
    "categorie": "LEAD"
   },
   {
    "n": 1,
    "brut": "FOLD BASS",
    "nom": "Fold Bass",
    "categorie": "BASS"
   },
   {
    "n": 2,
    "brut": "WEST PLUCK",
    "nom": "West Pluck",
    "categorie": "PLCK"
   },
   {
    "n": 3,
    "brut": "GLASS FOLD",
    "nom": "Glass Fold",
    "categorie": "PAD"
   },
   {
    "n": 4,
    "brut": "BUCHLA BELL",
    "nom": "Buchla Bell",
    "categorie": "PLCK"
   },
   {
    "n": 5,
    "brut": "FOLD DRONE",
    "nom": "Fold Drone",
    "categorie": "PAD"
   },
   {
    "n": 6,
    "brut": "SUPER SWARM",
    "nom": "Super Swarm",
    "categorie": "LEAD"
   },
   {
    "n": 7,
    "brut": "SWARM PAD",
    "nom": "Swarm Pad",
    "categorie": "PAD"
   },
   {
    "n": 8,
    "brut": "GLISS CLOUD",
    "nom": "Gliss Cloud",
    "categorie": "PAD"
   },
   {
    "n": 9,
    "brut": "GRAIN RAIN",
    "nom": "Grain Rain",
    "categorie": "FX"
   },
   {
    "n": 10,
    "brut": "SWARM BASS",
    "nom": "Swarm Bass",
    "categorie": "BASS"
   },
   {
    "n": 11,
    "brut": "TABLE SWEEP",
    "nom": "Table Sweep",
    "categorie": "PAD"
   },
   {
    "n": 12,
    "brut": "TABLE BASS",
    "nom": "Table Bass",
    "categorie": "BASS"
   },
   {
    "n": 13,
    "brut": "DIGI KEYS",
    "nom": "Digi Keys",
    "categorie": "KEYS"
   },
   {
    "n": 14,
    "brut": "VOX TABLE",
    "nom": "Vox Table",
    "categorie": "PAD"
   },
   {
    "n": 15,
    "brut": "TABLE LEAD",
    "nom": "Table Lead",
    "categorie": "LEAD"
   },
   {
    "n": 16,
    "brut": "GLASS ORGAN",
    "nom": "Glass Organ",
    "categorie": "ORGN"
   },
   {
    "n": 17,
    "brut": "OVERTONES",
    "nom": "Overtones",
    "categorie": "PAD"
   },
   {
    "n": 18,
    "brut": "SPECTRAL PD",
    "nom": "Spectral Pd",
    "categorie": "PAD"
   },
   {
    "n": 19,
    "brut": "ADD BELL",
    "nom": "Add Bell",
    "categorie": "PLCK"
   },
   {
    "n": 20,
    "brut": "STRING MCH",
    "nom": "String Machine",
    "categorie": "PAD"
   },
   {
    "n": 21,
    "brut": "SOLINA MIN",
    "nom": "Solina Mineur",
    "categorie": "PAD"
   },
   {
    "n": 22,
    "brut": "ORGAN CHRD",
    "nom": "Organ Chord",
    "categorie": "ORGN"
   },
   {
    "n": 23,
    "brut": "HOUSE STAB",
    "nom": "House Stab",
    "categorie": "STAB"
   },
   {
    "n": 24,
    "brut": "RAVE 5TH",
    "nom": "Rave 5Th",
    "categorie": "STAB"
   },
   {
    "n": 25,
    "brut": "DREAM 69",
    "nom": "Dream 69",
    "categorie": "PAD"
   },
   {
    "n": 26,
    "brut": "VA SAW LEAD",
    "nom": "Virtual Analog Saw Lead",
    "categorie": "LEAD"
   },
   {
    "n": 27,
    "brut": "VA PULSE PAD",
    "nom": "Virtual Analog Pulse Pad",
    "categorie": "PAD"
   },
   {
    "n": 28,
    "brut": "VCF BASS",
    "nom": "Vcf Bass",
    "categorie": "BASS"
   },
   {
    "n": 29,
    "brut": "VCF SWEEP",
    "nom": "Vcf Sweep",
    "categorie": "PAD"
   },
   {
    "n": 30,
    "brut": "PD KEYS",
    "nom": "Phase Distortion Keys",
    "categorie": "KEYS"
   },
   {
    "n": 31,
    "brut": "PD RESO",
    "nom": "Phase Distortion Reso",
    "categorie": "LEAD"
   },
   {
    "n": 32,
    "brut": "FM BELL",
    "nom": "Fm Bell",
    "categorie": "PLCK"
   },
   {
    "n": 33,
    "brut": "FM BASS",
    "nom": "Fm Bass",
    "categorie": "BASS"
   },
   {
    "n": 34,
    "brut": "DX BANK A",
    "nom": "Dx Bank A",
    "categorie": "KEYS"
   },
   {
    "n": 35,
    "brut": "DX BANK B",
    "nom": "Dx Bank B",
    "categorie": "KEYS"
   },
   {
    "n": 36,
    "brut": "DX BANK C",
    "nom": "Dx Bank C",
    "categorie": "KEYS"
   },
   {
    "n": 37,
    "brut": "FORMANT VOX",
    "nom": "Formant Vox",
    "categorie": "PAD"
   },
   {
    "n": 38,
    "brut": "GRAIN BUZZ",
    "nom": "Grain Buzz",
    "categorie": "LEAD"
   },
   {
    "n": 39,
    "brut": "TERRAIN",
    "nom": "Terrain",
    "categorie": "LEAD"
   },
   {
    "n": 40,
    "brut": "TERRAIN PAD",
    "nom": "Terrain Pad",
    "categorie": "PAD"
   },
   {
    "n": 41,
    "brut": "STR MACHINE",
    "nom": "String Machine (Plaits)",
    "categorie": "PAD"
   },
   {
    "n": 42,
    "brut": "POLY STRING",
    "nom": "Poly String",
    "categorie": "PAD"
   },
   {
    "n": 43,
    "brut": "CHIP LEAD",
    "nom": "Chip Lead",
    "categorie": "LEAD"
   },
   {
    "n": 44,
    "brut": "CHIP ARP",
    "nom": "Chip Arp",
    "categorie": "PLCK"
   },
   {
    "n": 45,
    "brut": "KS GUITAR",
    "nom": "Ks Guitar",
    "categorie": "PLCK"
   },
   {
    "n": 46,
    "brut": "KS HARP",
    "nom": "Ks Harp",
    "categorie": "PLCK"
   },
   {
    "n": 47,
    "brut": "MODAL BELL",
    "nom": "Modal Bell",
    "categorie": "PLCK"
   },
   {
    "n": 48,
    "brut": "MODAL WOOD",
    "nom": "Modal Wood",
    "categorie": "PLCK"
   },
   {
    "n": 49,
    "brut": "NOISE SWEEP",
    "nom": "Noise Sweep",
    "categorie": "FX"
   },
   {
    "n": 50,
    "brut": "NOISE TONE",
    "nom": "Noise Tone",
    "categorie": "FX"
   },
   {
    "n": 51,
    "brut": "SPEECH",
    "nom": "Speech",
    "categorie": "FX"
   },
   {
    "n": 52,
    "brut": "ROBOT WORDS",
    "nom": "Robot Words",
    "categorie": "FX"
   },
   {
    "n": 53,
    "brut": "PARTICLES",
    "nom": "Particles",
    "categorie": "FX"
   },
   {
    "n": 54,
    "brut": "DROPLETS",
    "nom": "Droplets",
    "categorie": "FX"
   },
   {
    "n": 55,
    "brut": "PL KICK",
    "nom": "Plaits Kick",
    "categorie": "FX"
   },
   {
    "n": 56,
    "brut": "PL SNARE",
    "nom": "Plaits Snare",
    "categorie": "FX"
   },
   {
    "n": 57,
    "brut": "PL HIHAT",
    "nom": "Plaits Hi-Hat",
    "categorie": "FX"
   }
  ]
 },
 "BATTERIE": {
  "numero": null,
  "pistes": [
   3
  ],
  "pages": [
   "KIT",
   "KIT"
  ],
  "cles": [
   "piste.EDIT 1.KIT.BATTERIE",
   "piste.EDIT 1.-.BATTERIE",
   "piste.EDIT 1.-.BATTERIE#2",
   "piste.EDIT 1.-.BATTERIE#3",
   "piste.EDIT 2.-.BATTERIE",
   "piste.EDIT 2.-.BATTERIE#5",
   "piste.EDIT 2.-.BATTERIE#6",
   "piste.EDIT 2.-.BATTERIE#7"
  ],
  "sons": []
 }
};

export const DEPENDANCES = [
  {"cles": ["global.HEX OSC.MODEL", "global.HEX OSC.WAVE", "global.HEX OSC.TUNE", "global.HEX OSC.P.SLP", "global.HEX AEG.ATK", "global.HEX AEG.DEC", "global.HEX AEG.SLOPE", "global.HEX AEG.LEVEL", "global.HEX MOD.P.AMT", "global.HEX MOD.P.DEC", "global.HEX MOD.M.PIT", "global.HEX MOD.FM", "global.HEX CLICK.TRANS", "global.HEX CLICK.T.LVL", "global.HEX CLICK.T.PIT", "global.HEX FILT.FILT", "global.HEX FILT.CUT", "global.HEX FILT.RES", "global.HEX FILT.DRIVE", "global.HEX MORE.MOD", "global.HEX MORE.DIST", "global.HEX CLICK.CRUSH"], "si": "piste.EDIT 1.KIT.BATTERIE", "valeurs": [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41], "effet": "sans effet", "raison": "Le kit choisi n’est pas un kit HEX. Prends HEX BOOM dans Kit.", "source": "ui_studio.c hex_ui_sync ; drums.c DRUM_SAMPLED = 5, DRUM_SYN = 42"},
  {"cles": ["piste.LFO.RATE"], "si": "piste.LFO 2.SYNC", "valeurs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "effet": "sans effet", "raison": "La vitesse suit le tempo. Coupe Sync pour la régler ici.", "source": "GUIDE §16 ; voice.c"},
  {"cles": ["piste.LFO.PHS"], "si": "piste.LFO 2.TRIG", "valeurs": [1], "effet": "sans effet", "raison": "Le LFO tourne en continu, il n’a pas de départ. Mets Trigger sur À chaque note.", "source": "voice.c"},
  {"cles": ["piste.ARP.RATE", "piste.ARP.OCT", "piste.ARP.GATE", "piste.ARP 2.PROB", "piste.ARP 2.HOLD", "piste.ARP 2.ORD"], "si": "piste.ARP.MODE", "valeurs": [0], "effet": "sans effet", "raison": "Arpège coupé. Choisis un ordre dans Mode.", "source": "params.c ; seq.c"},
  {"cles": ["piste.SLICER.PAT", "piste.SLICER.RATE", "piste.SLICER.DEPTH"], "si": "piste.SLICER.SLCR", "valeurs": [0], "effet": "sans effet", "raison": "Le Slicer est coupé. Clique un motif pour l’allumer.", "source": "slicer.c"},
  {"cles": ["piste.INSERT.INS A", "piste.INSERT.INS B", "piste.INSERT.INS C", "piste.INSERT 2.MIX"], "si": "piste.INSERT.INSRT", "valeurs": [0], "effet": "sans effet", "raison": "Aucun effet n’est choisi. Prends-en un dans Effet.", "source": "GUIDE §18"},
  {"cles": ["piste.SEL 2.VLEAD"], "si": "piste.SEL.CHORD", "valeurs": [0], "effet": "sans effet", "raison": "Il faut des accords. Choisis-en un dans Accord.", "source": "GUIDE §11"},
  {"cles": ["piste.SEL 2.STRUM"], "si": "piste.SEL.CHORD", "valeurs": [0], "effet": "partiel", "raison": "Sans accord choisi, ce réglage n’agit que sur les pas de la séquence à plusieurs notes.", "source": "GUIDE §11"},
  {"cles": ["piste.SEL.QNT"], "si": "piste.SEL.CHORD", "valeurs": [1, 2, 3, 4, 5], "effet": "sans effet", "raison": "Avec Accord, les touches blanches suivent déjà la gamme.", "source": "GUIDE §6 ; seq.c"},
  {"cles": ["piste.VOICE.GLMOD"], "si": "piste.VOICE.GLD", "valeurs": [0], "effet": "partiel", "raison": "Glide est à zéro. Ce réglage n’agit alors que sur les pas marqués Glissé.", "source": "voice.c glide_set"},
  {"cles": ["piste.VOICE.PRIO"], "si": "piste.VOICE.VCE", "valeurs": [0], "effet": "sans effet", "raison": "La piste joue déjà toutes les notes. Mets Voix sur Mono pour t’en servir.", "source": "voice.c mono_play"},
  {"cles": ["piste.VOICE 2.ALLOC"], "si": "piste.VOICE.VCE", "valeurs": [1, 2, 3], "effet": "sans effet", "raison": "La piste ne joue qu’une note à la fois. Mets Voix sur Polyphonique pour t’en servir.", "source": "voice.c voice_alloc"},
  {"cles": ["piste.VOICE 2.DTUNE"], "si": "piste.VOICE.VCE", "valeurs": [0, 1, 2], "effet": "sans effet", "raison": "Il faut des voix empilées. Mets Voix sur Unisson.", "source": "voice.c voice_start"},
  {"cles": ["global.GLOBAL.BPM"], "si": "global.SYSTEM.SYNC", "valeurs": [1, 2], "effet": "suit", "raison": "Le FM-1 suit le tempo d’un autre appareil.", "source": "GUIDE §21"},
  {"cles": ["global.TEXTURE.LEVEL", "global.TEXTURE.TONE", "global.TEXTURE.MOVE", "global.TEXTURE 2.RATE", "global.TEXTURE 2.WHEN", "global.TEXTURE 2.DUCK"], "si": "global.TEXTURE.SRC", "valeurs": [0], "effet": "sans effet", "raison": "Aucun fond n’est choisi. Prends-en un dans Source.", "source": "GUIDE §18"},
  {"cles": ["global.DRUM GEN.MAP X", "global.DRUM GEN.MAP Y"], "si": "global.DRUM GEN.MODE", "valeurs": [0, 2], "effet": "sans effet", "raison": "La carte ne sert que si Mode est sur Carte de grooves.", "source": "gen_seq.c"},
  {"cles": ["global.DRUM GEN 2.ROT"], "si": "global.DRUM GEN.MODE", "valeurs": [0, 1], "effet": "sans effet", "raison": "Ne sert qu’avec Mode sur Euclidien.", "source": "gen_seq.c"},
  {"cles": ["global.DRUM GEN.CHAOS", "global.DRUM GEN 2.KICK", "global.DRUM GEN 2.SNARE", "global.DRUM GEN 2.HATS"], "si": "global.DRUM GEN.MODE", "valeurs": [0], "effet": "sans effet", "raison": "Le générateur est coupé. Choisis Carte de grooves ou Euclidien dans Mode.", "source": "gen_seq.c"},
  {"cles": ["global.GEN.DRIFT"], "si": "global.GEN.GEN", "valeurs": [0], "effet": "sans effet", "raison": "Le générateur est coupé. Mets Générateur sur Actif.", "source": "GUIDE §10"},
  {"cles": ["piste.ENV DEST.FLT", "piste.ENV DEST.SHP", "piste.LFO DEST.FLT", "piste.LFO DEST.SHP"], "si": "moteur", "valeurs": ["ACID"], "effet": "sans effet", "raison": "Le moteur Acid ignore ce réglage.", "source": "eng_acid.c"},
  {"cles": ["piste.ENV DEST.SHP", "piste.LFO DEST.SHP"], "si": "moteur", "valeurs": ["ELEMENTS"], "effet": "partiel", "raison": "Sur Elements, ce réglage n’agit qu’avec le modèle Voix inquiétante.", "source": "eng_phys.c ; eng_elem.c"},
  {"cles": ["piste.VOICE 2.ALLOC", "piste.VOICE 2.DTUNE"], "si": "moteur", "valeurs": ["ACID"], "effet": "sans effet", "raison": "Le moteur Acid n’a qu’une voix.", "source": "eng_acid.c (voix 0)"},
  {"cles": ["piste.-.LVL", "piste.ENV.ATK", "piste.ENV.DEC", "piste.ENV.SUS", "piste.ENV.REL", "piste.ENV DEST.FLT", "piste.ENV DEST.PIT", "piste.ENV DEST.SHP", "piste.-.TRIM", "piste.LFO.RATE", "piste.LFO.WAVE", "piste.LFO.PHS", "piste.LFO.FADE", "piste.LFO DEST.PIT", "piste.LFO DEST.FLT", "piste.LFO DEST.SHP", "piste.LFO DEST.AMP", "piste.ARP.MODE", "piste.ARP.RATE", "piste.ARP.OCT", "piste.ARP.GATE", "piste.ARP 2.SWG", "piste.ARP 2.PROB", "piste.ARP 2.HOLD", "piste.ARP 2.ORD", "piste.SEL.ROOT", "piste.SEL.SCL", "piste.SEL.QNT", "piste.SEL 2.TRN", "piste.PATTERN.GATE", "piste.FX.DST", "piste.FX.CHO", "piste.FX.DLY", "piste.FX.REV", "piste.VOICE.VCE", "piste.VOICE.GLD", "piste.VOICE.GLMOD", "piste.VOICE.PRIO", "piste.VOICE 2.ALLOC", "piste.VOICE 2.DTUNE", "piste.SEL.CHORD", "piste.SEL 2.STRUM", "piste.SEL 2.VLEAD", "piste.FILTER.TYPE", "piste.ENV DEST.ESYNC", "piste.LFO 2.SYNC", "piste.LFO 2.TRIG", "piste.LFO 2.POL"], "si": "moteur", "valeurs": ["BATTERIE"], "effet": "sans effet", "raison": "La piste de batterie n’utilise pas ce réglage (volume et envois : groupe Batterie).", "source": "params.c page_for_drum ; fx.c ; GUIDE §16"},
];

export const MOTIFS_SLICER = [
  "x.x.x.x.x.x.x.x.",
  "xx.xx.xx.xx.xx.x",
  "x..x..x..x..x.x.",
  "xxx.xxx.xxx.xx.x",
  "x.xx.xx.x.xx.xx.",
  "xxxx....xxxx....",
  "x...x...x...x...",
  "x.x..x.x..x.x.x.",
  "xx..xx..xx..x.x.",
  "x..x.x..x..x.x.x",
  "xxxxxxxx.x.x.x.x",
  "x.......x.x.x.xx",
  ".x.x.x.x.x.x.x.x",
  "xx.x.xx.xx.x.x.x",
  "x.xxx.x.xx.xxx.x",
  "xxx.x..xx.x.xxx.",
];

export const TABLES = {
 "TEMPS_MS_X10": [
  10,
  11,
  12,
  12,
  13,
  14,
  15,
  17,
  18,
  19,
  21,
  22,
  24,
  26,
  28,
  30,
  32,
  34,
  37,
  40,
  43,
  46,
  49,
  53,
  57,
  61,
  66,
  71,
  76,
  82,
  88,
  95,
  102,
  109,
  118,
  127,
  136,
  146,
  157,
  169,
  182,
  196,
  210,
  226,
  243,
  261,
  281,
  302,
  325,
  349,
  376,
  404,
  434,
  467,
  502,
  540,
  580,
  624,
  671,
  722,
  776,
  834,
  897,
  964,
  1037,
  1115,
  1199,
  1289,
  1386,
  1490,
  1602,
  1723,
  1852,
  1992,
  2141,
  2303,
  2476,
  2662,
  2862,
  3077,
  3309,
  3558,
  3825,
  4113,
  4423,
  4755,
  5113,
  5497,
  5911,
  6355,
  6834,
  7348,
  7900,
  8494,
  9133,
  9820,
  10559,
  11353,
  12207,
  13125,
  14113,
  15174,
  16315,
  17543,
  18862,
  20281,
  21806,
  23447,
  25210,
  27106,
  29145,
  31337,
  33695,
  36229,
  38954,
  41884,
  45034,
  48422,
  52064,
  55980,
  60190,
  64718,
  69586,
  74820,
  80447,
  86498,
  93004,
  100000
 ],
 "LFO_HZ_X100": [
  5,
  5,
  6,
  6,
  6,
  7,
  7,
  7,
  8,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  12,
  12,
  13,
  14,
  14,
  15,
  16,
  17,
  18,
  19,
  20,
  21,
  22,
  23,
  24,
  26,
  27,
  28,
  30,
  32,
  33,
  35,
  37,
  39,
  41,
  43,
  46,
  48,
  51,
  53,
  56,
  59,
  63,
  66,
  69,
  73,
  77,
  81,
  86,
  90,
  95,
  100,
  106,
  112,
  118,
  124,
  131,
  138,
  145,
  153,
  161,
  170,
  179,
  189,
  199,
  210,
  221,
  233,
  246,
  259,
  273,
  288,
  303,
  320,
  337,
  355,
  374,
  395,
  416,
  439,
  462,
  487,
  514,
  541,
  571,
  601,
  634,
  668,
  704,
  742,
  782,
  825,
  869,
  916,
  966,
  1018,
  1073,
  1131,
  1192,
  1257,
  1324,
  1396,
  1471,
  1551,
  1635,
  1723,
  1816,
  1914,
  2018,
  2127,
  2242,
  2363,
  2491,
  2625,
  2767,
  2917,
  3074,
  3241,
  3416,
  3600,
  3795,
  4000
 ],
 "COUPURE_HZ": [
  30,
  32,
  33,
  35,
  37,
  38,
  40,
  42,
  45,
  47,
  49,
  52,
  54,
  57,
  60,
  63,
  66,
  70,
  73,
  77,
  81,
  85,
  89,
  94,
  98,
  103,
  108,
  114,
  120,
  126,
  132,
  139,
  146,
  153,
  161,
  169,
  178,
  187,
  196,
  206,
  217,
  228,
  239,
  251,
  264,
  278,
  292,
  306,
  322,
  338,
  355,
  373,
  392,
  412,
  433,
  455,
  478,
  502,
  528,
  555,
  583,
  612,
  643,
  676,
  710,
  746,
  784,
  824,
  865,
  909,
  955,
  1004,
  1055,
  1108,
  1164,
  1223,
  1285,
  1351,
  1419,
  1491,
  1566,
  1646,
  1729,
  1817,
  1909,
  2006,
  2107,
  2214,
  2326,
  2444,
  2568,
  2698,
  2835,
  2979,
  3130,
  3289,
  3455,
  3630,
  3814,
  4008,
  4211,
  4424,
  4648,
  4884,
  5132,
  5392,
  5665,
  5952,
  6254,
  6571,
  6904,
  7254,
  7621,
  8008,
  8414,
  8840,
  9288,
  9759,
  10253,
  10773,
  11319,
  11893,
  12496,
  13129,
  13794,
  14494,
  15228,
  16000
 ],
 "NIVEAU_DB_X10": [
  -999,
  -555,
  -550,
  -545,
  -540,
  -535,
  -530,
  -525,
  -520,
  -515,
  -510,
  -505,
  -500,
  -495,
  -490,
  -485,
  -480,
  -475,
  -470,
  -465,
  -460,
  -455,
  -450,
  -445,
  -440,
  -435,
  -430,
  -425,
  -420,
  -415,
  -410,
  -405,
  -400,
  -395,
  -390,
  -385,
  -380,
  -375,
  -370,
  -365,
  -360,
  -355,
  -350,
  -345,
  -340,
  -335,
  -330,
  -325,
  -320,
  -315,
  -310,
  -305,
  -300,
  -295,
  -290,
  -285,
  -280,
  -275,
  -270,
  -265,
  -260,
  -255,
  -250,
  -245,
  -240,
  -235,
  -230,
  -225,
  -220,
  -215,
  -210,
  -205,
  -200,
  -195,
  -190,
  -185,
  -180,
  -175,
  -170,
  -165,
  -160,
  -155,
  -150,
  -145,
  -140,
  -135,
  -130,
  -125,
  -120,
  -115,
  -110,
  -105,
  -100,
  -95,
  -90,
  -85,
  -80,
  -75,
  -70,
  -65,
  -60,
  -55,
  -50,
  -45,
  -40,
  -35,
  -30,
  -25,
  -20,
  -15,
  -10,
  -5,
  0,
  5,
  10,
  15,
  20,
  25,
  30,
  35,
  40,
  45,
  50,
  55,
  60,
  65,
  70,
  75
 ]
};

export const COURTS = {
 "Durée constante": [
  "Durée"
 ],
 "Réutilise la voix": [
  "Réutilise",
  "Réutil."
 ],
 "Touches, séquence et arpège": [
  "Touches + séq.",
  "Tout"
 ],
 "En continu": [
  "Continu",
  "Libre"
 ],
 "Dent de scie": [
  "Scie"
 ],
 "Dent de scie + impulsion": [
  "Scie + impulsion"
 ],
 "Voix inquiétante (Ominous)": [
  "Ominous"
 ],
 "Essaim de dents de scie (Swarm)": [
  "Swarm"
 ],
 "Wavefolder": [
  "Fold"
 ],
 "Tables d’onde": [
  "Tables"
 ],
 "Harmoniques additives": [
  "Additif"
 ],
 "Analogique virtuel": [
  "Virtuel",
  "Analog"
 ],
 "Analogique virtuel filtré": [
  "VA filtré"
 ],
 "Distorsion de phase": [
  "Dist. phase",
  "PD"
 ],
 "FM 6 opérateurs A": [
  "FM6 A"
 ],
 "FM 6 opérateurs B": [
  "FM6 B"
 ],
 "FM 6 opérateurs C": [
  "FM6 C"
 ],
 "Granulaire": [
  "Grains"
 ],
 "Wave terrain": [
  "Terrain"
 ],
 "Machine à cordes": [
  "Cordes"
 ],
 "Bruit filtré": [
  "Bruit"
 ],
 "Particules": [
  "Particul.",
  "Partic."
 ],
 "Grosse caisse": [
  "Kick"
 ],
 "Caisse claire": [
  "Snare"
 ],
 "Charleston": [
  "Hi-hat"
 ],
 "Kit utilisateur 1": [
  "Perso 1"
 ],
 "Kit utilisateur 2": [
  "Perso 2"
 ],
 "Kit utilisateur 3": [
  "Perso 3"
 ],
 "Kit utilisateur 4": [
  "Perso 4"
 ],
 "Grand kit utilisateur (3+4)": [
  "Grand kit",
  "Grand"
 ],
 "Mon kit HEX 1": [
  "Mon HEX 1",
  "HEX 1"
 ],
 "Mon kit HEX 2": [
  "Mon HEX 2",
  "HEX 2"
 ],
 "Mon kit HEX 3": [
  "Mon HEX 3",
  "HEX 3"
 ],
 "Mon kit HEX 4": [
  "Mon HEX 4",
  "HEX 4"
 ],
 "Polyphonique": [
  "Poly"
 ],
 "Unipolaire": [
  "Uni"
 ],
 "Vitesse constante": [
  "Vitesse",
  "Vit."
 ],
 "Dernière note": [
  "Dernière",
  "Dern."
 ],
 "Plus grave": [
  "Grave"
 ],
 "Plus aiguë": [
  "Aiguë"
 ],
 "Rotation des voix": [
  "Rotation",
  "Rotat."
 ],
 "Aléatoire (Sample & Hold)": [
  "S&H"
 ],
 "4 mesures": [
  "4 mes."
 ],
 "2 mesures": [
  "2 mes."
 ],
 "1 mesure": [
  "1 mes."
 ],
 "8 mesures": [
  "8 mes."
 ],
 "16 mesures": [
  "16 mes."
 ],
 "Blanche": [
  "1/2"
 ],
 "Croche triolet": [
  "1/8T"
 ],
 "Double croche": [
  "1/16"
 ],
 "Double croche triolet": [
  "1/16T"
 ],
 "Triple croche": [
  "1/32"
 ],
 "Triple croche triolet": [
  "1/32T"
 ],
 "Quadruple croche": [
  "1/64"
 ],
 "Croche pointée": [
  "1/8."
 ],
 "Double croche pointée": [
  "1/16."
 ],
 "Noire pointée": [
  "1/4."
 ],
 "À chaque note": [
  "Par note",
  "Note"
 ],
 "Bipolaire": [
  "Bipol.",
  "±"
 ],
 "Descendant": [
  "Descend",
  "Baisse"
 ],
 "Monte et descend": [
  "Va-vient"
 ],
 "Au hasard": [
  "Hasard"
 ],
 "Ordre de jeu": [
  "Comme joué",
  "Tel joué"
 ],
 "Par hauteur": [
  "Hauteur"
 ],
 "Chromatique": [
  "12 notes",
  "Chroma"
 ],
 "Mixolydien": [
  "Mixo"
 ],
 "Pentatonique majeur": [
  "Penta majeur",
  "Penta maj"
 ],
 "Pentatonique mineur": [
  "Penta mineur",
  "Penta min"
 ],
 "Mineur harmonique": [
  "Min harmo"
 ],
 "Mineur mélodique": [
  "Min mélo"
 ],
 "Diminuée demi-ton / ton": [
  "Dim ½-1"
 ],
 "Diminuée ton / demi-ton": [
  "Dim 1-½"
 ],
 "Arrondi à la gamme": [
  "À la gamme",
  "Gamme"
 ],
 "Touches blanches": [
  "Blanches"
 ],
 "Accord de 3 notes": [
  "3 notes"
 ],
 "Power chord (quinte)": [
  "Quinte"
 ],
 "Stutter (bégaiement)": [
  "Stutter",
  "Stut."
 ],
 "Saturation douce": [
  "Sat. douce"
 ],
 "Saturation dure": [
  "Sat. dure"
 ],
 "Bitcrusher": [
  "Crush"
 ],
 "Pendant l’enregistrement": [
  "En enreg.",
  "Enreg."
 ],
 "Pendant la lecture": [
  "Lecture"
 ],
 "Prise MIDI (TRS)": [
  "TRS"
 ],
 "Notes et horloge": [
  "Notes+horl.",
  "N+horloge"
 ],
 "Horloge seule": [
  "Horloge"
 ],
 "Touches seulement": [
  "Touches"
 ],
 "Table General MIDI": [
  "Table GM",
  "GM"
 ],
 "CC 70 à 77": [
  "CC 70-77"
 ],
 "Automatique": [
  "Auto"
 ],
 "Potards du FM-1": [
  "Potards"
 ],
 "Piste sélectionnée": [
  "Piste choisie",
  "Piste sél.",
  "Sélection"
 ],
 "Bourdon (i)": [
  "Bourdon"
 ],
 "Balancement (i, bVII)": [
  "Balancé"
 ],
 "Profond (i, iv)": [
  "Profond"
 ],
 "Épique (i, bVI, bVII)": [
  "Épique"
 ],
 "Pop (i, bVI, III, bVII)": [
  "Pop"
 ],
 "Ambiance (i, iv, bVI, v)": [
  "Ambiance"
 ],
 "À l’endroit": [
  "Avant"
 ],
 "À l’envers": [
  "Arrière"
 ],
 "Aller-retour": [
  "Va-vient"
 ],
 "Marche aléatoire": [
  "Hasard"
 ],
 "Chorus I + II": [
  "I + II"
 ],
 "Impulsion 12 %": [
  "Puls 12%",
  "Puls 12"
 ],
 "Impulsion 25 %": [
  "Puls 25%",
  "Puls 25"
 ],
 "Impulsion 37 %": [
  "Puls 37%",
  "Puls 37"
 ],
 "Snap (clic synthétique)": [
  "Snap"
 ],
 "Goutte (absent : non joué)": [
  "Goutte ×"
 ],
 "Kick 2 (absent : non joué)": [
  "Kick 2 ×"
 ],
 "Snare 2 (absent : non joué)": [
  "Snare2 ×"
 ],
 "Passe-bas": [
  "LP"
 ],
 "Passe-haut": [
  "HP"
 ],
 "Passe-bande": [
  "BP"
 ],
 "Passe-bande 2": [
  "BP 2"
 ],
 "Passe-bas 2": [
  "LP 2"
 ],
 "Coupe-bande (Notch)": [
  "Notch"
 ],
 "Crête (Peak)": [
  "Crête"
 ],
 "Sans filtre": [
  "Aucun"
 ],
 "FM triangle": [
  "FM tri"
 ],
 "FM dent de scie": [
  "FM scie"
 ],
 "FM impulsion": [
  "FM puls"
 ],
 "FM carrée": [
  "FM carré"
 ],
 "Mix triangle": [
  "Mix tri"
 ],
 "Mix dent de scie": [
  "Mix scie"
 ],
 "Mix impulsion": [
  "Mix puls"
 ],
 "Triangle": [
  "Triang."
 ],
 "Carte de grooves": [
  "Grooves"
 ],
 "Échantillon utilisateur 1": [
  "Perso 1",
  "Son 1"
 ],
 "Échantillon utilisateur 2": [
  "Perso 2",
  "Son 2"
 ],
 "Échantillon utilisateur 3": [
  "Perso 3",
  "Son 3"
 ],
 "Échantillon utilisateur 4": [
  "Perso 4",
  "Son 4"
 ]
};

export const MODULES = {
 "pas-velocite": {
  "titre": "Vélocité",
  "quoi": "La force de la note, de 1 à 127. Plus elle est haute, plus la note sonne fort.",
  "essayer": "Mets 40 sur une note sur deux : la ligne se met à respirer."
 },
 "pas-niveau": {
  "titre": "Niveau",
  "quoi": "La force du pas en quatre crans. Ghost est une note fantôme, à peine audible, puis Doux, Normal et Fort.",
  "essayer": "Mets en Ghost un coup entre deux autres : il se devine sans prendre la place."
 },
 "pas-repetitions": {
  "titre": "Répétitions",
  "quoi": "Rejoue le pas deux, trois ou quatre fois dans sa propre durée.",
  "essayer": "Mets ×2 sur le dernier pas : un petit roulement avant que la boucle reparte."
 },
 "pas-decalage": {
  "titre": "Décalage",
  "quoi": "Avance ou retarde le pas, en 64es de pas. En négatif il joue en avance, en positif en retard.",
  "essayer": "Mets +8 sur un pas sur deux : le rythme se met à traîner."
 },
 "pas-condition": {
  "titre": "Condition",
  "quoi": "Dit quand le pas joue : toujours, seulement pendant un remplissage, ou jamais pendant un remplissage.",
  "essayer": "Choisis Remplissage seulement, puis sur le FM-1 tiens GLO et la touche 9 : le pas arrive."
 },
 "pas-verrou": {
  "titre": "Verrou de paramètre",
  "quoi": "Donne à un réglage du son une autre valeur sur ce pas seulement. Au pas suivant, il revient.",
  "essayer": "Verrouille le filtre plus bas sur un pas : lui seul sonne étouffé."
 },
 "pas-ecrire": {
  "titre": "Écrire en jouant",
  "quoi": "Allumé, les notes que tu joues vont dans ce pas, jusqu’à quatre à la fois. Éteint, jouer n’écrit rien.",
  "essayer": "Allume-le et joue trois touches ensemble : le pas devient un accord."
 },
 "pas-accent": {
  "titre": "Accent",
  "quoi": "La note joue à fond, plus appuyée que les autres.",
  "essayer": "Accentue le premier pas de chaque temps pour le faire ressortir."
 },
 "pas-glisse": {
  "titre": "Glissé",
  "quoi": "La hauteur glisse de cette note vers la suivante, comme sur une basse acid.",
  "essayer": "Allume-le entre deux notes éloignées : on entend la glissade."
 },
 "pas-liaison": {
  "titre": "Liaison",
  "quoi": "Le pas prolonge la note d’avant au lieu d’en jouer une.",
  "essayer": "Mets une liaison après une note : elle dure deux pas."
 },
 "enveloppe": {
  "titre": "Enveloppe",
  "quoi": "Dessine la vie de chaque note : comment elle arrive, comment elle tient, comment elle s’éteint.",
  "essayer": "Monte Attack et joue une note : elle ne claque plus, elle arrive en douceur.",
  "attention": "Avec les sons Acid et Elements, Decay ne s’entend pas tant que Sustain est à fond. Baisse d’abord Sustain.",
  "machine": "bouton ENV, pages ENV et ENV DEST"
 },
 "lfo": {
  "titre": "LFO",
  "quoi": "Un va-et-vient automatique. Il fait bouger tout seul la hauteur, le filtre, la forme ou le volume du son.",
  "essayer": "Monte Vers Pitch et tiens une note : elle se met à vibrer. Rate règle la vitesse.",
  "machine": "bouton LFO, pages LFO, LFO 2 et LFO DEST"
 },
 "voix": {
  "titre": "Voix",
  "quoi": "Choisit si la piste joue plusieurs notes à la fois ou une seule, et comment elle passe de l’une à l’autre.",
  "essayer": "Mets Voix sur Mono, monte Glide et joue deux notes : la hauteur glisse entre elles.",
  "attention": "En Legato, si tu joues une note avant de lâcher la précédente, le son peut s’éteindre. Passe sur Mono.",
  "machine": "bouton EDIT, pages VOICE et VOICE 2",
  "i": true
 },
 "arpege": {
  "titre": "Arpège",
  "quoi": "Tu tiens plusieurs notes, la machine les joue une par une, en boucle et au tempo.",
  "essayer": "Mets Mode sur Montant et tiens trois touches : elles s’enchaînent de la plus grave à la plus aiguë.",
  "attention": "L’arpège ne joue que les notes que tu tiens. Celles de la séquence restent comme elles sont.",
  "machine": "bouton ARP, pages ARP et ARP 2"
 },
 "gamme": {
  "titre": "Touches et gamme",
  "quoi": "Ce que jouent les touches du FM-1. Avec Accord, une seule touche joue un accord entier de la gamme.",
  "essayer": "Mets Accord sur Accord de 3 notes et joue une touche blanche. Sur Coupé, une touche rejoue une seule note.",
  "attention": "Avec Accord, une touche noire seule reste muette. Sans effet sur un clavier MIDI.",
  "machine": "bouton SEL, pages SEL et SEL 2"
 },
 "slicer": {
  "titre": "Slicer",
  "quoi": "Hache le son en rythme. Un motif de 16 pas décide quand on l’entend et quand il se coupe.",
  "essayer": "Tiens une note. Survole un numéro pour voir son motif, clique-le pour l’entendre.",
  "attention": "Cliquer un motif rallume le Slicer. Pour l’arrêter, mets Mode sur Coupé.",
  "machine": "bouton FX, page SLICER",
  "i": true
 },
 "insert": {
  "titre": "Insert",
  "quoi": "Ajoute un effet à cette piste seulement. Les trois réglages sous Effet changent avec l’effet choisi.",
  "essayer": "Mets Effet sur Saturation douce, joue, puis monte Drive : le son se salit.",
  "machine": "bouton FX, pages INSERT et INSERT 2"
 },
 "generateur": {
  "titre": "Générateur",
  "quoi": "La machine compose à ta place : une basse sur la piste 1, des notes longues sur la 2, une mélodie sur la 3.",
  "essayer": "Mets Générateur sur Actif et lance Lecture. Clique Nouvelle boucle pour en entendre une autre.",
  "attention": "La boucle prend la place de la séquence de la piste. ⌘Z remet la tienne.",
  "machine": "bouton SEQ, pages GEN et GEN 2",
  "i": true
 },
 "acid": {
  "titre": "Générateur acid",
  "quoi": "Écrit une ligne de basse acid sur la piste choisie, avec des glissades et des accents.",
  "essayer": "Sur le FM-1, appuie sur SEQ jusqu’à la page ACID GEN. Ici, change Seed : une autre ligne s’écrit.",
  "attention": "Sans la page ACID GEN à l’écran du FM-1, rien ne s’écrit. La ligne remplace ta séquence, ⌘Z remet l’ancienne.",
  "machine": "bouton SEQ, pages ACID GEN et ACID GEN 2",
  "i": true
 },
 "sequence": {
  "titre": "Séquence",
  "quoi": "Les notes que la piste rejoue en boucle, une case par pas. Un clic pose ou retire la note, un clic droit ou Maj-clic ouvre ses réglages.",
  "essayer": "Glisse une note de côté pour la déplacer, vers le haut ou le bas pour changer sa hauteur. Tire son bord droit pour l’allonger. Avec ⌘, glisse sur plusieurs notes pour les bouger ensuite d’un coup.",
  "attention": "Jouer n’écrit rien dans les cases. Pour ça, clic droit sur un pas, puis allume Écrire en jouant.",
  "machine": "maintiens SEQ, les 16 touches blanches deviennent les pas"
 },
 "hex": {
  "titre": "Son HEX",
  "quoi": "Règle un son, choisi sur le FM-1. Au premier réglage, Kit passe sur une copie, Mon kit HEX 1 à 4.",
  "essayer": "Mets Kit sur HEX BOOM. Sur le FM-1, appuie sur EDIT jusqu’à HEX OSC et joue le kick. Monte Decay : il s’allonge.",
  "attention": "Après quatre copies, l’original ne se règle plus. Choisis-en une dans Kit.",
  "machine": "piste 4, bouton EDIT, pages HEX OSC et HEX AEG",
  "i": true
 },
 "modulation": {
  "titre": "Modulation",
  "quoi": "Fait bouger le son choisi pendant qu’il sonne : sa hauteur plonge, ou il devient métallique. Les réglages changent avec le Modèle.",
  "essayer": "Joue le kick sur une page HEX du FM-1. Monte Pitch quantité et rejoue-le : il plonge de plus haut.",
  "attention": "Sans kit HEX, rien ne change. Choisis HEX BOOM dans Kit.",
  "machine": "piste 4, bouton EDIT, page HEX MOD"
 },
 "transitoire": {
  "titre": "Transitoire",
  "quoi": "Le petit choc au tout début du son, comme la baguette qui touche la peau. Crush rend tout le son granuleux.",
  "essayer": "Choisis un Transitoire, monte Volume clic et rejoue le son : son début claque.",
  "attention": "Sans kit HEX, rien ne change. Choisis HEX BOOM dans Kit.",
  "machine": "piste 4, bouton EDIT, page HEX CLICK"
 },
 "filtre-hex": {
  "titre": "Filtre HEX",
  "quoi": "Retire des aigus ou des graves au son choisi sur le FM-1, pour l’étouffer ou l’amincir.",
  "essayer": "Mets Type sur Passe-bas, baisse Cutoff et rejoue le son : il devient sourd.",
  "attention": "Sans kit HEX, rien ne change. Choisis HEX BOOM dans Kit.",
  "machine": "piste 4, bouton EDIT, page HEX FILT"
 },
 "finition": {
  "titre": "Finition",
  "quoi": "Les dernières retouches du son choisi sur le FM-1. Distorsion le durcit, l’autre réglage dépend du Modèle.",
  "essayer": "Monte Distorsion et rejoue le son : il devient plus dur et plus sale.",
  "attention": "Sans kit HEX, rien ne change. Choisis HEX BOOM dans Kit.",
  "machine": "piste 4, bouton EDIT, page HEX MORE"
 },
 "gen-batterie": {
  "titre": "Générateur batterie",
  "quoi": "Invente le rythme à ta place, sur trois sons seulement : Kick, Snare et Hi-hat fermé. Les autres lignes restent comme tu les as écrites.",
  "essayer": "Mets Mode sur Carte de grooves, lance Lecture, puis glisse d’un point à l’autre.",
  "attention": "Ces trois lignes sont réécrites à chaque tour. Si tu y poses ou retires une frappe, il se coupe et le rythme reste.",
  "machine": "Piste 4, bouton SEQ : pages DRUM GEN et DRUM GEN 2",
  "i": true
 },
 "sequence-batterie": {
  "titre": "Séquence de la batterie",
  "quoi": "La grille du rythme : une ligne par son, une case par pas. Clique pour poser ou retirer une frappe, glisse sur des cases vides pour en poser plusieurs.",
  "essayer": "Glisse une frappe pour la déplacer. Clic droit pour changer sa force, Option-clic pour la répéter. Avec ⌘, glisse sur plusieurs frappes pour les bouger ensuite d’un coup.",
  "attention": "Maj-clic ouvre les réglages du pas. Ils changent ses 16 sons à la fois, pas seulement celui que tu as cliqué.",
  "machine": "piste 4, maintiens SEQ, les 16 touches blanches deviennent les pas"
 },
 "sequenceur": {
  "titre": "Séquenceur en direct",
  "quoi": "Les quatre pistes d’un coup, à corriger pendant qu’elles jouent. Il remplace la moitié basse de l’écran, sans rien changer dessous.",
  "essayer": "Clique pour poser une note, glisse-la pour la déplacer (avec Option : la copier), tire son bord droit pour l’allonger. Avec ⌘, glisse sur plusieurs notes pour les bouger ensuite d’un coup. Ou enregistre une piste au clavier MIDI : chaque note tombe sur le pas le plus proche.",
  "attention": "Enregistrer demande la Synchro et une lecture lancée depuis l’appli. Échap referme la vue.",
  "machine": "REC sur le FM-1 enregistre aussi ce que tu joues ici."
 },
 "plusieurs": {
  "titre": "Plusieurs notes à la fois",
  "quoi": "Glisse sur des notes pour les choisir, puis glisse l’une d’elles : elles bougent toutes. Option les copie, Suppr les efface, ⌘D les recopie juste après.",
  "essayer": "Sans ce bouton, garde ⌘ enfoncé et glisse. ⌘-clic ajoute ou retire une note, ⌘A les prend toutes.",
  "attention": "Tant qu’il est allumé, un clic ne pose pas de note. Échap l’éteint."
 },
 "pads": {
  "titre": "Pads de batterie",
  "quoi": "Les 16 sons de la batterie, à jouer à la souris ou avec la touche du Mac écrite sur chaque pad.",
  "essayer": "Clique en bas d’un pad pour frapper fort, en haut pour frapper doucement.",
  "attention": "Dans cette vue, les touches du Mac ne jouent plus de notes. Espace lance ou arrête la lecture.",
  "machine": "piste 4, les 27 touches"
 },
 "delay": {
  "titre": "Delay",
  "quoi": "Des échos calés sur le tempo. Ils sont réglés ici pour tout le morceau, et chaque piste choisit sa dose.",
  "essayer": "Monte Envoi Delay sur une carte de piste et joue. Puis monte Feedback : l’écho se répète plus longtemps.",
  "machine": "bouton FX, page DLY"
 },
 "reverb-chorus": {
  "titre": "Reverb et Chorus",
  "quoi": "La reverb place le son dans une pièce. Le chorus le dédouble et l’élargit.",
  "essayer": "Monte Envoi Reverb sur une carte de piste et joue. Puis monte Reverb Size : la pièce grandit.",
  "attention": "Rien ne s’entend tant qu’aucune piste n’en demande. Monte Envoi Reverb ou Envoi Chorus sur une carte.",
  "machine": "bouton FX, page REV/CHO"
 },
 "master": {
  "titre": "Master et tempo",
  "quoi": "Le tempo, et les effets posés sur tout le morceau. Dust le vieillit, Duck baisse les synthés à chaque grosse caisse.",
  "essayer": "Lance Lecture et tourne Filtre général : à gauche le son s’étouffe, à droite il s’amincit.",
  "attention": "Duck ne s’entend pas sans grosse caisse. Roll ne sert qu’en tenant ARP et une touche du FM-1.",
  "machine": "bouton GLO, pages GLOBAL et MASTER"
 },
 "cloud": {
  "titre": "Cloud",
  "quoi": "Découpe le son en petits grains et les rejoue en nuage, comme une traîne floue.",
  "essayer": "Monte Envoi et joue une note. Puis mets Freeze sur Activé : le nuage se fige et continue.",
  "attention": "Avec Densité au milieu, aucun grain ne sort. Tourne ce réglage à gauche ou à droite.",
  "machine": "bouton FX, pages CLOUD et CLOUD 2"
 },
 "texture": {
  "titre": "Texture",
  "quoi": "Ajoute un fond sonore sous le morceau, comme un vinyle ou la pluie. Il n’occupe aucune piste.",
  "essayer": "Mets Source sur Pluie et Quand sur Toujours : tu l’entends même à l’arrêt.",
  "machine": "bouton GLO, pages TEXTURE et TEXTURE 2"
 },
 "midi": {
  "titre": "MIDI",
  "quoi": "Relie le FM-1 à tes autres appareils : quel canal MIDI joue quelle piste, et qui donne le tempo.",
  "essayer": "Mets Plage de Bend à 12 et pousse la molette de pitch de ton clavier : la note monte d’une octave.",
  "attention": "L’appli règle elle-même Horloge et MIDI In. Si tu y touches, la synchro ou ton clavier peuvent s’arrêter.",
  "machine": "bouton GLO, pages MIDI, MIDI 2 et MIDI 3",
  "i": true
 },
 "harmonie": {
  "titre": "Suite d’accords",
  "quoi": "La suite d’accords que suivent les boucles du générateur. Ceux de tes touches se règlent dans Touches et gamme.",
  "essayer": "Mets Générateur sur Actif et lance Lecture. Change Progression : la boucle suit d’autres accords.",
  "attention": "Tonique générale et Gamme générale changent aussi les trois synthés.",
  "machine": "bouton SEQ, page HARMONY",
  "i": true
 },
 "tonalite": {
  "titre": "Tonalité du morceau",
  "quoi": "La note de base et la gamme des trois synthés. Le petit piano allume les notes qui tombent juste.",
  "essayer": "Choisis Mineur et la note La, puis joue les touches marquées sur le clavier du bas.",
  "attention": "Tes notes déjà écrites ne bougent pas, sauf celles du générateur. Pour les déplacer, clique Transposer aussi mes séquences.",
  "machine": "maintiens SEL et appuie sur une touche, elle devient la note de base",
  "i": true
 },
 "importer": {
  "titre": "Importer",
  "quoi": "Ajoute à la liste un fichier de sauvegarde ou de son. Rien ne change encore sur le FM-1.",
  "essayer": "Glisse un fichier sur la fenêtre, ou clique Importer un fichier…."
 },
 "exporter": {
  "titre": "Exporter",
  "quoi": "Crée un fichier avec l’état actuel du FM-1, ou avec le son de la piste choisie. Tu décides où le ranger sur le Mac.",
  "essayer": "Clique Exporter tout…, puis choisis un dossier."
 },
 "random": {
  "titre": "Random",
  "quoi": "Fabrique un son au hasard pour cette piste, avec le moteur choisi. L’appli le joue d’abord sans que tu l’entendes, et ne garde qu’un son juste, assez fort et sans saturation.",
  "essayer": "Lance la séquence, puis clique plusieurs fois. ⌘Z remet le son d’avant.",
  "attention": "Seul le son change : ni le volume, ni les effets, ni la gamme, ni la séquence."
 },
 "random-batterie": {
  "titre": "Random",
  "quoi": "Choisit un autre kit de batterie au hasard. ⌘Z remet le kit d’avant.",
  "attention": "Tes propres kits n’y sont pas. La séquence et le volume ne bougent pas."
 },
 "moteur-acid": {
  "titre": "Moteur Acid",
  "quoi": "Une basse façon TB-303, la petite machine des morceaux acid. Elle couine et glisse d’une note à l’autre.",
  "essayer": "Monte Resonance, puis tourne Cutoff en jouant : ça couine.",
  "attention": "Une seule note à la fois. Si le son s’éteint quand tu enchaînes les notes, mets Voix sur Mono.",
  "machine": "bouton EDIT, pages 303 et MORE"
 },
 "moteur-juno": {
  "titre": "Moteur Juno",
  "quoi": "Un synthé au son chaud, façon Juno-106. Il fait des nappes, des cuivres, des basses, des solos et des orgues.",
  "essayer": "Passe Chorus Juno de Coupé à Chorus I : le son s’élargit.",
  "machine": "bouton EDIT, pages DCO et VCF"
 },
 "moteur-elements": {
  "titre": "Moteur Elements",
  "quoi": "Imite un objet qu’on frappe, pince, frotte ou souffle : cloches, lames, archet, flûte, nappes sombres.",
  "essayer": "Mets Modèle sur Archet et tiens une note : elle chante tant que tu appuies.",
  "attention": "Archet, Souffle et Voix inquiétante (Ominous) ne jouent qu’une note à la fois. Pour un accord, prends Pincé.",
  "machine": "bouton EDIT, pages BODY et EXCT"
 },
 "moteur-plaits": {
  "titre": "Moteur Plaits",
  "quoi": "Le moteur à tout faire. Ses 24 modèles donnent des basses, des nappes, des cordes, des cloches ou des percussions.",
  "essayer": "Change Modèle, puis tourne Harmonics, Timbre et Morph en jouant. Leur effet dépend du modèle.",
  "machine": "bouton EDIT, pages TONE et MOD"
 },
 "moteur-batterie": {
  "titre": "Moteur Batterie",
  "quoi": "La boîte à rythmes : 16 sons, un par pad. Un kit les change tous d’un coup, et ceux des kits HEX se règlent un par un.",
  "essayer": "Change de Kit pendant la lecture : le rythme reste, les sons changent.",
  "machine": "potard PRESETS, piste 4 choisie"
 },
 "son": {
  "titre": "Où sort le son",
  "quoi": "Par le Mac, ou seulement par le casque branché au FM-1. Dans les deux cas, tout se règle d’ici.",
  "essayer": "Branche ton casque sur le FM-1, clique Casque FM-1, puis monte MASTER.",
  "attention": "Avec MASTER à zéro sur le FM-1, le Mac se tait aussi. Pour l’éviter, mets USB AUDIO sur FULL dans son menu.",
  "machine": "maintiens HOME pour ouvrir le menu, section AUDIO, KNOB 2, puis OCT− pour fermer"
 },
 "sortie": {
  "titre": "Sortie du son",
  "quoi": "Choisit l’appareil qui joue le son du FM-1. « Sortie du Mac » suit le choix fait dans macOS, les autres restent fixes.",
  "essayer": "Choisis ton casque ou tes enceintes dans Sortie du son."
 },
 "volume-mac": {
  "titre": "Écoute",
  "quoi": "Le volume du FM-1 sur le Mac, de 0 à 200 %. Il ne change rien dans la machine.",
  "essayer": "Si la barre dit Saturé, baisse Écoute. Si elle dit FM-1 à fond, baisse MASTER ou le Volume de la piste."
 },
 "micro": {
  "titre": "Micro",
  "quoi": "macOS prend le FM-1 pour un micro. Sans ton autorisation, aucun son n’arrive sur le Mac.",
  "essayer": "Si la barre affiche Micro refusé, clique dessus et autorise l’appli dans les réglages du Mac.",
  "attention": "Si macOS redemande l’accès, accepte, sinon tu n’entends plus rien."
 },
 "branchements": {
  "titre": "Branchements",
  "quoi": "Par où sort le son, et quel clavier MIDI joue sur le FM-1. L’appli choisit toute seule, ce menu sert à changer.",
  "essayer": "Ouvre Branchements et prends un autre appareil dans Sortie du son."
 },
 "clavier-midi": {
  "titre": "Clavier MIDI",
  "quoi": "Le clavier branché au Mac. L’appli envoie ses notes au FM-1.",
  "essayer": "Laisse Clavier MIDI sur Automatique : l’appli prend ton MiniLab s’il est branché.",
  "attention": "Branche-le en USB au Mac. Sur la prise MIDI du FM-1, l’appli ne le voit pas. Ses potards et faders ne servent pas ici."
 },
 "clavier-direct": {
  "titre": "Deux câbles",
  "quoi": "Pour un clavier relié au Mac en USB et au FM-1 par la prise MIDI. L’appli ne renvoie plus ses notes, elles ne sonnent qu’une fois.",
  "essayer": "Garde les deux câbles, allume l’interrupteur et joue. Le tempo et Enregistrer marchent toujours.",
  "attention": "Avec le seul câble USB, éteins-le : ton clavier ne ferait plus aucun son sur le FM-1."
 },
 "synchro": {
  "titre": "Synchro",
  "quoi": "Fait jouer ton clavier MIDI et le FM-1 au même tempo, celui du Mac.",
  "essayer": "Allume Synchro. Sur le MiniLab 3, tiens Shift et Arp une seconde, puis mets Sync sur Ext : son arpège suit.",
  "attention": "Le tempo se change alors dans l’appli. Éteinte, ton clavier garde le tempo du FM-1, mais plus le même départ.",
  "machine": "bouton GLO, page SYSTEM, réglage SYNC",
  "i": true
 },
 "tempo": {
  "titre": "Tempo",
  "quoi": "La vitesse du morceau, en battements par minute (BPM).",
  "essayer": "Tape 120 dans la case à côté de BPM, puis Entrée.",
  "machine": "potard SELECT, sur l’écran d’accueil"
 },
 "lecture": {
  "titre": "Lecture",
  "quoi": "Lance ou arrête les séquences des quatre pistes ensemble.",
  "essayer": "Pose quelques frappes sur la batterie, puis clique Lecture.",
  "attention": "Pendant la lecture, tu ne peux ni charger ni sauver une boucle. Arrête-la d’abord.",
  "machine": "bouton PLAY"
 },
 "mode-lecture": {
  "titre": "LOOP ou SONG",
  "quoi": "Ce que joue Lecture. LOOP : ta boucle, sans fin. SONG : toute la chanson, une fois.",
  "essayer": "Musique arrêtée, clique SONG, puis Lecture.",
  "attention": "Rien ne part au clic : le mode change, c’est tout.",
  "machine": "HOME, SAVE, puis OCT−"
 },
 "parties": {
  "titre": "Boucles A à D",
  "quoi": "Quatre boucles sauvées dans le FM-1. Il les garde même éteint.",
  "essayer": "Ouvre Chanson et sauve ta boucle dans A, B, C ou D.",
  "attention": "Charger une boucle remplace la tienne. ⌘Z la remet.",
  "i": true
 },
 "morceaux": {
  "titre": "Chanson",
  "quoi": "Tes boucles, leur ordre, et les chansons gardées sur le Mac.",
  "essayer": "Sauve ta boucle en A, puis ajoute A à la chanson."
 },
 "wav": {
  "titre": "Enregistrer le son",
  "quoi": "Fait un fichier WAV sur le Mac : ce que tu joues ou, sans rien jouer, ta chanson d’un coup et ta boucle piste par piste.",
  "essayer": "Ouvre WAV et clique La chanson, d’un coup. Avant et Après gardent des secondes où l’on entend la Texture.",
  "attention": "Ce n’est pas le bouton Enregistrer du séquenceur, qui écrit des notes dans la séquence."
 },
 "page-blanche": {
  "titre": "Page blanche",
  "quoi": "Tout repart comme sur un FM-1 neuf : sons de départ, aucune note, 90 BPM.",
  "essayer": "Garde d’abord ta boucle dans Chanson si tu veux la retrouver plus tard.",
  "machine": "SAVE > TOOLS > NEW"
 },
 "annuler": {
  "titre": "Annuler et rétablir",
  "quoi": "Revient sur ton dernier geste, ou refait celui que tu viens d’annuler.",
  "essayer": "Tourne un réglage, puis fais ⌘Z : il revient. ⇧⌘Z le refait.",
  "attention": "Un réglage retouché depuis sur le FM-1 garde sa nouvelle valeur."
 },
 "sauvegarder": {
  "titre": "Garder une version",
  "quoi": "Marque un moment auquel revenir, jamais effacé d’office. Le reste se garde déjà tout seul, sur le Mac et dans le FM-1.",
  "essayer": "Clique Garder une version avant de tenter quelque chose de risqué.",
  "attention": "Avant de débrancher, arrête la lecture et attends quelques secondes. « Gardé à » donne l’heure de la dernière copie."
 },
 "sauvegardes": {
  "titre": "Sauvegardes",
  "quoi": "Pour revenir en arrière : les versions que tu as marquées, et les copies que l’appli fait toute seule.",
  "essayer": "Ouvre Sauvegardes et cherche sous Automatiques l’heure à laquelle tu veux revenir.",
  "attention": "Restaurer remplace le contenu du FM-1. L’appli garde d’abord l’état présent. Arrête la lecture avant."
 },
 "processeur": {
  "titre": "Processeur",
  "quoi": "L’effort demandé au FM-1. Près de 100 %, il écourte des notes pour ne pas craquer.",
  "essayer": "Si des sons s’éteignent tout seuls, coupe une piste avec Mute.",
  "machine": "bouton GLO, page SYSTEM, réglage CPU"
 },
 "clavier": {
  "titre": "Clavier à l’écran",
  "quoi": "Montre les notes qui sonnent, et sert à jouer la piste choisie. Clique ou glisse sur les touches : plus tu cliques bas, plus c’est fort.",
  "essayer": "Joue aussi avec les touches du Mac. Le bouton Tout le clavier montre plus d’octaves. Le trait jaune marque les 27 touches du FM-1.",
  "attention": "Les réglages Accord et Calage ne changent rien ici. Joue alors sur les touches du FM-1.",
  "machine": "les 27 touches, avec OCT− et OCT+ pour changer d’octave"
 },
 "ecran": {
  "titre": "Écran simulé",
  "quoi": "Un double du FM-1, qui tourne sur le Mac. Ce que tu y règles part à la vraie machine, et ⌘Z l’annule.",
  "touches": "Sur les touches : pleine, celle que tu presses. Cerclée, la note qui sonne. Hachurée, l’une des deux, le FM-1 ne dit pas laquelle.",
  "essayer": "Clique un bouton pour ouvrir sa page. Un clic droit le garde enfoncé. Glisse un potard vers le haut ou le bas pour le tourner.",
  "attention": "Le vrai FM-1 peut afficher une autre page. Sur ce dessin, Enregistrer, Sauvegarde et MASTER ne font rien.",
  "i": true
 }
};

export const PAR_CLE = Object.fromEntries(PARAMETRES.map((p) => [p.cle, p]));
