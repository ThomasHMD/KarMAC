#!/usr/bin/env python3
"""Catalogue des paramètres du FM-1 (KARMA 3.1.6) : ihm/catalogue.js et docs/PARAMETRES.md.

Ids, pages, étiquettes, bornes, unités, listes et tables de formatage viennent des sources du firmware,
compilées telles quelles dans un petit programme hôte qui les imprime (ce que la commande DESC de l'éditeur
renverrait, plus les libellés dépendant d'un mode). Les textes français viennent de outils/textes.json.

  sh outils/sources-karma.sh <dossier hors synchro>    # une fois : sources KARMA et en-têtes générés
  python3 outils/catalogue.py <dossier>               # régénère les deux fichiers
  python3 outils/catalogue.py <dossier> --controle    # contrôle, et vérifie que les fichiers livrés sont à jour
"""
import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

RACINE = Path(__file__).resolve().parents[1]
VERSION = "3.1.6"
NOM_MAX = 22
ECRAN = re.compile(r"\{([^{}]*)\}")  # un nom affiché à l'écran, cité dans un texte de module

HARNAIS = r"""#include <stdio.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define __attribute__(x)
#define memset felucca_memset
#define memcpy felucca_memcpy
#define memcmp felucca_memcmp
#include "felucca_tables.h"
#include "libc.c"
#undef memset
#undef memcpy
#undef memcmp
static struct { volatile uint32_t notes, buttons; } fm1_in;
static void fm1_irq_off(void) {}
static void fm1_irq_on(void) {}
#include "core.h"
#include "engines.c"
#include "drums.c"
#include "params.c"
#include "voice.c"
#include "slicer.c"
#include "fx.c"
static void fm1_delay_ms(uint32_t ms) { (void)ms; }
#include "usb.c"
#include "midi_uart.c"
#if FELUCCA_ARRANGER
#include "arranger.c"
#endif
#include "seq.c"
static void js(const char *s){putchar('"');for(;s&&*s;s++){if(*s=='"'||*s=='\\')putchar('\\');putchar(*s);}putchar('"');}
static void desc(const param_desc_t *d){
    if(!d){printf("null");return;}
    printf("{\"etiquette\":");js(d->label);
    printf(",\"fmt\":%d,\"min\":%d,\"max\":%d,\"def\":%d,\"unite\":",d->fmt,d->min,d->max,d->def);js(d->unit?d->unit:"");
    printf(",\"noms\":[");
    if(d->names){ int n=0; if(d->fmt==F_ENUM){ for(int v=d->min;v<=d->max;v++){if(v>d->min)putchar(',');js(d->names[v]);} }
        else while(d->names[n]){if(n)putchar(',');js(d->names[n]);n++;} }
    printf("]}");
}
int main(void){
    printf("{\"P_COUNT\":%d,\"G_COUNT\":%d,\"P_E0\":%d,\"NENGINES\":%d,\"FMT\":[\"INT\",\"PCT\",\"BIPCT\",\"TIME\",\"LFOHZ\",\"CUTOFF\",\"DB\",\"SEMI\",\"ENUM\",\"BPM\",\"NOTE\",\"ONOFF\",\"OCT\",\"STEPS\",\"SWING\",\"FILT\"]",P_COUNT,G_COUNT,P_E0,(int)NENGINES);
    printf(",\"fmtv\":{\"INT\":%d,\"PCT\":%d,\"BIPCT\":%d,\"TIME\":%d,\"LFOHZ\":%d,\"CUTOFF\":%d,\"DB\":%d,\"SEMI\":%d,\"ENUM\":%d,\"BPM\":%d,\"NOTE\":%d,\"ONOFF\":%d,\"STEPS\":%d,\"SWING\":%d,\"FILT\":%d}",F_INT,F_PCT,F_BIPCT,F_TIME,F_LFOHZ,F_CUTOFF,F_DB,F_SEMI,F_ENUM,F_BPM,F_NOTE,F_ONOFF,F_STEPS,F_SWING,F_FILT);
    printf(",\"TP\":[");for(int i=0;i<P_COUNT;i++){if(i)putchar(',');desc(&TP[i]);}
    printf("],\"GP\":[");for(int i=0;i<G_COUNT;i++){if(i)putchar(',');desc(&GP[i]);}
    printf("],\"pages\":[");for(int i=0;i<(int)NPAGES;i++){const page_t*p=&PAGES[i];if(i)putchar(',');printf("{\"titre\":");js(p->title);
        printf(",\"scope\":%d,\"graph\":%d,\"ids\":[%d,%d,%d,%d]}",p->scope,p->graph,p->id[0],p->id[1],p->id[2],p->id[3]);}
    printf("],\"scopes\":{\"TRACK\":%d,\"GLOBAL\":%d,\"ENGINE\":%d}",SC_TRACK,SC_GLOBAL,SC_ENGINE);
    printf(",\"engines\":[");int first=1;
    for(uint32_t e=0;e<NENGINES;e++){const engine_t*en=ENGINES[e]; if(en==&ENG_GONE)continue; if(!first)putchar(',');first=0;
        uint32_t trkn= (e==ENGI_ACID||e==ENGI_JUNO)?0:e==ENGI_ELEM?1:2;
        printf("{\"numero\":%u,\"piste\":%u,\"nom\":",e,trkn);js(en->name);printf(",\"pages\":[");js(en->page_title[0]);putchar(',');js(en->page_title[1]);
        printf("],\"edit\":[");for(int k=0;k<8;k++){if(k)putchar(',');desc(&en->edit[k]);}
        printf("],\"modes\":[");
        track_t*t=&trk[trkn]; t->eng_req=e; t->engine=e; int nm=en->edit[0].fmt==F_ENUM&&strlen(en->edit[0].label)&&!strcmp(en->edit[0].label,"MODEL")?en->edit[0].max+1:0;
        for(int m=0;m<nm;m++){t->p[P_E0]=m;if(m)putchar(',');printf("[");for(int k=0;k<8;k++){if(k)putchar(',');const param_desc_t*d=en->desc?en->desc(t,k):0;desc(d);}printf("]");}
        printf("],\"presets\":[");for(uint32_t i=0;i<en->npresets;i++){if(i)putchar(',');js(en->presets[i].name);}
        printf("]}");}
    printf("],\"ins\":[");for(int ty=0;ty<9;ty++){if(ty)putchar(',');putchar('[');for(int k=0;k<3;k++){if(k)putchar(',');desc(ins_desc(ty,k));}putchar(']');}
    printf("],\"esync\":[");for(int k=0;k<3;k++){if(k)putchar(',');desc(&ESYNC_DESC[k]);}
    printf("],\"kit\":");desc(&DRUM_KIT_DESC);
    printf(",\"kitStyles\":[");for(int i=0;i<(int)DRUM_KITS;i++){if(i)putchar(',');js(DRUM_KIT_STYLES[i]);}
    printf("],\"hex\":[");for(int m=0;m<5;m++){song.g[G_HXMODEL]=m;if(m)putchar(',');putchar('[');for(int i=0;i<22;i++){if(i)putchar(',');desc(hex_desc(G_HXMODEL+i));}putchar(']');}
    printf("],\"hxbase\":%d",G_HXMODEL);
    printf(",\"slicer\":[");for(int i=0;i<16;i++){if(i)putchar(',');printf("%u",SL_PAT[i]);}
    printf("],\"TEMPS_MS_X10\":[");for(int i=0;i<128;i++)printf("%s%u",i?",":"",TIME_MS_X10[i]);
    printf("],\"LFO_HZ_X100\":[");for(int i=0;i<128;i++)printf("%s%u",i?",":"",LFO_HZ_X100[i]);
    printf("],\"COUPURE_HZ\":[");for(int i=0;i<128;i++)printf("%s%u",i?",":"",CUTOFF_HZ[i]);
    printf("],\"NIVEAU_DB_X10\":[");for(int i=0;i<128;i++)printf("%s%d",i?",":"",LEVEL_DB_X10[i]);
    printf("]}\n");return 0;}
"""


def lancer(cmd):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True)
    if r.returncode:
        sys.exit("échec : %s\n%s" % (" ".join(map(str, cmd))[:200], r.stderr[:3000]))
    return r.stdout


def extraire(karma, gen):
    """Compile le firmware (sans matériel) dans un dossier temporaire et renvoie ses tables."""
    for f in ("felucca_tables.h", "felucca_drumkits.h", "felucca_samples.h"):
        if not (gen / f).is_file():
            sys.exit("en-tête généré absent : %s (relancer outils/sources-karma.sh)" % (gen / f))
    tmp = Path(tempfile.mkdtemp(prefix="fm1-catalogue-"))
    try:
        (tmp / "dump.c").write_text(HARNAIS)
        objs = []
        for src in sorted((karma / "firmware" / "mi").rglob("*.cc")):
            obj = tmp / (str(src.relative_to(karma)).replace("/", "_") + ".o")
            lancer(["c++", "-O1", "-w", "-std=c++11", "-DTEST", "-ffp-contract=off", "-fno-exceptions", "-fno-rtti",
                    "-I", karma / "firmware" / "mi", "-c", src, "-o", obj])
            objs.append(obj)
        lancer(["ar", "rcs", tmp / "libplx.a", *objs])
        lancer(["cc", "-O1", "-w", "-I", gen, "-I", karma / "firmware" / "src", "-o", tmp / "dump", tmp / "dump.c",
                tmp / "libplx.a", "-lc++", "-lm"])
        return json.loads(lancer([tmp / "dump"]))
    finally:
        shutil.rmtree(tmp)


def enum_core(karma, premier):
    """Symboles d'une énumération de core.h (compte indépendant du programme compilé)."""
    src = (karma / "firmware" / "src" / "core.h").read_text()
    bloc = src[src.index(premier + ",") :]
    bloc = re.sub(r"/\*.*?\*/", "", bloc[: bloc.index("}")], flags=re.S)
    return [x.strip() for x in bloc.split(",") if x.strip() and not x.strip().endswith("_COUNT")]


def categories_guide(karma):
    """Catégorie (BASS, PAD, ...) de chaque son d'usine, depuis le tableau « The sound bank » du guide."""
    cat = {}
    for ligne in (karma / "GUIDE.md").read_text().splitlines():
        m = re.match(r"\| \*\*(ACID|JUNO|ELEMENTS|PLAITS)\*\*[^|]*\| (.*) \|$", ligne)
        if m and ":" in m.group(2):
            for bloc in m.group(2).split(" · "):
                nom, _, liste = bloc.partition(": ")
                for son in liste.split(", "):
                    cat[(m.group(1), son.strip())] = nom.strip()
    return cat


class Cat:
    def __init__(self, dump, textes):
        self.d, self.t = dump, textes
        self.fmt = {v: k for k, v in dump["fmtv"].items()}
        self.erreurs = []

    def err(self, m):
        self.erreurs.append(m)

    # -- listes et formats --------------------------------------------------------------------
    def libelle(self, cle, brut, cle_moteur=None):
        for table in (self.t["libellesMoteurs"].get(cle_moteur, {}), self.t["libellesParCle"].get(cle, {}), self.t["libelles"]):
            if brut in table:
                return table[brut]
        self.err("libellé manquant : %s « %s »" % (cle_moteur or cle, brut))
        return brut

    def figure(self, brut):
        """Valeurs de note d'Env Sync : 1/4D, 1/16T, 2BAR..."""
        if brut == "0":
            return "Instantané"
        m = re.fullmatch(r"(\d+)BAR", brut)
        if m:
            return "%s mesures" % m.group(1)
        m = re.fullmatch(r"1/(\d+)([TD]?)", brut)
        noms = {"1": "Ronde", "2": "Blanche", "4": "Noire", "8": "Croche", "16": "Double croche",
                "32": "Triple croche", "64": "Quadruple croche"}
        if not m:
            self.err("valeur de note inconnue : " + brut)
            return brut
        return noms[m.group(1)] + {"T": " triolet", "D": " pointée", "": ""}[m.group(2)]

    def description(self, cle, x, cle_moteur=None, special=None):
        """Champs tirés d'un param_desc_t : bornes, format, valeurs."""
        sorte = self.fmt[x["fmt"]]
        out = {"min": x["min"], "max": x["max"], "def": x["def"]}
        noms = x["noms"]
        if noms:
            if sorte == "ENUM":
                out["format"] = {"sorte": "liste"}
                out["valeurs"] = [{"v": x["min"] + i, "brut": b, "libelle": self.libelle(cle, b, cle_moteur)}
                                  for i, b in enumerate(noms)]
            else:                                   # F_INT à noms : la plage est découpée en parts égales
                n, etendue = len(noms), x["max"] - x["min"] + 1
                out["format"] = {"sorte": "tranches", "n": n}
                def lib(b):
                    if special == "note":
                        return self.figure(b)
                    if special == "bits":
                        return "1 bit" if b == "1" else b + " bits"
                    if special == "hz":
                        return (b[:-1].replace(".", ",") + " kHz") if b.endswith("k") else b + " Hz"
                    return self.libelle(cle, b, cle_moteur)
                out["valeurs"] = [{"v": x["min"] + (i * etendue + n - 1) // n, "brut": b, "libelle": lib(b)}
                                  for i, b in enumerate(noms)]
            return out
        f = {"PCT": {"sorte": "pourcent", "sur": x["max"]}, "BIPCT": {"sorte": "pourcent_bipolaire", "sur": 64},
             "TIME": {"sorte": "table", "table": "TEMPS_MS_X10", "diviseur": 10, "unite": "ms"},
             "LFOHZ": {"sorte": "table", "table": "LFO_HZ_X100", "diviseur": 100, "unite": "Hz"},
             "CUTOFF": {"sorte": "table", "table": "COUPURE_HZ", "diviseur": 1, "unite": "Hz"},
             "DB": {"sorte": "table", "table": "NIVEAU_DB_X10", "diviseur": 10, "unite": "dB", "zero": "Coupé"},
             "SEMI": {"sorte": "entier", "signe": True, "unite": "demi-tons"}, "BPM": {"sorte": "entier", "unite": "BPM"},
             "NOTE": {"sorte": "note"}, "STEPS": {"sorte": "entier", "unite": "pas"}, "SWING": {"sorte": "entier"},
             "FILT": {"sorte": "filtre"}, "INT": {"sorte": "entier"}}.get(sorte)
        if not f:
            self.err("format non prévu : %s %s" % (cle, sorte))
            f = {"sorte": "entier"}
        if sorte == "NOTE":
            noms_notes = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
            out["valeurs"] = [{"v": i, "brut": b, "libelle": self.libelle(cle, b)} for i, b in enumerate(noms_notes)]
        unites = {"piste.SEL 2.STRUM": {"unite": "ms par note", "signe": True},
                  "global.GLOBAL.TUNE": {"unite": "cents", "signe": True}, "piste.ARP.OCT": {"unite": "octaves"},
                  "piste.-.TRIM": {"sorte": "demi_db", "unite": "dB"},
                  # la machine affiche v*100/127 tronqué (ui_studio.c), pas la valeur brute
                  "global.DRUMS.LVL": {"sorte": "pourcent", "sur": 127, "unite": "%", "tronque": True}}
        f.update(unites.get(cle, {}))
        out["format"] = f
        return out

    def genre(self, x, cle):
        if x["etiquette"] == "-":
            return "inutilisé"
        if x["noms"] == ["--", "GO"]:
            return "action"
        if x["noms"] and len(x["noms"]) == 2:
            return "bascule"
        if x["noms"] or self.fmt[x["fmt"]] == "NOTE":   # une tonique se choisit dans un menu, comme sa gamme
            return "liste"
        if x["min"] < 0 or self.fmt[x["fmt"]] in ("BIPCT", "FILT"):
            return "bipolaire"
        return "bouton"

    def texte(self, t, extra=("type", "effet")):
        return {k: t[k] for k in ("nom", "nomLong", "aide", "source", *extra) if k in t}

    # -- construction -------------------------------------------------------------------------
    def construire(self, karma):
        d, t = self.d, self.t
        # kits : noms complets de textes.json, sinon le nom de la machine (casse de titre pour un mot seul)
        t["libellesMoteurs"]["BATTERIE:KIT"] = {b: t["kits"].get(b, b.title() if b.isalpha() else b) for b in d["kit"]["noms"]}
        syms_p, syms_g = enum_core(karma, "P_LEVEL"), enum_core(karma, "G_BPM")
        if len(syms_p) != d["P_COUNT"] or len(syms_g) != d["G_COUNT"]:
            self.err("core.h (%d, %d) et firmware compilé (%d, %d) divergent" % (len(syms_p), len(syms_g), d["P_COUNT"], d["G_COUNT"]))
        pages = {}
        for p in d["pages"]:
            if p["scope"] in (d["scopes"]["TRACK"], d["scopes"]["GLOBAL"]):
                for i in p["ids"]:
                    if i != 255:
                        pages.setdefault((p["scope"], i), p["titre"])
        pages[(d["scopes"]["TRACK"], 0)] = "-"
        params, textes_vus = [], set()
        for portee, scope, table, fin in (("piste", "TRACK", d["TP"], d["P_E0"]), ("global", "GLOBAL", d["GP"], d["G_COUNT"])):
            for i in range(fin):
                x = table[i]
                page = pages.get((d["scopes"][scope], i), "-")
                cle = "%s.%s.%s" % (portee, page, x["etiquette"])
                tx = t["params"].get(cle)
                if not tx:
                    self.err("texte manquant : " + cle)
                    tx = {"nom": x["etiquette"], "nomLong": x["etiquette"], "aide": "", "source": ""}
                textes_vus.add(cle)
                e = {"cle": cle, "portee": portee, "id": i, "page": page, "etiquette": x["etiquette"],
                     "symbole": (syms_p if portee == "piste" else syms_g)[i]}
                e.update(self.texte(tx, ()))
                e["type"] = tx.get("type") or self.genre(x, cle)
                if cle == "global.-.ENG":
                    moteurs = sorted(d["engines"], key=lambda m: m["numero"])
                    e.update({"min": x["min"], "max": x["max"], "def": x["def"], "format": {"sorte": "liste"},
                              "valeurs": [{"v": m["numero"], "brut": m["nom"], "libelle": m["nom"].title(), "piste": m["piste"]} for m in moteurs]})
                elif cle == "global.SYSTEM.CPU":
                    e.update({"min": 0, "max": 0, "def": 0, "format": {"sorte": "lecture"}})
                else:
                    e.update(self.description(cle, x))
                if "effet" in tx:
                    e["effet"] = tx["effet"]
                if e["type"] == "action" and "effet" not in e:
                    self.err("action sans effet décrit : " + cle)
                if cle in t["porteeReelle"]:
                    e["porteeReelle"] = t["porteeReelle"][cle]
                if cle in t["notes"]:
                    e["note"] = t["notes"][cle]
                params.append(e)
        for cle in t["params"]:
            if cle not in textes_vus:
                self.err("texte sans paramètre : " + cle)
        par_cle = {p["cle"]: p for p in params}

        # moteurs jouables et batterie
        moteurs, cat = {}, categories_guide(karma)
        liste = [dict(m) for m in sorted(d["engines"], key=lambda m: (m["piste"], m["numero"] != 14))]
        liste.append({"nom": "BATTERIE", "numero": None, "piste": 3, "pages": ["KIT", "KIT"],
                      "edit": [d["kit"]] + [{"etiquette": "-", "fmt": d["fmtv"]["INT"], "min": 0, "max": 0, "def": 0, "noms": []}] * 7,
                      "modes": [], "presets": []})
        for m in liste:
            nom, cles = m["nom"], []
            for k, x in enumerate(m["edit"]):
                page = "EDIT %d" % (1 + k // 4)
                et = x["etiquette"]
                cle = "piste.%s.%s.%s" % (page, et, nom)
                if cle in par_cle:
                    cle += "#%d" % k
                tx = t["moteurs"].get(nom, {}).get(et)
                if not tx:
                    self.err("texte moteur manquant : %s %s" % (nom, et))
                    tx = {"nom": et, "nomLong": et, "aide": "", "source": ""}
                e = {"cle": cle, "portee": "piste", "id": d["P_E0"] + k, "moteur": nom, "page": page,
                     "pageEcran": m["pages"][k // 4], "etiquette": et, "symbole": "P_E%d" % k}
                e.update(self.texte(tx, ()))
                e["type"] = tx.get("type") or self.genre(x, cle)
                e.update(self.description(cle, x, "%s:%s" % (nom, et)))
                if nom == "BATTERIE" and k == 0:
                    for v in e["valeurs"]:
                        v["style"] = d["kitStyles"][v["v"]]
                params.append(e)
                par_cle[cle] = e
                cles.append(cle)
            modes = m["modes"]
            modele = cles[0]
            for k in range(8):
                groupes = {}
                for val, ligne in enumerate(modes):
                    x = ligne[k]
                    if x:
                        groupes.setdefault(json.dumps(x, sort_keys=True), []).append(val)
                for brut, vals in groupes.items():
                    x = json.loads(brut)
                    tx = t["moteurs"].get(nom, {}).get(x["etiquette"])
                    if not tx:
                        self.err("texte de variante manquant : %s %s" % (nom, x["etiquette"]))
                        continue
                    v = {"si": {"cle": modele, "valeurs": vals}, "etiquette": x["etiquette"]}
                    v.update(self.texte(tx))
                    v.setdefault("type", self.genre(x, cles[k]))
                    v.update(self.description(cles[k], x, "%s:%s" % (nom, x["etiquette"])))
                    par_cle[cles[k]].setdefault("variantes", []).append(v)
            sons = []
            for i, s in enumerate(m["presets"]):
                sons.append({"n": i, "brut": s, "nom": t["sons"].get(s, s.title()), "categorie": cat.get((nom, s), "")})
                if (nom, s) not in cat:
                    self.err("son absent du guide : %s %s" % (nom, s))
            moteurs[nom] = {"numero": m["numero"], "pistes": [m["piste"]], "pages": m["pages"], "cles": cles, "sons": sons}

        # variantes : Env Sync
        esync = "piste.ENV DEST.ESYNC"
        for k, cle in enumerate(("piste.ENV.ATK", "piste.ENV.DEC", "piste.ENV.REL")):
            base = par_cle[cle]
            v = {"si": {"cle": esync, "valeurs": [1]}, "etiquette": base["etiquette"], "nom": base["nom"],
                 "nomLong": base["nomLong"] + " (valeur de note)", "aide": base["aide"], "source": "GUIDE §16 ; params.c ESYNC_NAMES", "type": "liste"}
            v.update(self.description(cle, d["esync"][k], special="note"))
            base["variantes"] = [v]
        # variantes : Insert A B C
        for k, cle in enumerate(("piste.INSERT.INS A", "piste.INSERT.INS B", "piste.INSERT.INS C")):
            for types in ((1, 2, 3, 4), (5,), (6, 7, 8)):
                x = d["ins"][types[0]][k]
                et = x["etiquette"]
                tx = t["variantes"].get("INSERT.MOD." + et if types[0] == 6 and et == "RATE" else "INSERT." + et)
                if not tx:
                    self.err("texte insert manquant : " + et)
                    continue
                v = {"si": {"cle": "piste.INSERT.INSRT", "valeurs": list(types)}, "etiquette": et, "type": "liste" if x["noms"] else "bouton"}
                v.update(self.texte(tx))
                v.update(self.description(cle, x, special="bits" if et == "BITS" else "hz" if x["noms"] else None))
                par_cle[cle].setdefault("variantes", []).append(v)
        # variantes : batterie HEX selon le modèle
        base_hx = d["hxbase"]
        for i in range(22):
            e = next(p for p in params if p["portee"] == "global" and p["id"] == base_hx + i)
            groupes = {}
            for modele in range(5):
                x = d["hex"][modele][i]
                if x != d["GP"][base_hx + i]:
                    groupes.setdefault(json.dumps(x, sort_keys=True), []).append(modele)
            for brut, vals in groupes.items():
                x = json.loads(brut)
                meme = x["etiquette"] == e["etiquette"]
                tx = e if meme else t["variantes"].get("HEX." + x["etiquette"])
                if not tx:
                    self.err("texte HEX manquant : " + x["etiquette"])
                    continue
                v = {"si": {"cle": "global.HEX OSC.MODEL", "valeurs": vals}, "etiquette": x["etiquette"]}
                v.update(self.texte(tx, ()))
                v["type"] = self.genre(x, e["cle"])
                v.update(self.description(e["cle"], x))
                e.setdefault("variantes", []).append(v)

        # groupes et ordre
        place = {}
        for g in t["groupes"]:
            cles = list(g["cles"])
            if g["id"] == "moteur":
                cles = [c for m in moteurs.values() for c in m["cles"]]
            for n, c in enumerate(cles):
                if c not in par_cle:
                    self.err("groupe %s : clé inconnue %s" % (g["id"], c))
                    continue
                if c in place:
                    self.err("clé dans deux groupes : " + c)
                place[c] = (g["id"], par_cle[c]["id"] - d["P_E0"] if g["id"] == "moteur" else n)
                if par_cle[c]["portee"] != g["portee"]:
                    self.err("portée et groupe incohérents : " + c)
        groupes = []
        for p in params:
            if p["cle"] not in place:
                self.err("paramètre sans groupe : " + p["cle"])
                place[p["cle"]] = ("", 0)
            p["groupe"], p["ordre"] = place[p["cle"]]
        for g in t["groupes"]:
            groupes.append({"id": g["id"], "nom": g["nom"], "portee": g["portee"],
                            "cles": [p["cle"] for p in sorted(params, key=lambda q: q["ordre"]) if p["groupe"] == g["id"]]})

        # dépendances
        deps = [dict(x) for x in t["dependances"]]
        for x in t["dependancesMoteur"]:
            deps.append({"cles": x["cles"], "si": "moteur", "valeurs": [x["moteur"]], "effet": x["effet"], "raison": x["raison"], "source": x["source"]})
        batterie = set(t["parametresBatterie"])
        hors = [p["cle"] for p in params if p["portee"] == "piste" and "moteur" not in p and p["cle"] not in batterie]
        deps.append({"cles": hors, "si": "moteur", "valeurs": ["BATTERIE"], "effet": "sans effet",
                     "raison": "La piste de batterie n’utilise pas ce réglage (volume et envois : groupe Batterie).",
                     "source": "params.c page_for_drum ; fx.c ; GUIDE §16"})
        for x in deps:
            for c in x["cles"] + ([x["si"]] if x["si"] != "moteur" else []):
                if c not in par_cle:
                    self.err("dépendance : clé inconnue " + c)

        motifs = ["".join("x" if m >> i & 1 else "." for i in range(16)) for m in d["slicer"]]
        meta = {"firmware": VERSION, "pCount": d["P_COUNT"], "gCount": d["G_COUNT"], "pE0": d["P_E0"],
                "nEngines": d["NENGINES"], "notes": [
                    "Les ids ne valent que pour la 3.1.6 : vérifier INFO, P_COUNT et G_COUNT, sinon afficher l’étiquette brute de DESC.",
                    "DESC (USB) renvoie toujours l’étiquette de base d’un moteur ; les libellés d’un mode (variantes) ne sont que sur l’écran de la machine.",
                    "Formats : table[v] / diviseur ; pourcent = arrondi(v*100/sur) ; pourcent_bipolaire = v*100/sur tronqué vers zéro, signé ; "
                    "tranches = valeurs[plancher((v-min)*n/(max-min+1))] ; filtre : 0 = coupé, v<0 passe-bas arrondi(-v*100/64) %, "
                    "v>0 passe-haut arrondi(v*100/63) % ; demi_db = v/2 dB."]}
        return {"META": meta, "GROUPES": groupes, "PARAMETRES": params, "MOTEURS": moteurs, "DEPENDANCES": deps,
                "MOTIFS_SLICER": motifs, "TABLES": {k: d[k] for k in ("TEMPS_MS_X10", "LFO_HZ_X100", "COUPURE_HZ", "NIVEAU_DB_X10")},
                # du préféré au plus serré : l'écran ne les montre que si le nom complet ne tient pas sur une ligne
                "COURTS": self.t.get("courts", {}),
                # l'aide des modules : « source » reste dans textes.json, les {noms d'écran} perdent leur balise
                "MODULES": {k: {c: (ECRAN.sub(r"\1", v) if isinstance(v, str) else v) for c, v in m.items() if c != "source"}
                            for k, m in t["modules"].items()}}


def rendre_js(cat):
    lignes = ["// Fichier généré par outils/catalogue.py (textes : outils/textes.json). Ne pas modifier à la main.",
              "// SPDX-License-Identifier: GPL-3.0-only (étiquettes et tables issues du firmware KARMA %s)" % VERSION, ""]
    for nom, val in cat.items():
        if isinstance(val, list) and val and isinstance(val[0], (dict, str)):
            corps = "[\n" + "".join("  %s,\n" % json.dumps(v, ensure_ascii=False) for v in val) + "]"
        else:
            corps = json.dumps(val, ensure_ascii=False, indent=1)
        lignes.append("export const %s = %s;\n" % (nom, corps))
    lignes.append("export const PAR_CLE = Object.fromEntries(PARAMETRES.map((p) => [p.cle, p]));\n")
    return "\n".join(lignes)


def resume(p, tables):
    """Plage telle qu'elle s'affiche (mêmes règles que META.notes)."""
    if p.get("valeurs"):
        v = [x["libelle"] for x in p["valeurs"]]
        return ", ".join(v) if len(v) <= 12 else "%s, ... %s (%d valeurs)" % (", ".join(v[:4]), v[-1], len(v))
    f, lo, hi = p["format"], p["min"], p["max"]
    s, unite = f["sorte"], f.get("unite", "")
    nb = lambda x: ("%g" % x).replace(".", ",")
    if s == "table":
        vals = [nb(tables[f["table"]][v] / f["diviseur"]) for v in (lo, hi)]
        if f.get("zero") and lo == 0:
            vals[0] = f["zero"]
        return "%s à %s %s" % (vals[0], vals[1], unite)
    if s == "pourcent":
        return "%d à %d %%" % ((lo * 100 + f["sur"] // 2) // f["sur"], (hi * 100 + f["sur"] // 2) // f["sur"])
    if s == "pourcent_bipolaire":
        return "%+d à %+d %%" % (int(lo * 100 / f["sur"]), int(hi * 100 / f["sur"]))
    if s == "filtre":
        return "passe-bas 100 % / coupé / passe-haut 100 %"
    if s == "demi_db":
        return "%s à %s dB" % (nb(lo / 2), nb(hi / 2))
    return ("%s à %s %s" % (("%+d" if f.get("signe") else "%d") % lo, ("%+d" if f.get("signe") else "%d") % hi, unite)).strip()


def rendre_md(cat):
    par_cle = {p["cle"]: p for p in cat["PARAMETRES"]}
    esc = lambda s: str(s).replace("|", "\\|")
    out = ["# Paramètres du FM-1 (KARMA %s)" % VERSION, "",
           "Généré par `python3 outils/catalogue.py` ; les textes se modifient dans [`outils/textes.json`](../outils/textes.json).", ""]
    for g in cat["GROUPES"]:
        out += ["## %s (%s)" % (g["nom"], g["portee"]), "",
                "| Nom | Machine | Moteur | id | Type | Valeurs ou plage | Ce qu'on entend |", "|---|---|---|---|---|---|---|"]
        for c in g["cles"]:
            p = par_cle[c]
            noms = [v["nom"] for v in p.get("variantes", []) if v["nom"] != p["nom"]]
            aide = p["aide"] + (" Action : " + p["effet"] if "effet" in p else "") + (" " + p["note"] if "note" in p else "")
            if noms:
                aide += " Selon le mode : " + ", ".join(dict.fromkeys(noms)) + "."
            out.append("| %s | %s | %s | %s | %s | %s | %s |" % tuple(map(esc, (
                p["nom"], p["etiquette"], p.get("moteur", ""), p["id"], p["type"],
                "" if p["type"] in ("inutilisé", "lecture seule", "action") else resume(p, cat["TABLES"]), aide))))
        out.append("")
    out += ["## Dépendances", "", "| Quand | Réglages | Effet | Pourquoi |", "|---|---|---|---|"]
    for x in cat["DEPENDANCES"]:
        if x["si"] == "moteur":
            quand = "moteur " + ", ".join(x["valeurs"])
        else:
            vals = {v["v"]: v["libelle"] for v in par_cle[x["si"]].get("valeurs", [])}
            quand = "%s = %s" % (par_cle[x["si"]]["nom"], ", ".join(vals.get(v, str(v)) for v in x["valeurs"]))
        out.append("| %s | %s | %s | %s |" % tuple(map(esc, (quand, ", ".join(par_cle[c]["nom"] for c in x["cles"]), x["effet"], x["raison"]))))
    out += ["", "## Modules", "", "L'aide au survol des titres et des boutons (« i » : repère affiché à l'écran).", ""]
    for k, m in cat["MODULES"].items():
        out += ["### %s (`%s`%s)" % (m["titre"], k, ", « i »" if m.get("i") else ""), ""]
        out += ["- %s : %s" % (nom, m[champ]) for champ, nom in (("quoi", "À quoi ça sert"), ("essayer", "Pour essayer"),
                ("attention", "Attention"), ("machine", "Sur la machine")) if champ in m]
        out.append("")
    out += ["## Sons d'usine", ""]
    for nom, m in cat["MOTEURS"].items():
        if m["sons"]:
            out.append("- **%s** : %s" % (nom, ", ".join("%s (%s)" % (s["nom"], s["categorie"]) for s in m["sons"])))
    return "\n".join(out) + "\n"


# Le contrat des infobulles et repères « i » : identifiants, repères « i », longueurs.
MODULES_PISTE = "enveloppe lfo voix arpege gamme slicer insert generateur acid sequence"
MODULES_BATTERIE = "hex modulation transitoire filtre-hex finition gen-batterie sequence-batterie"
MODULES_COMMUNS = "delay reverb-chorus master cloud texture midi harmonie"
MODULES_BARRE = ("son sortie volume-mac micro branchements clavier-midi clavier-direct synchro tempo lecture parties annuler sauvegarder "
                 "sauvegardes processeur clavier ecran tonalite importer exporter morceaux page-blanche")
MODULES_SEQUENCEUR = ("sequenceur pads pas-velocite pas-niveau pas-repetitions pas-decalage pas-condition pas-verrou pas-ecrire "
                      "pas-accent pas-glisse pas-liaison")
MODULES_I = set("voix slicer generateur acid hex gen-batterie harmonie midi ecran synchro parties tonalite".split())
LONGUEURS = {"quoi": 170, "touches": 130, "essayer": 130, "attention": 130}


def noms_ecran(cat):
    """Tout ce que l'écran peut afficher : textes écrits dans les composants, noms et valeurs du catalogue."""
    noms = set()
    for f in sorted((RACINE / "ihm" / "composants").glob("*.js")):
        for x in re.findall(r"'((?:[^'\\\n]|\\.)*)'", f.read_text()):
            noms.add(re.sub(r"^[^\w]+ ", "", x))        # « ▶ Lecture » s'affiche avec son signe
    for p in cat["PARAMETRES"]:
        for q in [p] + p.get("variantes", []):
            noms.add(q["nom"])
            noms.update(v["libelle"] for v in q.get("valeurs", []))
    return noms


def controler_modules(cat, c):
    moteurs = " ".join("moteur-" + m.lower() for m in cat["MOTEURS"])
    attendus = " ".join((MODULES_PISTE, MODULES_BATTERIE, MODULES_COMMUNS, moteurs, MODULES_BARRE, MODULES_SEQUENCEUR)).split()
    modules = c.t["modules"]
    for k in attendus:
        if k not in modules:
            c.err("module sans texte : " + k)
    for k in modules:
        if k not in attendus:
            c.err("module inconnu : " + k)
    marques = {k for k, m in modules.items() if m.get("i")}
    if marques != MODULES_I:
        c.err("repères « i » différents de la liste attendue : %s" % sorted(marques ^ MODULES_I))
    noms = noms_ecran(cat)
    for k, m in modules.items():
        for champ in ("titre", "quoi", "source"):
            if not m.get(champ):
                c.err("module %s : %s vide" % (k, champ))
        for champ, v in m.items():
            if champ in ("i", "source"):
                continue
            nu = ECRAN.sub(r"\1", v)
            if len(nu) > LONGUEURS.get(champ, 10 ** 6):
                c.err("module %s : %s trop long (%d > %d)" % (k, champ, len(nu), LONGUEURS[champ]))
            if "{" in nu or "}" in nu:
                c.err("module %s : accolades mal fermées dans %s" % (k, champ))
            if any(x in nu for x in (";", "—", "'")):
                c.err("module %s : point-virgule, tiret cadratin ou apostrophe droite dans %s" % (k, champ))
            for cite in ECRAN.findall(v):
                if cite not in noms:
                    c.err("module %s : « %s » (%s) n'est affiché nulle part" % (k, cite, champ))
        if len(re.findall(r"[.!?](?:\s|$)", ECRAN.sub(r"\1", m.get("quoi", "")))) > 2:
            c.err("module %s : plus de deux phrases dans quoi" % k)
    print("%d modules, %d avec un « i »" % (len(modules), len(marques)))


def controler(cat, c, sorties):
    """Contrôles de la liste du brief. Les erreurs s'ajoutent à c.erreurs."""
    params = cat["PARAMETRES"]
    meta = cat["META"]
    cles = [p["cle"] for p in params]
    if len(cles) != len(set(cles)):
        c.err("clés en double : %s" % sorted({k for k in cles if cles.count(k) > 1}))
    ids = lambda f: sorted(p["id"] for p in params if f(p))
    if ids(lambda p: p["portee"] == "piste" and "moteur" not in p) != list(range(meta["pE0"])):
        c.err("ids de piste : manquants ou en double")
    if ids(lambda p: p["portee"] == "global") != list(range(meta["gCount"])):
        c.err("ids globaux : manquants ou en double")
    for nom in cat["MOTEURS"]:
        if ids(lambda p: p.get("moteur") == nom) != list(range(meta["pE0"], meta["pCount"])):
            c.err("ids du moteur %s : manquants ou en double" % nom)
    identiques = []
    for p in params:
        for q in [p] + p.get("variantes", []):
            if len(q["nom"]) > NOM_MAX:
                c.err("nom trop long (%d) : %s « %s »" % (len(q["nom"]), p["cle"], q["nom"]))
            if q["nom"].casefold() == q["etiquette"].casefold() and q["etiquette"] != "-":
                identiques.append((p["cle"], q["etiquette"]))
                if q["etiquette"] not in c.t["justifications"]:
                    c.err("nom identique à l'abréviation sans justification : %s « %s »" % (p["cle"], q["nom"]))
            for champ in ("nom", "nomLong", "aide", "source"):
                if not q.get(champ):
                    c.err("%s vide : %s" % (champ, p["cle"]))
            if q.get("format", {}).get("sorte") in ("liste", "tranches"):
                vals = q.get("valeurs") or []
                if not vals or any(not v["libelle"] for v in vals):
                    c.err("liste sans libellés : " + p["cle"])
                if q["format"]["sorte"] == "liste" and p["cle"] != "global.-.ENG" and len(vals) != q["max"] - q["min"] + 1:
                    c.err("liste incomplète : " + p["cle"])
    controler_modules(cat, c)
    ref = RACINE / "essais" / "reference.json"
    if ref.is_file():
        fw = json.loads(ref.read_text())["firmware"]
        if not fw.endswith(VERSION):
            c.err("la machine sauvegardée est en %s, pas en %s" % (fw, VERSION))
    for chemin, contenu in sorties:
        if not chemin.is_file() or chemin.read_text() != contenu:
            c.err("fichier livré pas à jour : %s (relancer sans --controle)" % chemin.relative_to(RACINE))
    communs = sum(1 for p in params if p["portee"] == "piste" and "moteur" not in p)
    print("%d paramètres de piste communs, %d globaux, %d de moteur (%s), %d variantes, %d dépendances, %d groupes, %d sons"
          % (communs, sum(p["portee"] == "global" for p in params), sum("moteur" in p for p in params),
             " ".join(cat["MOTEURS"]), sum(len(p.get("variantes", [])) for p in params), len(cat["DEPENDANCES"]),
             len(cat["GROUPES"]), sum(len(m["sons"]) for m in cat["MOTEURS"].values())))
    print("noms identiques à l'étiquette (justifiés ou en erreur) : %d" % len(identiques))


def main():
    a = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    a.add_argument("dossier", type=Path, nargs="?", help="dossier préparé par outils/sources-karma.sh")
    a.add_argument("--controle", action="store_true")
    o = a.parse_args()
    d = o.dossier
    if not d or not (d / "karma" / "firmware").is_dir() or not (d / "gen" / "felucca_tables.h").is_file():
        sys.exit("sources KARMA absentes%s. Lancer d'abord : sh outils/sources-karma.sh <dossier hors synchro>\n"
                 "puis : python3 outils/catalogue.py <ce dossier>%s"
                 % (" dans %s" % d if d else "", " --controle" if o.controle else ""))
    karma, gen = d.resolve() / "karma", d.resolve() / "gen"
    textes = json.loads((RACINE / "outils" / "textes.json").read_text())
    c = Cat(extraire(karma, gen), textes)
    cat = c.construire(karma)
    sorties = [(RACINE / "ihm" / "catalogue.js", rendre_js(cat)), (RACINE / "docs" / "PARAMETRES.md", rendre_md(cat))]
    if o.controle:
        controler(cat, c, sorties)
    else:
        for chemin, contenu in sorties:
            chemin.parent.mkdir(parents=True, exist_ok=True)
            chemin.write_text(contenu)
            print("écrit : %s" % chemin)
    erreurs = list(dict.fromkeys(c.erreurs))
    for m in erreurs:
        print("ERREUR " + m)
    print("%d erreur(s)" % len(erreurs))
    sys.exit(1 if erreurs else 0)


if __name__ == "__main__":
    main()
