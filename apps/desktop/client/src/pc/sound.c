// Effects and music as in mac/sound.m, played by miniaudio: the recordings of packages/assets, and tones made by hand for what has none.
// Reading a recording can take longer than a frame, so all of it happens in a thread of its own.
#include "host.h"
#include <math.h>
#include <stdatomic.h>
#include <stdlib.h>
#include <string.h>

#ifdef __clang__
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Weverything"
#endif
#define MA_NO_ENCODING
#define MA_NO_GENERATION
#define MA_NO_FLAC
#define MA_NO_WAV
#define MA_API static
#define MINIAUDIO_IMPLEMENTATION
#include <miniaudio.h>
#ifdef __clang__
#pragma clang diagnostic pop
#endif

enum { MOST = 20, RATE = 44100 };
enum { PLAY, TONES, MUSIC, VOLUME, AT };
/// Something to do: what, the path or the tones of it, and its numbers.
typedef struct Job { struct Job *next; int what; char *path; double *tones; uint64_t n; float loud, pan; double after, fade; bool again; } Job;
/// One that sounds. Tones keep their own samples.
typedef struct { ma_sound s; ma_audio_buffer own; bool busy, tones; } Voice;

static SDL_Mutex *lock;
static SDL_Condition *more;
static Job *first, **end = &first;
static _Atomic double heard = -1;

static ma_engine engine;
static ma_uint64 rate;
static Voice voices[MOST], pieces[2]; // of the two pieces of music one fades
static int playing;
static double from;
static char **known;
static size_t knowns;

/// Reads a recording the first time, and keeps it.
static bool ready(const char *path) {
    for (size_t i = 0; i < knowns; i++) if (!strcmp(known[i], path)) return true;
    size_t n;
    void *data = SDL_LoadFile(path, &n);
    char **all = data ? realloc(known, (knowns + 1) * sizeof *all) : NULL;
    if (!all) return false;
    known = all;
    if (ma_resource_manager_register_encoded_data(ma_engine_get_resource_manager(&engine), path, data, n) != MA_SUCCESS) return false;
    known[knowns++] = SDL_strdup(path);
    return true;
}
static void silence(Voice *v) {
    if (!v->busy) return;
    ma_sound_uninit(&v->s);
    if (v->tones) ma_audio_buffer_uninit(&v->own);
    v->busy = v->tones = false;
}
/// Only so many sound at once.
static Voice *room(void) {
    Voice *free = NULL;
    for (int i = 0; i < MOST; i++) {
        if (voices[i].busy && ma_sound_at_end(&voices[i].s)) silence(&voices[i]);
        if (!voices[i].busy) free = &voices[i];
    }
    return free;
}
static void play(const Job *j) {
    Voice *v = room();
    if (!v || !ready(j->path) || ma_sound_init_from_file(&engine, j->path, MA_SOUND_FLAG_DECODE | MA_SOUND_FLAG_NO_SPATIALIZATION | MA_SOUND_FLAG_NO_PITCH, NULL, NULL, &v->s) != MA_SUCCESS) return;
    v->busy = true;
    ma_sound_set_volume(&v->s, j->loud);
    ma_sound_set_pan(&v->s, j->pan);
    if (j->after > 0) ma_sound_set_start_time_in_pcm_frames(&v->s, ma_engine_get_time_in_pcm_frames(&engine) + (ma_uint64)(j->after * (double)rate));
    ma_sound_start(&v->s);
}
static double noise(void) {
    static uint32_t r = 2463534242;
    r ^= r << 13;
    r ^= r >> 17;
    r ^= r << 5;
    return r / 2147483648.0 - 1;
}
static void tones(const Job *job) {
    Voice *v = room();
    if (!v) return;
    const double *t = job->tones, pi = 3.141592653589793;
    double last = 0;
    for (uint64_t i = 0; i + 8 <= job->n; i += 8) last = fmax(last, t[i + 5] + t[i + 6] + t[i + 2]);
    const uint32_t size = (uint32_t)(last * RATE);
    float *m = calloc(size + 1, sizeof *m);
    if (!m) return;
    for (uint64_t i = 0; i + 8 <= job->n; i += 8) {
        const double *k = t + i, w = 2 * pi * (k[7] > 0 ? k[7] : 1000) / RATE, q = sin(w) / 1.4142, a0 = 1 + q;
        const double b0 = (1 - cos(w)) / 2 / a0, a1 = -2 * cos(w) / a0, a2 = (1 - q) / a0;
        double at = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (uint32_t j = (uint32_t)(k[5] * RATE); j < size; j++) {
            const double s = (double)j / RATE - k[5];
            if (s > k[6] + k[2]) break;
            at = fmod(at + k[0] * pow(fmax(20, k[1]) / k[0], fmin(1, s / k[2])) / RATE, 1);
            const int shape = (int)k[4];
            double x = shape == 0 ? sin(2 * pi * at) : shape == 1 ? 1 - 4 * fabs(at - .5) : shape == 2 ? (at < .5 ? 1 : -1) : shape == 3 ? 2 * at - 1 : noise();
            if (k[7] > 0) {
                const double y = b0 * (x + 2 * x1 + x2) - a1 * y1 - a2 * y2;
                x2 = x1; x1 = x; y2 = y1; y1 = y; x = y;
            }
            m[j] += (float)(x * (s < k[6] ? 1e-4 * pow(k[3] / 1e-4, s / k[6]) : k[3] * pow(1e-4 / k[3], (s - k[6]) / k[2])));
        }
    }
    for (uint32_t j = 0; j < size; j++) m[j] = fmaxf(-1, fminf(1, m[j]));
    ma_audio_buffer_config c = ma_audio_buffer_config_init(ma_format_f32, 1, size, m, NULL);
    c.sampleRate = RATE;
    const bool kept = ma_audio_buffer_init_copy(&c, &v->own) == MA_SUCCESS;
    free(m);
    if (!kept) return;
    if (ma_sound_init_from_data_source(&engine, &v->own, MA_SOUND_FLAG_NO_SPATIALIZATION, NULL, &v->s) != MA_SUCCESS) {
        ma_audio_buffer_uninit(&v->own);
        return;
    }
    v->busy = v->tones = true;
    ma_sound_set_volume(&v->s, job->loud);
    ma_sound_start(&v->s);
}
static void fade(Voice *v, float to, double seconds) {
    if (v->busy) ma_sound_set_fade_in_milliseconds(&v->s, -1, to, (ma_uint64)(seconds * 1000));
}
static void music(const Job *j) {
    fade(&pieces[playing], 0, j->fade);
    playing = !playing;
    Voice *v = &pieces[playing];
    silence(v);
    if (!j->path || !ready(j->path) || ma_sound_init_from_file(&engine, j->path, MA_SOUND_FLAG_STREAM | MA_SOUND_FLAG_NO_SPATIALIZATION | MA_SOUND_FLAG_NO_PITCH, NULL, NULL, &v->s) != MA_SUCCESS) return;
    v->busy = true;
    from = j->after;
    ma_sound_set_looping(&v->s, j->again);
    if (from > 0) ma_sound_seek_to_pcm_frame(&v->s, (ma_uint64)(from * (double)rate));
    ma_sound_set_fade_in_milliseconds(&v->s, 0, j->loud, (ma_uint64)(j->fade * 1000));
    ma_sound_start(&v->s);
}
static double musicAt(void) {
    Voice *v = &pieces[playing];
    float at;
    if (!v->busy || ma_sound_at_end(&v->s)) return -1;
    return ma_sound_get_cursor_in_seconds(&v->s, &at) == MA_SUCCESS ? at : from;
}
static int SDLCALL work(void *_) {
    (void)_;
    const bool on = ma_engine_init(NULL, &engine) == MA_SUCCESS; // without a loudspeaker the game is silent
    if (on) rate = ma_engine_get_sample_rate(&engine);
    for (;;) {
        SDL_LockMutex(lock);
        while (!first) SDL_WaitCondition(more, lock);
        Job *j = first;
        first = j->next;
        if (!first) end = &first;
        SDL_UnlockMutex(lock);
        if (on) switch (j->what) {
            case PLAY: play(j); break;
            case TONES: tones(j); break;
            case MUSIC: music(j); break;
            case VOLUME: fade(&pieces[playing], j->loud, .05); break;
            case AT: heard = musicAt(); break;
        }
        SDL_free(j->path);
        free(j->tones);
        free(j);
    }
    return 0;
}
static void later(Job one) {
    if (!lock) {
        lock = SDL_CreateMutex();
        more = SDL_CreateCondition();
        SDL_DetachThread(SDL_CreateThread(work, "sound", NULL));
    }
    Job *j = malloc(sizeof *j);
    if (!j) return;
    *j = one;
    j->next = NULL;
    SDL_LockMutex(lock);
    *end = j;
    end = &j->next;
    SDL_SignalCondition(more);
    SDL_UnlockMutex(lock);
}
static char *name(const uint8_t *s, uint64_t n) { return n ? SDL_strndup((const char *)s, n) : NULL; }

/// Plays an effect, `after` seconds from now. `pan` goes from -1 on the left to 1.
void tyrants_sound_play(const uint8_t *s, uint64_t n, float loud, float pan, double after) {
    if (n) later((Job){.what = PLAY, .path = name(s, n), .loud = loud, .pan = pan, .after = after});
}
/// Tones that swell and fade, 8 numbers each: from and to which frequency, seconds, loudness, shape (0 sine, 1 triangle, 2 square,
/// 3 sawtooth, 4 noise), when it begins, seconds until it is loudest, and the frequency above which it is muffled.
void tyrants_sound_tones(const double *all, uint64_t n, float loud) {
    double *kept = malloc(n * sizeof *kept + 1);
    if (!kept) return;
    memcpy(kept, all, n * sizeof *kept);
    later((Job){.what = TONES, .tones = kept, .n = n, .loud = loud});
}
/// Begins a piece of music `from` a second while the one that plays fades. Without a path there is silence.
void tyrants_sound_music(const uint8_t *s, uint64_t n, float loud, int32_t again, double begin, double seconds) {
    heard = n ? begin : -1;
    later((Job){.what = MUSIC, .path = name(s, n), .loud = loud, .again = again != 0, .after = begin, .fade = seconds});
}
void tyrants_sound_music_volume(float loud) { later((Job){.what = VOLUME, .loud = loud}); }
/// The second at which the music was when this was last asked, or -1 when none played.
double tyrants_sound_music_at(void) {
    later((Job){.what = AT});
    return heard;
}
