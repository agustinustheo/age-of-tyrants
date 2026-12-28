// Native macOS audio (AVAudioPlayer pool) and secondary mouse / scroll-wheel bridge.
// Compiled with: -std=c23 -fobjc-arc -Wall -Wextra -Werror

#import <AVFoundation/AVFoundation.h>
#import <AppKit/AppKit.h>
#import <Foundation/Foundation.h>

#include <stdint.h>

#pragma GCC visibility push(hidden)

#define TYRANTS_EXPORT __attribute__((visibility("default")))

enum {
    TYRANTS_MAX_PATH_BYTES = 4096u,
    TYRANTS_MAX_SFX_PLAYERS = 20u,
    TYRANTS_BTN_RIGHT_DOWN = 1 << 0,
    TYRANTS_BTN_MIDDLE_DOWN = 1 << 1,
    TYRANTS_BTN_RIGHT_CLICK = 1 << 2,
    TYRANTS_BTN_SHIFT = 1 << 3,
    TYRANTS_BTN_CMD = 1 << 4,
    TYRANTS_BTN_CTRL = 1 << 5,
    TYRANTS_BTN_OPT = 1 << 6,
};

static AVAudioPlayer *g_music = nil;
static float g_music_vol = 0.4f;
static NSMutableArray<AVAudioPlayer *> *g_sfx = nil;
static int32_t g_muted = 0;

static id g_mouse_monitor = nil;
static double g_mouse_x = 0.0;
static double g_mouse_y = 0.0;
static double g_wheel_dy = 0.0;
static int32_t g_mouse_buttons = 0;
static int32_t g_has_mouse = 0;

static float clamp_vol(float v) {
    if (!(v >= 0.0f)) return 0.0f;
    if (v > 1.0f) return 1.0f;
    return v;
}

static void prune_sfx(void) {
    if (!g_sfx) return;
    NSUInteger i = 0;
    while (i < g_sfx.count) {
        if (!g_sfx[i].playing) {
            [g_sfx removeObjectAtIndex:i];
        } else {
            i++;
        }
    }
}

static int32_t mod_bits(NSEventModifierFlags flags) {
    int32_t bits = 0;
    if (flags & NSEventModifierFlagShift) bits |= TYRANTS_BTN_SHIFT;
    if (flags & NSEventModifierFlagCommand) bits |= TYRANTS_BTN_CMD;
    if (flags & NSEventModifierFlagControl) bits |= TYRANTS_BTN_CTRL;
    if (flags & NSEventModifierFlagOption) bits |= TYRANTS_BTN_OPT;
    return bits;
}

static void install_mouse_monitor(void) {
    if (g_mouse_monitor || !NSApp || ![NSThread isMainThread]) return;
    NSEventMask mask = NSEventMaskMouseMoved | NSEventMaskLeftMouseDragged |
                       NSEventMaskRightMouseDown | NSEventMaskRightMouseDragged | NSEventMaskRightMouseUp |
                       NSEventMaskOtherMouseDown | NSEventMaskOtherMouseDragged | NSEventMaskOtherMouseUp |
                       NSEventMaskScrollWheel | NSEventMaskFlagsChanged;
    g_mouse_monitor = [NSEvent addLocalMonitorForEventsMatchingMask:mask handler:^NSEvent *(NSEvent *e) {
        NSView *view = e.window.contentView;
        if (view && e.type != NSEventTypeFlagsChanged) {
            NSPoint pt = [view convertPoint:e.locationInWindow fromView:nil];
            if (!view.isFlipped) pt.y = NSMaxY(view.bounds) - pt.y;
            g_mouse_x = pt.x;
            g_mouse_y = pt.y;
            g_has_mouse = 1;
        }
        int32_t mods = mod_bits(e.modifierFlags);
        g_mouse_buttons = (g_mouse_buttons & (TYRANTS_BTN_RIGHT_DOWN | TYRANTS_BTN_MIDDLE_DOWN | TYRANTS_BTN_RIGHT_CLICK)) | mods;
        switch (e.type) {
            case NSEventTypeRightMouseDown:
                g_mouse_buttons |= TYRANTS_BTN_RIGHT_DOWN | TYRANTS_BTN_RIGHT_CLICK;
                if (view) {
                    NSPoint pt = [view convertPoint:e.locationInWindow fromView:nil];
                    if (NSPointInRect(pt, view.bounds)) return nil;
                }
                break;
            case NSEventTypeRightMouseUp:
                g_mouse_buttons &= ~TYRANTS_BTN_RIGHT_DOWN;
                if (view) {
                    NSPoint pt = [view convertPoint:e.locationInWindow fromView:nil];
                    if (NSPointInRect(pt, view.bounds)) return nil;
                }
                break;
            case NSEventTypeOtherMouseDown:
                if (e.buttonNumber == 2) g_mouse_buttons |= TYRANTS_BTN_MIDDLE_DOWN;
                break;
            case NSEventTypeOtherMouseUp:
                if (e.buttonNumber == 2) g_mouse_buttons &= ~TYRANTS_BTN_MIDDLE_DOWN;
                break;
            case NSEventTypeScrollWheel: {
                double dy = e.scrollingDeltaY;
                if (!e.hasPreciseScrollingDeltas) dy *= 12.0;
                g_wheel_dy += dy;
                g_has_mouse = 1;
                break;
            }
            default:
                break;
        }
        return e;
    }];
}

TYRANTS_EXPORT int32_t tyrants_host_play_audio(const uint8_t *path_ptr, uint64_t path_len, float volume, int32_t loop_flag) {
    if (!path_ptr || path_len == 0uLL || path_len > TYRANTS_MAX_PATH_BYTES) return 0;
    float vol = clamp_vol(volume);
    if (!loop_flag && (g_muted || vol <= 0.001f)) return 0;
    @autoreleasepool {
        NSString *path = [[NSString alloc] initWithBytes:path_ptr length:(NSUInteger)path_len encoding:NSUTF8StringEncoding];
        if (!path || ![[NSFileManager defaultManager] fileExistsAtPath:path]) return 0;
        NSURL *url = [NSURL fileURLWithPath:path];
        if (!url) return 0;
        NSError *err = nil;
        AVAudioPlayer *player = [[AVAudioPlayer alloc] initWithContentsOfURL:url error:&err];
        if (!player || err) return 0;
        if (loop_flag) {
            if (g_music) {
                [g_music stop];
                g_music = nil;
            }
            g_music_vol = vol;
            player.numberOfLoops = -1;
            player.volume = g_muted ? 0.0f : vol;
            [player prepareToPlay];
            BOOL ok = [player play];
            g_music = player;
            return ok ? 1 : 0;
        }
        if (!g_sfx) g_sfx = [NSMutableArray arrayWithCapacity:TYRANTS_MAX_SFX_PLAYERS];
        prune_sfx();
        while (g_sfx.count >= TYRANTS_MAX_SFX_PLAYERS) {
            [g_sfx[0] stop];
            [g_sfx removeObjectAtIndex:0];
        }
        player.volume = vol;
        [player prepareToPlay];
        if (![player play]) return 0;
        [g_sfx addObject:player];
        return 1;
    }
}

TYRANTS_EXPORT void tyrants_host_stop_music(void) {
    @autoreleasepool {
        if (g_music) {
            [g_music stop];
            g_music = nil;
        }
    }
}

TYRANTS_EXPORT void tyrants_host_set_muted(int32_t muted) {
    g_muted = muted ? 1 : 0;
    @autoreleasepool {
        if (g_music) {
            g_music.volume = g_muted ? 0.0f : g_music_vol;
        }
        if (g_muted && g_sfx) {
            for (AVAudioPlayer *p in g_sfx) {
                [p stop];
            }
            [g_sfx removeAllObjects];
        }
    }
}

TYRANTS_EXPORT int32_t tyrants_host_poll_mouse(double *out_xyw, uint64_t xyw_len, int32_t *out_buttons, uint64_t btn_len) {
    @autoreleasepool {
        install_mouse_monitor();
        if (out_xyw && xyw_len >= 3uLL) {
            out_xyw[0] = g_mouse_x;
            out_xyw[1] = g_mouse_y;
            out_xyw[2] = g_wheel_dy;
        }
        if (out_buttons && btn_len >= 1uLL) {
            out_buttons[0] = g_mouse_buttons;
        }
        g_mouse_buttons &= ~TYRANTS_BTN_RIGHT_CLICK;
        g_wheel_dy = 0.0;
        return g_has_mouse ? 1 : 0;
    }
}
