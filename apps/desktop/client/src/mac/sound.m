// Effects and music: the recordings of packages/assets, and tones made by hand for what has none. Beginning a sound can take longer
// than a frame, so all of it happens on a queue of its own.
#import <AVFoundation/AVFoundation.h>
#include <stdatomic.h>
#include <stdint.h>

enum { MOST = 20, RATE = 44100 };
static NSCache<NSString *, NSData *> *files;
static NSMutableArray<AVAudioPlayer *> *busy;
static AVAudioPlayer *music, *before;
static _Atomic double heard = -1;

static void later(dispatch_block_t work) {
    static dispatch_queue_t queue;
    if (!queue) queue = dispatch_queue_create("tyrants.sound", dispatch_queue_attr_make_with_autorelease_frequency(dispatch_queue_attr_make_with_qos_class(NULL, QOS_CLASS_USER_INITIATED, 0), DISPATCH_AUTORELEASE_FREQUENCY_WORK_ITEM));
    dispatch_async(queue, work);
}
static NSString *name(const uint8_t *s, uint64_t n) { return n ? [[NSString alloc] initWithBytes:s length:n encoding:NSUTF8StringEncoding] : nil; }

static AVAudioPlayer *player(NSString *path) {
    if (!path) return nil;
    if (!files) files = [NSCache new];
    NSData *d = [files objectForKey:path] ?: [NSData dataWithContentsOfFile:path];
    if (!d) return nil;
    [files setObject:d forKey:path];
    return [[AVAudioPlayer alloc] initWithData:d error:NULL];
}
/// Only so many sound at once.
static bool room(void) {
    if (!busy) busy = [NSMutableArray new];
    [busy filterUsingPredicate:[NSPredicate predicateWithBlock:^BOOL(AVAudioPlayer *p, NSDictionary *_) { (void)_; return p.playing; }]];
    return busy.count < MOST;
}
static void start(AVAudioPlayer *p, float loud, float pan, double after) {
    if (!p) return;
    p.volume = loud;
    p.pan = pan;
    if (after > 0) [p playAtTime:p.deviceCurrentTime + after]; else [p play];
    [busy addObject:p];
}
/// Plays an effect, `after` seconds from now. `pan` goes from -1 on the left to 1.
void tyrants_sound_play(const uint8_t *s, uint64_t n, float loud, float pan, double after) {
    NSString *path = name(s, n);
    later(^{ if (room()) start(player(path), loud, pan, after); });
}
/// Tones that swell and fade, 8 numbers each: from and to which frequency, seconds, loudness, shape (0 sine, 1 triangle, 2 square,
/// 3 sawtooth, 4 noise), when it begins, seconds until it is loudest, and the frequency above which it is muffled.
void tyrants_sound_tones(const double *all, uint64_t n, float loud) {
    NSData *kept = [NSData dataWithBytes:all length:n * sizeof(double)];
    later(^{
        if (!room()) return;
        const double *t = kept.bytes;
        double end = 0;
        for (uint64_t i = 0; i + 8 <= n; i += 8) end = fmax(end, t[i + 5] + t[i + 6] + t[i + 2]);
        const uint32_t size = (uint32_t)(end * RATE), bytes = size * 2;
        NSMutableData *mix = [NSMutableData dataWithLength:size * sizeof(float)], *file = [NSMutableData dataWithLength:44 + bytes];
        float *m = mix.mutableBytes;
        for (uint64_t i = 0; i + 8 <= n; i += 8) {
            const double *k = t + i, w = 2 * M_PI * (k[7] > 0 ? k[7] : 1000) / RATE, q = sin(w) / 1.4142, a0 = 1 + q;
            const double b0 = (1 - cos(w)) / 2 / a0, a1 = -2 * cos(w) / a0, a2 = (1 - q) / a0;
            double at = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
            for (uint32_t j = (uint32_t)(k[5] * RATE); j < size; j++) {
                const double s = (double)j / RATE - k[5];
                if (s > k[6] + k[2]) break;
                at = fmod(at + k[0] * pow(fmax(20, k[1]) / k[0], fmin(1, s / k[2])) / RATE, 1);
                const int shape = (int)k[4];
                double x = shape == 0 ? sin(2 * M_PI * at) : shape == 1 ? 1 - 4 * fabs(at - .5) : shape == 2 ? (at < .5 ? 1 : -1) : shape == 3 ? 2 * at - 1 : arc4random() / 2147483648.0 - 1;
                if (k[7] > 0) {
                    const double y = b0 * (x + 2 * x1 + x2) - a1 * y1 - a2 * y2;
                    x2 = x1; x1 = x; y2 = y1; y1 = y; x = y;
                }
                m[j] += (float)(x * (s < k[6] ? 1e-4 * pow(k[3] / 1e-4, s / k[6]) : k[3] * pow(1e-4 / k[3], (s - k[6]) / k[2])));
            }
        }
        const uint32_t head[11] = { 0x46464952, 36 + bytes, 0x45564157, 0x20746d66, 16, 0x00010001, RATE, RATE * 2, 0x00100002, 0x61746164, bytes };
        [file replaceBytesInRange:NSMakeRange(0, 44) withBytes:head];
        int16_t *out = (int16_t *)((uint8_t *)file.mutableBytes + 44);
        for (uint32_t j = 0; j < size; j++) out[j] = (int16_t)(fmaxf(-1, fminf(1, m[j])) * 32767);
        start([[AVAudioPlayer alloc] initWithData:file error:NULL], loud, 0, 0);
    });
}
/// Begins a piece of music `from` a second while the one that plays fades. Without a path there is silence.
void tyrants_sound_music(const uint8_t *s, uint64_t n, float loud, int32_t again, double from, double fade) {
    NSString *path = name(s, n);
    heard = n ? from : -1;
    later(^{
        [before stop];
        before = music;
        [before setVolume:0 fadeDuration:fade];
        music = player(path);
        music.numberOfLoops = again ? -1 : 0;
        music.currentTime = from;
        music.volume = 0;
        [music play];
        [music setVolume:loud fadeDuration:fade];
    });
}
void tyrants_sound_music_volume(float loud) { later(^{ [music setVolume:loud fadeDuration:.05]; }); }
/// The second at which the music was when this was last asked, or -1 when none played.
double tyrants_sound_music_at(void) {
    later(^{ heard = music.playing ? music.currentTime : -1; });
    return heard;
}
