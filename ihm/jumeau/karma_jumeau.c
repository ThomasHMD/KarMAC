/* SPDX-License-Identifier: GPL-3.0-only */
/* Jumeau du FM-1 : le firmware KARMA 3.1.6 compilé en WebAssembly avec le SysEx de l'éditeur.
 *
 * Ajout au code de KARMA (https://github.com/eatyourgreensstudio-dotcom/karma-fm1, tag v3.1.6) : l'ordre des
 * inclusions suit firmware/src/felucca.c ; le banc (écran, boutons, encodeurs, LED) reprend celui de
 * tests/ui_pages_test.c et web/emu/sloop_web.c (GPL-3.0, Felucca / hugelton, charlesvestal/fm1-x0x).
 * Ce qui change par rapport à la machine : la flash est un tableau en RAM (editor.c, storage.c et project.c
 * sont les vrais), l'USB est remplacé par deux tampons (kj_sysex), l'audio est calculé puis jeté, sauf pendant une
 * prise (kj_prise) : la page en fait un fichier WAV (rendu.js).
 * Compilation : ihm/jumeau/compiler.sh */
#include <stdint.h>
#include <stddef.h>
#include <string.h>

#define PR_WAVES_FROM_PLX 1
#define FELUCCA_OTA 1              /* usb.c : les trames SysEx pour l'éditeur (ota.c n'est pas inclus) */
#define FELUCCA_FLASH 1
#define FELUCCA_ARRANGER 1
#define FELUCCA_ICONS 1
#define FELUCCA_UAC 0
#define FELUCCA_CDC 0
#define KARMA_DUAL_CORE 0
#define KARMA_ANN 0

/* KARMA redéfinit les fonctions de la libc ; comme dans tests/hostsim.c */
#define __attribute__(x)
#define memset felucca_memset
#define memcpy felucca_memcpy
#define memcmp felucca_memcmp
#include "felucca_tables.h"
#include "../firmware/src/libc.c"
#undef memset
#undef memcpy
#undef memcmp

static struct { volatile uint32_t notes, buttons; } fm1_in;
static void fm1_irq_off(void) {}
static void fm1_irq_on(void) {}

/* la flash : 1 Mo en RAM */
static uint8_t nor[0x100000];
#define SMP_USER_XIP(k) (nor + SMP_USER_OFF((uint32_t)(k)))

#include "../firmware/src/core.h"
#include "../firmware/src/engines.c"
#include "../firmware/src/drums.c"
#include "../firmware/src/params.c"
#include "../firmware/src/voice.c"
#include "../firmware/src/slicer.c"
/* Une piste seule, pour « Piste par piste » (kj_seules) : tout joue, le hasard et le DUCK sont ceux du mix, et ce que les
 * autres pistes ajoutent au son et aux effets est repris. Un Mute, lui, changerait les notes : KARMA ne joue pas une piste
 * coupée. compiler.sh donne à la fonction de KARMA de même nom, appelée avant et après chaque piste, un autre nom. */
static uint8_t kj_voix = 15;                   /* bit t : on entend la piste t */
static void stem_take(uint32_t t, uint32_t n, int apres);
#include "../firmware/src/fx.c"
static void fm1_delay_ms(uint32_t ms) { (void)ms; }
#include "../firmware/src/usb.c"
#include "../firmware/src/midi_uart.c"
#include "../firmware/src/arranger.c"
#include "../firmware/src/seq.c"

/* ---- l'écran, les boutons, les encodeurs, les LED (tests/ui_pages_test.c) ---- */
static uint16_t screen[240 * 240];
static uint32_t screen_gen;
static void lcd_sync(void) {}
static void lcd_blit(uint32_t x, uint32_t y, uint32_t w, uint32_t h, const uint16_t *p)
{
    uint32_t i, j;
    if (x + w > 240u || y + h > 240u)
        return;
    for (j = 0; j < h; j++)
        for (i = 0; i < w; i++) {
            uint16_t *d = &screen[(y + j) * 240u + x + i], v = p[j * w + i];
            if (*d != v) {
                *d = v;
                screen_gen++;
            }
        }
}
#include "../firmware/src/gfx.c"
static void lcd_fill(uint32_t x, uint32_t y, uint32_t w, uint32_t h, uint16_t c)
{
    uint32_t i, j;
    if (x + w > 240u || y + h > 240u)
        return;
    for (j = 0; j < h; j++)
        for (i = 0; i < w; i++) {
            uint16_t *d = &screen[(y + j) * 240u + x + i], v = swap16(c);
            if (*d != v) {
                *d = v;
                screen_gen++;
            }
        }
}
static int32_t encs[7];
static uint32_t fm1_ticks(void) { return fm1_ms * 1000u * 24u; }
#define FM1_TICKS_PER_US 24u
static int32_t fm1_enc_take(uint32_t e) { int32_t s = encs[e]; encs[e] = 0; return s; }
static uint8_t fm1_led[16], fm1_led_dim[16], fm1_led_bg[16];
static volatile uint16_t fm1_led_bg_ns;
#define FM1_NCOL 11u
static const int8_t FM1_KEYMAP[6][FM1_NCOL] = {      /* hal/fm1_input.h : touche à (colonne, bit de ligne) */
    {-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1},
    { 5, 11,  4, 10,  3,  9,  2,  8, -1, -1, -1},
    {34, 35, 36, 37, 38, 40, 39, 13,  7,  6, 12},
    {23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33},
    { 0,  1, 15, 14, 17, 16, 19, 18, 20, 21, 22},
    {-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1},
};
static void fm1_led_key(uint32_t id, int on) { (void)id; (void)on; }
static uint32_t edges_btn, notes_seen;
static uint32_t fm1_input_edges(int x) { uint32_t e = edges_btn; (void)x; edges_btn = 0; return e; }
static uint32_t fm1_input_note_edges(void) { uint32_t e = fm1_in.notes & ~notes_seen; notes_seen = fm1_in.notes; return e; }
static void fm1_wdt_feed(void) {}
static int32_t fm1_adc_read(int c) { (void)c; return -1; }
static struct {
    uint32_t magic, stage, page, home, ui_frames, halves, late, max_us, last_us, nested, timer_irqs;
} felucca_dbg;
#define SCOPE_N 512u
static int16_t scope_buf[SCOPE_N], scope_bufr[SCOPE_N];
static uint32_t scope_w;

#include "../firmware/src/panel.c"
#include "../firmware/src/ui.c"
#include "../firmware/src/ui_song.c"
#include "../firmware/src/ui_studio.c"
#include "../firmware/src/ui_op.c"
#include "../firmware/src/icons.c"
#include "../firmware/src/ui_draw.c"
#include "../firmware/src/ui_vis.c"
#include "../firmware/src/ui_layers.c"
#include "../firmware/src/ui_menu.c"
#include "../firmware/src/ui_input.c"

/* ---- la flash (hal/fm1_flash.h), sur le tableau nor ---- */
static uint8_t flash_ok;
#define FL_FAR(fn) (fn)
#define FL_JEDEC_OK(id) ((id) == 0x856014u)
#define FL_STORE_OK(off, n) ((uint32_t)(off) + (uint32_t)(n) <= sizeof nor)
#define FL_QUIET()
static uint32_t fl_jedec_ram(void) { return 0x856014u; }
static void fl_plain_window_init(void) {}
static uint32_t irq_save(void) { return 0; }
static void irq_restore(uint32_t f) { (void)f; }
static void fl_inval(uint32_t off, uint32_t len) { (void)off; (void)len; }
static int kj_flash_fail = -1;                 /* coupure : arrêt après n écritures (essais) */
static int fl_erase4k_ram(uint32_t off, uint32_t *took)
{
    uint32_t i;
    if (took)
        *took = 0;
    if (!FL_STORE_OK(off & ~0xFFFu, 0x1000u) || kj_flash_fail == 0)
        return -8;
    for (i = 0; i < 0x1000u; i++)
        nor[(off & ~0xFFFu) + i] = 0xFF;
    return 0;
}
static int fl_erase4k_quiet(uint32_t off, uint32_t *took) { return fl_erase4k_ram(off, took); }
static int fl_write(uint32_t off, const void *src, uint32_t n)
{
    const uint8_t *s = src;
    uint32_t i;
    if (!FL_STORE_OK(off, n) || kj_flash_fail == 0)
        return -8;
    if (kj_flash_fail > 0)
        kj_flash_fail--;
    for (i = 0; i < n; i++)
        nor[off + i] &= s[i];
    return 0;
}
static int st_read(uint32_t off, void *dst, uint32_t n)
{
    uint32_t i;
    if (!FL_STORE_OK(off, n))
        return -8;
    for (i = 0; i < n; i++)
        ((uint8_t *)dst)[i] = nor[off + i];
    return 0;
}
static int st_erase(uint32_t off) { uint32_t took; return fl_erase4k_quiet(off, &took); }
static int st_prog(uint32_t off, const void *src, uint32_t n) { return fl_write(off, src, n); }

#include "../firmware/src/storage.c"
#include "../firmware/src/upreset.c"
#include "../firmware/src/project.c"

/* ---- l'USB : les octets envoyés par la machine s'accumulent dans kj_out ---- */
static uint8_t kj_out[65536], kj_in[2048];
static uint32_t kj_out_n;
static void kj_drain(void)
{
    while (so_r != so_w) {
        uint32_t pkt = sx_out_q[so_r % SXQ], cin = pkt & 15u, k, n = cin == 4u || cin == 7u ? 3u : cin == 6u ? 2u : 1u;
        for (k = 0; k < n && kj_out_n < sizeof kj_out; k++)
            kj_out[kj_out_n++] = (uint8_t)(pkt >> (8u * (k + 1u)));
        so_r++;
    }
}
static uint32_t ota_now_ms(void) { return fm1_ms; }
static void ota_idle(void) { kj_drain(); }

/* la télémétrie que lit STAT (audio.c, hal) */
static struct { uint32_t w[24]; } fm1_crash, fm1_core1_last;
static uint32_t t5_nested_ticks, t5_all_ticks, audio_lost;
#include "../firmware/src/editor.c"

/* ---- ce que WebAssembly exporte ---- */
#undef __attribute__
#define EXPORT __attribute__((used, visibility("default")))

static void stem_take(uint32_t t, uint32_t n, int apres)
{
    static int32_t garde[6][CTL];
    int32_t *bus[6] = {mix_l, mix_r, send_c, send_d, send_r, cloud_bus};
    uint32_t b, i;
    if ((kj_voix >> t) & 1u)
        return;
    for (b = 0; b < 6u; b++)
        for (i = 0; i < n; i++)
            if (apres)
                bus[b][i] = garde[b][i];
            else
                garde[b][i] = bus[b][i];
}

/* La prise : le son que l'USB donne à l'ordinateur (audio.c audio_block, usb.c uac_tap), 16 bits, stéréo, 44 100 Hz.
 * usb_full_now fait remplir usb_out par mix_block (USB AUDIO = FULL : le bouton MASTER n'y change rien). */
#define KJ_PCM (22u * CTL)
static uint8_t kj_prend, kj_jouait;
static int16_t kj_pcm[KJ_PCM * 2u];
static uint32_t kj_total, kj_depart, kj_fin;    /* trames depuis kj_prise ; où la lecture a commencé, où elle a fini */
static uint32_t kj_arret;                       /* STOP après tant de trames de lecture (0 : jamais) */
static uint8_t kj_sans_fond;                    /* sans le bruit de DUST */
static int16_t kj_s16(int32_t v) { return (int16_t)(v > 32767 ? 32767 : v < -32768 ? -32768 : v); }   /* usb.c uac_s16 */
static void kj_garder(uint32_t q)
{
    uint32_t i;
    if (!kj_jouait && song.playing)
        kj_depart = kj_total;
    if (kj_jouait && !song.playing)
        kj_fin = kj_total;
    kj_jouait = (uint8_t)song.playing;
    for (i = 0; i < 2u * CTL; i++)
        kj_pcm[2u * CTL * q + i] = kj_s16(usb_out[i]);
    kj_total += CTL;
    if (kj_arret && song.playing && kj_total - kj_depart + CTL > kj_arret)
        transport_req = 2;                      /* le bloc suivant commence par là : rien du tour d'après ne sonne */
}

static void kj_loop(uint32_t audio)          /* un tour de la boucle principale (main.c), 16 ms */
{
    static int32_t o[CTL * 2];
    uint32_t q, i;
    if (audio)
        for (q = 0; q < 22u; q++) {
            usb_full_now = kj_prend;
            fx_stems = (uint8_t)(kj_voix != 15u);
            if (kj_sans_fond)
                dust.bed = 0;
            mix_block(o, CTL);
            if (kj_prend)
                kj_garder(q);
            for (i = 1; i < CTL; i += 2u) {
                scope_bufr[scope_w & (SCOPE_N - 1u)] = vis_tap[2u * i + 1u];
                scope_buf[scope_w++ & (SCOPE_N - 1u)] = vis_tap[2u * i];
            }
        }
    ed_service();
    ui_input();
    ui_leds();
    ui_draw();
    autosave_tick();
    sections_flush();
    kj_drain();
}

EXPORT void kj_boot(void)                    /* mise sous tension, flash vierge : felucca_init + persist_boot */
{
    uint32_t i;
    for (i = 0; i < sizeof nor; i++)
        nor[i] = 0xFF;
    usb.config = 1;
    panel = PANEL_DEFAULT;
    persist_boot();
    settings_init();
    panel_init();
    bank_resolve();
    settings.palette = 4;
    palette_set(4);
    for (i = 0; i < G_COUNT; i++)
        song.g[i] = GP[i].def;
    for (i = 0; i < NTRK; i++) {
        track_t *t = &trk[i];
        track_defaults(t);
        if (i < NPART) {
            set_engine_of(t, TRK_DEF[i][0]);
            apply_preset_to(t, TRK_DEF[i][1]);
            t->engine = t->eng_req;
        }
        track_defaults_steps(t);
    }
    TDRUM->p[P_E0] = DRUM_DEFAULT_KIT;
    song.sel = 0;
    song.master_q12 = 2048;
    song.g[G_SYNC] = (int16_t)lights_sync;
    song.g[G_MIDI] = (int16_t)lights_mout;
    song.g[G_ROUTE] = (int16_t)lights_min;
    song.g[G_KNOBS] = (int16_t)midi_knobs;
    layers_init();
    go_home();
    ui.force = 1;
    boot_t = 0;
}

EXPORT uint8_t *kj_in_ptr(void) { return kj_in; }
EXPORT uint8_t *kj_out_ptr(void) { return kj_out; }
EXPORT uint32_t kj_out_take(void) { uint32_t n = kj_out_n; kj_out_n = 0; return n; }   /* lire kj_out_ptr avant le prochain appel */

/* n octets (F0 .. F7) dans kj_in : reçus comme par l'USB, traités tout de suite ; la réponse est dans kj_out */
EXPORT void kj_sysex(uint32_t n)
{
    uint32_t i;
    for (i = 0; i < n && i < sizeof kj_in; i++)
        sysex_byte(kj_in[i]);
    ed_service();
    if (transport_req || panic_req) {       /* sur la machine, l'interruption audio passe avant la demande suivante */
        static int32_t o[CTL * 2];
        mix_block(o, CTL);
    }
    kj_drain();
}

EXPORT void kj_run(uint32_t frames, uint32_t audio)
{
    while (frames--) {
        kj_loop(audio);
        fm1_ms += 16;
    }
}
EXPORT void kj_elapse(uint32_t ms) { fm1_ms += ms; }   /* le temps passé au repos */

EXPORT void kj_buttons(uint32_t labels)      /* bit b = bouton b (B_FX .. B_OCTUP, panel.c) */
{
    uint32_t m = 0, b, old = fm1_in.buttons;
    for (b = 0; b < NB; b++)
        if ((labels >> b) & 1u)
            m |= 1u << panel.btn[b];
    edges_btn |= m & ~old;
    fm1_in.buttons = m;
}
EXPORT void kj_keys(uint32_t mask) { fm1_in.notes = mask & ((1u << 27) - 1u); }
EXPORT void kj_enc(uint32_t role, int32_t n)
{
    if (role < NE)
        encs[panel.enc[role] % 7u] += n * panel.dir[role];
}
EXPORT uint32_t kj_midi(uint32_t status, uint32_t d1, uint32_t d2)
{
    if (status < 0x80u || (status >= 0xF0u && status != 0xF8u && status != 0xFAu && status != 0xFBu && status != 0xFCu))
        return 0;
    if (status >= 0xF8u)
        midi_in_event(0xFu | status << 8);
    else
        midi_in_event((status >> 4) | status << 8 | (d1 & 127u) << 16 | (d2 & 127u) << 24);
    return 1;
}

static uint32_t led_on(const uint8_t *l, uint32_t id)
{
    uint32_t c, r;
    for (c = 0; c < FM1_NCOL; c++)
        for (r = 1; r < 5u; r++)
            if (FM1_KEYMAP[r][c] == (int8_t)id)
                return (l[c] >> r) & 1u;
    return 0;
}
EXPORT uint32_t kj_led_buttons(uint32_t dim)
{
    uint32_t b, m = 0;
    for (b = 0; b < NB; b++)
        m |= (dim ? led_on(fm1_led_dim, panel.btn[b]) | led_on(fm1_led_bg, panel.btn[b]) : led_on(fm1_led, panel.btn[b])) << b;
    return m;
}
EXPORT uint32_t kj_led_keys(uint32_t dim)
{
    uint32_t k, m = 0;
    for (k = 0; k < 27u; k++)
        m |= (dim ? led_on(fm1_led_dim, 14u + k) | led_on(fm1_led_bg, 14u + k) : led_on(fm1_led, 14u + k)) << k;
    return m;
}

EXPORT uint16_t *kj_screen(void) { return screen; }
EXPORT uint32_t kj_screen_gen(void) { return screen_gen; }
/* le son (sortie avant MASTER, un échantillon sur deux : 22 050 Hz) : tampon tournant, et combien de valeurs écrites */
EXPORT int16_t *kj_son(void) { return scope_buf; }
EXPORT uint32_t kj_son_taille(void) { return SCOPE_N; }
EXPORT uint32_t kj_son_ecrits(void) { return scope_w; }
/* la prise commence (1) ou finit (0). Ensuite, chaque kj_run(1, 1) laisse 704 trames neuves en kj_pcm_ptr. `graine` : le
 * départ du hasard de KARMA (libc.c ; 0 : tel quel). Le mouvement de TEXTURE repart de son sommet, comme au PLAY. */
EXPORT void kj_prise(uint32_t oui, uint32_t graine)
{
    kj_prend = oui != 0u;
    kj_jouait = (uint8_t)song.playing;
    kj_total = 0;
    kj_depart = kj_fin = 0xFFFFFFFFu;
    kj_arret = 0;
    kj_voix = 15;
    kj_sans_fond = 0;
    tx.ph = 0;
    if (graine)
        rng_state = graine;
}
EXPORT int16_t *kj_pcm_ptr(void) { return kj_pcm; }
EXPORT uint32_t kj_prise_depart(void) { return kj_depart; }
EXPORT uint32_t kj_prise_fin(void) { return kj_fin; }
EXPORT void kj_arreter_a(uint32_t trames) { kj_arret = trames; }
/* pistes : un bit par piste qu'on entend, avec ses effets ; fond : le bruit de DUST avec */
EXPORT void kj_seules(uint32_t pistes, uint32_t fond) { kj_voix = pistes & 15u; kj_sans_fond = !fond; }
EXPORT void kj_chanson(uint32_t oui) { arrangement_enabled = oui != 0u; }   /* PLAY joue la chanson (SONG MODE) */
EXPORT uint32_t kj_playing(void) { return song.playing; }
EXPORT uint32_t kj_transport_req(void) { return transport_req; }
EXPORT void kj_transport(uint32_t play) { transport_req = play ? 1 : 2; }
/* où en est la piste t : le pas joué, et les notes qui sonnent (4 mots de 32 bits : masque MIDI 0..127) */
EXPORT uint32_t kj_step(uint32_t t) { return trk[t % NTRK].seq_idx; }
EXPORT void kj_seek(uint32_t beats_q8)       /* recale l'horloge du jumeau (noires x 256 depuis le départ) */
{
    midi_in_event(0x3u | 0xF2u << 8 | ((beats_q8 / 64u) & 127u) << 16 | (((beats_q8 / 64u) >> 7) & 127u) << 24);
}
static uint32_t kj_nm[4];
EXPORT uint32_t *kj_notes(uint32_t t)
{
    uint32_t i;
    kj_nm[0] = kj_nm[1] = kj_nm[2] = kj_nm[3] = 0;
    t %= NTRK;
    if (t < NPART) {
        for (i = 0; i < NVOICE; i++)
            if (trk[t].v[i].active && trk[t].v[i].gate) {
                uint32_t n = (uint32_t)trk[t].v[i].note & 127u;
                kj_nm[n >> 5] |= 1u << (n & 31u);
            }
    } else {                                    /* la batterie : les voies frappées dans les 6 dernières trames */
        for (i = 0; i < DRUM_LANES; i++)
            if (pad_lit[i])
                kj_nm[0] |= 1u << i;
    }
    return kj_nm;
}
/* ce que la machine envoie en MIDI OUT (touches ; séquence si OUT = SEQ) : paquets USB-MIDI, 0 = plus rien */
EXPORT uint32_t kj_midi_out(void)
{
    uint32_t pkt;
    if (mo_r == mo_w)
        return 0;
    pkt = midi_out_q[mo_r % MQ];
    mo_r++;
    return pkt;
}
/* essais seulement : la flash tombe après n écritures (-1 : jamais) */
EXPORT void kj_fail_flash(int32_t n) { kj_flash_fail = n; }
