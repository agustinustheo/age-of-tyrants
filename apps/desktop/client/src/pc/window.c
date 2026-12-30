// The window of the game, as mac/window.m has it: what the player does in it, the pointer, and the few things that only the system can show.
// A point is as large as the system says that things should be, so a screen with small pixels has more of them in a point.
#include "host.h"
#include <math.h>
#include <stdatomic.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { KEY = 1, KEY_UP, TEXT, DOWN, UP, MOVE, WHEEL, PINCH, SIZE, BLUR, CLOSE, OUT };
enum { SHIFT = 1, CTRL = 2, ALT = 4, META = 8 };
enum { NUMBERS = 8, ROOM = 256, NOTCH = 100 };
typedef struct { int32_t kind; double n[NUMBERS]; char text[64]; } Event;

static Event line[ROOM];
static int first, count;
static struct { char *name; SDL_Cursor *cursor; } made[64];
static int cursors;
/// How often the last picture is shown again. The game only draws when something changes, but the system may have lost what was there, and
/// right after the window has changed the first one may come out at its old size.
static int again;

static uint64_t give(const char *s, uint8_t *out, uint64_t n) {
    const uint64_t len = strlen(s);
    if (len <= n) memcpy(out, s, len);
    return len;
}
/// Pixels in a point, and points of the system in one of ours.
static double scale(void) { return fmax(1, SDL_GetWindowDisplayScale(gfx_window)); }
static double unit(void) { return scale() / fmax(.1, SDL_GetWindowPixelDensity(gfx_window)); }
static Event *add(int32_t kind) {
    // a pointer that moves on, before anyone asked where it was, is where it is now
    if (kind == MOVE && count && line[(first + count - 1) % ROOM].kind == MOVE) count--;
    if (count == ROOM) { first = (first + 1) % ROOM; count--; }
    Event *e = &line[(first + count++) % ROOM];
    *e = (Event){.kind = kind};
    const SDL_Keymod f = SDL_GetModState();
    e->n[3] = (f & SDL_KMOD_SHIFT ? SHIFT : 0) | (f & SDL_KMOD_CTRL ? CTRL : 0) | (f & SDL_KMOD_LALT ? ALT : 0) | (f & SDL_KMOD_GUI ? META : 0);
    return e;
}
static Event *addAt(int32_t kind, float x, float y) {
    Event *e = add(kind);
    const double u = unit();
    e->n[0] = x / u;
    e->n[1] = y / u;
    return e;
}

/// The names that web pages use for the keys, wherever they are and whatever is written on them.
static const char *const KEYS[SDL_SCANCODE_COUNT] = {
#define K(name, text) [SDL_SCANCODE_##name] = text
    K(A, "KeyA"), K(B, "KeyB"), K(C, "KeyC"), K(D, "KeyD"), K(E, "KeyE"), K(F, "KeyF"), K(G, "KeyG"), K(H, "KeyH"), K(I, "KeyI"), K(J, "KeyJ"), K(K, "KeyK"), K(L, "KeyL"), K(M, "KeyM"),
    K(N, "KeyN"), K(O, "KeyO"), K(P, "KeyP"), K(Q, "KeyQ"), K(R, "KeyR"), K(S, "KeyS"), K(T, "KeyT"), K(U, "KeyU"), K(V, "KeyV"), K(W, "KeyW"), K(X, "KeyX"), K(Y, "KeyY"), K(Z, "KeyZ"),
    K(1, "Digit1"), K(2, "Digit2"), K(3, "Digit3"), K(4, "Digit4"), K(5, "Digit5"), K(6, "Digit6"), K(7, "Digit7"), K(8, "Digit8"), K(9, "Digit9"), K(0, "Digit0"),
    K(RETURN, "Enter"), K(ESCAPE, "Escape"), K(BACKSPACE, "Backspace"), K(TAB, "Tab"), K(SPACE, "Space"), K(MINUS, "Minus"), K(EQUALS, "Equal"), K(LEFTBRACKET, "BracketLeft"),
    K(RIGHTBRACKET, "BracketRight"), K(BACKSLASH, "Backslash"), K(NONUSHASH, "Backslash"), K(SEMICOLON, "Semicolon"), K(APOSTROPHE, "Quote"), K(GRAVE, "Backquote"), K(COMMA, "Comma"),
    K(PERIOD, "Period"), K(SLASH, "Slash"), K(NONUSBACKSLASH, "IntlBackslash"), K(F1, "F1"), K(F2, "F2"), K(F3, "F3"), K(F4, "F4"), K(F5, "F5"), K(F6, "F6"), K(F7, "F7"), K(F8, "F8"),
    K(F9, "F9"), K(F10, "F10"), K(F11, "F11"), K(F12, "F12"), K(HOME, "Home"), K(PAGEUP, "PageUp"), K(DELETE, "Delete"), K(END, "End"), K(PAGEDOWN, "PageDown"), K(RIGHT, "ArrowRight"),
    K(LEFT, "ArrowLeft"), K(DOWN, "ArrowDown"), K(UP, "ArrowUp"), K(KP_DIVIDE, "NumpadDivide"), K(KP_MULTIPLY, "NumpadMultiply"), K(KP_MINUS, "NumpadSubtract"), K(KP_PLUS, "NumpadAdd"),
    K(KP_ENTER, "NumpadEnter"), K(KP_1, "Numpad1"), K(KP_2, "Numpad2"), K(KP_3, "Numpad3"), K(KP_4, "Numpad4"), K(KP_5, "Numpad5"), K(KP_6, "Numpad6"), K(KP_7, "Numpad7"), K(KP_8, "Numpad8"),
    K(KP_9, "Numpad9"), K(KP_0, "Numpad0"), K(KP_PERIOD, "NumpadDecimal"), K(KP_EQUALS, "NumpadEqual"),
#undef K
};
static void write_(Event *e, const char *s) { SDL_utf8strlcpy(e->text, s ? s : "", sizeof e->text); }
void tyrants_window_full(void);
static int button(int b) { return b == SDL_BUTTON_LEFT ? 0 : b == SDL_BUTTON_MIDDLE ? 1 : b == SDL_BUTTON_RIGHT ? 2 : -1; }
/// Puts what the system says in the line, in the words of the game.
static void hear(const SDL_Event *e) {
    switch (e->type) {
        case SDL_EVENT_KEY_DOWN:
        case SDL_EVENT_KEY_UP: {
            // a Mac has this in its menu
            if (e->key.scancode == SDL_SCANCODE_F11 || (e->key.scancode == SDL_SCANCODE_RETURN && e->key.mod & SDL_KMOD_LALT)) {
                if (e->key.down && !e->key.repeat) tyrants_window_full();
                break;
            }
            Event *o = add(e->key.down ? KEY : KEY_UP);
            o->n[6] = e->key.repeat;
            write_(o, e->key.scancode < SDL_SCANCODE_COUNT ? KEYS[e->key.scancode] : NULL);
            break;
        }
        case SDL_EVENT_TEXT_INPUT: write_(add(TEXT), e->text.text); break;
        case SDL_EVENT_MOUSE_BUTTON_DOWN:
        case SDL_EVENT_MOUSE_BUTTON_UP: {
            const int b = button(e->button.button);
            if (b < 0) break;
            Event *o = addAt(e->button.down ? DOWN : UP, e->button.x, e->button.y);
            o->n[2] = b;
            if (e->button.down) o->n[6] = e->button.clicks;
            break;
        }
        case SDL_EVENT_MOUSE_MOTION: addAt(MOVE, e->motion.x, e->motion.y); break;
        case SDL_EVENT_MOUSE_WHEEL: {
            Event *o = addAt(WHEEL, e->wheel.mouse_x, e->wheel.mouse_y);
            o->n[4] = e->wheel.x * NOTCH;
            o->n[5] = -e->wheel.y * NOTCH;
            break;
        }
        case SDL_EVENT_PINCH_UPDATE: {
            float x, y;
            SDL_GetMouseState(&x, &y);
            addAt(PINCH, x, y)->n[5] = -(e->pinch.scale - 1) * 100;
            break;
        }
        case SDL_EVENT_WINDOW_MOUSE_LEAVE: {
            float x, y;
            SDL_GetMouseState(&x, &y);
            addAt(OUT, x, y);
            break;
        }
        case SDL_EVENT_WINDOW_EXPOSED:
        case SDL_EVENT_WINDOW_RESTORED: again = 2; break;
        case SDL_EVENT_WINDOW_DISPLAY_SCALE_CHANGED:
        case SDL_EVENT_WINDOW_PIXEL_SIZE_CHANGED: again = 2; add(SIZE); break;
        case SDL_EVENT_WINDOW_FOCUS_LOST: add(BLUR); break;
        case SDL_EVENT_WINDOW_CLOSE_REQUESTED:
        case SDL_EVENT_QUIT: add(CLOSE); break;
        default: break;
    }
}

int32_t tyrants_window_open(int32_t w, int32_t h) {
    if (!gfx_window) return 0;
    SDL_SetHint(SDL_HINT_QUIT_ON_LAST_WINDOW_CLOSE, "0");
    const double u = unit();
    int wide = (int)(w * u), high = (int)(h * u);
    SDL_Rect free;
    if (SDL_GetDisplayUsableBounds(SDL_GetPrimaryDisplay(), &free)) { // with its frame it has to fit on the screen
        wide = SDL_min(wide, free.w - 16);
        high = SDL_min(high, free.h - 48);
    }
    SDL_SetWindowMinimumSize(gfx_window, SDL_min(wide, (int)(640 * u)), SDL_min(high, (int)(420 * u)));
    SDL_SetWindowSize(gfx_window, wide, high);
    SDL_SetWindowPosition(gfx_window, SDL_WINDOWPOS_CENTERED, SDL_WINDOWPOS_CENTERED);
    SDL_Surface *icon = SDL_CreateSurface(128, 128, SDL_PIXELFORMAT_RGBA32);
    if (icon && draw_icon(icon->pixels, 128)) SDL_SetWindowIcon(gfx_window, icon);
    SDL_DestroySurface(icon);
    if (!SDL_ShowWindow(gfx_window)) return 0;
    SDL_RaiseWindow(gfx_window);
    SDL_StartTextInput(gfx_window);
    if (!SDL_GL_SetSwapInterval(-1)) SDL_GL_SetSwapInterval(1);
    gfx_on_window = true;
    return 1;
}
/// The next thing that happened: what kind it is, with its numbers in `n` (x, y, button, keys held, how far aside and down, how many times,
/// and whether a wheel glides) and its text in `s`, which ends with a zero. 0 when nothing did.
int32_t tyrants_window_next(double *n, uint64_t ns, uint8_t *s, uint64_t ss) {
    while (!count) {
        SDL_Event e;
        if (!SDL_PollEvent(&e)) {
            if (again && again--) gfx_again();
            return 0;
        }
        hear(&e);
    }
    const Event e = line[first];
    first = (first + 1) % ROOM;
    count--;
    if (ns >= NUMBERS) memcpy(n, e.n, sizeof e.n);
    if (ss >= sizeof e.text) memcpy(s, e.text, sizeof e.text);
    return e.kind;
}
/// How wide and high the window is, how many pixels make one of its points, and whether any of it is on the screen.
void tyrants_window_size(double *out, uint64_t n) {
    static int w = 640, h = 420;
    int x = 0, y = 0;
    if (n < 4) return;
    SDL_GetWindowSizeInPixels(gfx_window, &x, &y);
    if (x > 0 && y > 0) w = x, h = y;
    out[2] = scale();
    out[0] = w / out[2];
    out[1] = h / out[2];
    out[3] = !(SDL_GetWindowFlags(gfx_window) & (SDL_WINDOW_HIDDEN | SDL_WINDOW_MINIMIZED | SDL_WINDOW_OCCLUDED));
}
static SDL_Surface *drawn(const char *lines, int side) {
    SDL_Surface *s = SDL_CreateSurface(side, side, SDL_PIXELFORMAT_RGBA32);
    uint8_t *px = calloc((size_t)side * (size_t)side, 4);
    if (s && px) {
        draw_symbol(px, side, side, lines, (Place){side / 32., side / 32., 0, 0});
        for (int y = 0; y < side; y++) memcpy((uint8_t *)s->pixels + y * s->pitch, px + y * side * 4, (size_t)side * 4);
        for (int y = 0; y < side; y++) {
            uint8_t *q = (uint8_t *)s->pixels + y * s->pitch;
            for (int x = 0; x < side; x++, q += 4) for (int k = 0; k < 3; k++) q[k] = q[3] ? (uint8_t)SDL_min(255, (q[k] * 255 + q[3] / 2) / q[3]) : 0;
        }
    }
    free(px);
    return s;
}
/// The pointer of a page by its name. One with `lines` is a drawn symbol beside the tip of an arrow.
void tyrants_window_cursor(const uint8_t *s, uint64_t n, const uint8_t *lines, uint64_t len) {
    char *name = SDL_strndup((const char *)s, n);
    if (!name) return;
    SDL_Cursor *c = NULL;
    for (int i = 0; i < cursors && !c; i++) if (!strcmp(made[i].name, name)) c = made[i].cursor;
    if (!c && cursors < 64) {
        if (len) {
            char *all = SDL_strndup((const char *)lines, len);
            const double u = unit();
            const int side = (int)lround(32 * u), fine = (int)lround(32 * scale());
            SDL_Surface *im = drawn(all, side), *sharp = fine > side ? drawn(all, fine) : NULL;
            if (sharp) SDL_AddSurfaceAlternateImage(im, sharp);
            c = SDL_CreateColorCursor(im, (int)lround(u), (int)lround(u));
            SDL_DestroySurface(sharp);
            SDL_DestroySurface(im);
            SDL_free(all);
        }
        if (!c) {
            c = SDL_CreateSystemCursor(!strcmp(name, "pointer") ? SDL_SYSTEM_CURSOR_POINTER : !strcmp(name, "text") ? SDL_SYSTEM_CURSOR_TEXT : !strcmp(name, "crosshair") ? SDL_SYSTEM_CURSOR_CROSSHAIR
                : !strcmp(name, "not-allowed") ? SDL_SYSTEM_CURSOR_NOT_ALLOWED : !strncmp(name, "grab", 4) ? SDL_SYSTEM_CURSOR_MOVE : SDL_SYSTEM_CURSOR_DEFAULT);
        }
        made[cursors].name = SDL_strdup(name);
        made[cursors++].cursor = c;
    }
    if (!strcmp(name, "none")) SDL_HideCursor(); else SDL_ShowCursor();
    if (c) SDL_SetCursor(c);
    SDL_free(name);
}

/// Opens the list of a choice over the place where it is, and returns what was taken, or -1. It is painted over the last picture of the game.
int32_t tyrants_window_choose(const uint8_t *s, uint64_t n, int32_t now, double x, double y, double w) {
    char *text = SDL_strndup((const char *)s, n), *rows[256];
    if (!text) return -1;
    int all = 0;
    for (char *a = text; a && all < 256; all++) {
        rows[all] = a;
        a = strchr(a, '\n');
        if (a) *a++ = 0;
    }
    const double k = scale();
    int high, wide;
    SDL_GetWindowSizeInPixels(gfx_window, &wide, &high);
    double most = w * k;
    for (int i = 0; i < all; i++) most = fmax(most, draw_width(rows[i], 17 * k) + 44 * k);
    const int row = (int)lround(30 * k), edge = (int)fmax(1, lround(k)), shown = SDL_max(1, SDL_min(all, (high - 2 * edge) / row)), W = SDL_min(wide, (int)ceil(most)), H = shown * row + 2 * edge;
    const int left = SDL_clamp((int)lround(x * k), 0, wide - W), top = SDL_clamp((int)lround(y * k) - SDL_clamp(now, 0, all - 1) * row, 0, SDL_max(0, high - H));
    int from = SDL_clamp(now - shown / 2, 0, all - shown), on = now, taken = -2;
    float wasX, wasY;
    bool pressed = SDL_GetMouseState(&wasX, &wasY) != 0, moved = false, stale = true;
    uint8_t *px = malloc((size_t)W * (size_t)H * 4);
    SDL_SetCursor(SDL_GetDefaultCursor());
    while (px && taken == -2) {
        if (stale) {
            for (int j = 0; j < W * H; j++) {
                const int cx = j % W, cy = j / W, at = from + (cy - edge) / row;
                const bool rim = cx < edge || cy < edge || cx >= W - edge || cy >= H - edge;
                memcpy(px + j * 4, rim ? (uint8_t[]){140, 111, 60, 255} : at == on ? (uint8_t[]){92, 66, 34, 255} : (uint8_t[]){28, 22, 17, 255}, 4);
            }
            for (int i = 0; i < shown; i++) {
                const double base = edge + i * row + row * .5 + 5.5 * k;
                draw_text(px, W, H, rows[from + i], 17 * k, 28 * k, base, (double[]){.95, .89, .76, 1});
                if (from + i == now) draw_symbol(px, W, H, "|#e8c66a|2.2|M9 15l4 4 7-9", (Place){k, k, 0, edge + i * row});
            }
            gfx_over(px, left, top, W, H);
            stale = false;
        }
        SDL_Event e;
        if (!SDL_WaitEvent(&e)) break;
        int at = -1;
        const double d = SDL_GetWindowPixelDensity(gfx_window);
        const bool mouse = e.type == SDL_EVENT_MOUSE_MOTION || e.type == SDL_EVENT_MOUSE_BUTTON_DOWN || e.type == SDL_EVENT_MOUSE_BUTTON_UP;
        if (mouse) {
            const double mx = (e.type == SDL_EVENT_MOUSE_MOTION ? e.motion.x : e.button.x) * d - left, my = (e.type == SDL_EVENT_MOUSE_MOTION ? e.motion.y : e.button.y) * d - top - edge;
            if (mx >= 0 && mx < W && my >= 0 && my < shown * row) at = from + (int)(my / row);
        }
        switch (e.type) {
            case SDL_EVENT_MOUSE_MOTION:
                if (e.motion.x == wasX && e.motion.y == wasY) break; // it only says where it is
                wasX = e.motion.x, wasY = e.motion.y;
                moved = true;
                if (at != on && at >= 0) on = at, stale = true;
                break;
            case SDL_EVENT_MOUSE_BUTTON_DOWN: pressed = moved = true; if (at >= 0 && at != on) on = at, stale = true; break;
            // whoever holds the button down goes to a row and lets go there
            case SDL_EVENT_MOUSE_BUTTON_UP: if (pressed && moved) taken = at; pressed = false; break;
            case SDL_EVENT_MOUSE_WHEEL: {
                const int to = SDL_clamp(from - (int)(e.wheel.y > 0 ? 1 : -1), 0, all - shown);
                if (to != from) from = to, stale = true;
                break;
            }
            case SDL_EVENT_KEY_DOWN: {
                const SDL_Scancode c = e.key.scancode;
                if (c == SDL_SCANCODE_ESCAPE) taken = -1;
                if (c == SDL_SCANCODE_RETURN || c == SDL_SCANCODE_KP_ENTER || c == SDL_SCANCODE_SPACE) taken = on;
                if (c == SDL_SCANCODE_UP || c == SDL_SCANCODE_DOWN) {
                    on = SDL_clamp(on + (c == SDL_SCANCODE_UP ? -1 : 1), 0, all - 1);
                    from = SDL_clamp(from, SDL_max(0, on - shown + 1), SDL_min(on, all - shown));
                    stale = true;
                }
                break;
            }
            case SDL_EVENT_WINDOW_EXPOSED: stale = true; break;
            case SDL_EVENT_WINDOW_FOCUS_LOST:
            case SDL_EVENT_WINDOW_PIXEL_SIZE_CHANGED:
            case SDL_EVENT_WINDOW_CLOSE_REQUESTED:
            case SDL_EVENT_QUIT: hear(&e); taken = -1; break;
            default: break;
        }
    }
    free(px);
    SDL_free(text);
    again = 1; // the list is gone
    float mx, my;
    SDL_GetMouseState(&mx, &my);
    addAt(MOVE, mx, my);
    if (cursors) tyrants_window_cursor((const uint8_t *)"pointer", 7, NULL, 0);
    return taken < 0 ? -1 : taken;
}
int32_t tyrants_window_is_full(void) { return (SDL_GetWindowFlags(gfx_window) & SDL_WINDOW_FULLSCREEN) != 0; }
void tyrants_window_full(void) { SDL_SetWindowFullscreen(gfx_window, !tyrants_window_is_full()); }
void tyrants_window_copy(const uint8_t *s, uint64_t n) {
    char *text = SDL_strndup((const char *)s, n);
    if (text) SDL_SetClipboardText(text);
    SDL_free(text);
}
uint64_t tyrants_window_paste(uint8_t *out, uint64_t n) {
    char *text = SDL_GetClipboardText();
    const uint64_t len = text ? give(text, out, n) : 0;
    SDL_free(text);
    return len;
}
void tyrants_window_link(const uint8_t *s, uint64_t n) {
    char *text = SDL_strndup((const char *)s, n);
    if (text) SDL_OpenURL(text);
    SDL_free(text);
}

static char *answer;
static _Atomic bool answered;
static void SDLCALL chosen(void *_, const char *const *files, int filter) {
    (void)_, (void)filter;
    answer = files && files[0] ? SDL_strdup(files[0]) : NULL;
    if (!files) SDL_Log("%s", SDL_GetError());
    answered = true;
}
/// Asks which file to read, or with a name where to write it. Returns how long its path is, 0 for none.
uint64_t tyrants_window_file(const uint8_t *name, uint64_t len, uint8_t *out, uint64_t n) {
    static const SDL_DialogFileFilter json[] = {{"Saved battles", "json"}};
    answered = false;
    char where[1024];
    const char *folder = SDL_GetUserFolder(SDL_FOLDER_DOCUMENTS);
    snprintf(where, sizeof where, "%s%.*s", folder ? folder : "", (int)len, (const char *)name);
    if (len) SDL_ShowSaveFileDialog(chosen, NULL, gfx_window, json, 1, where);
    else SDL_ShowOpenFileDialog(chosen, NULL, gfx_window, json, 1, folder, false);
    while (!answered) { // the window behind it has to answer the system meanwhile
        SDL_PumpEvents();
        SDL_FlushEvents(SDL_EVENT_KEY_DOWN, SDL_EVENT_MOUSE_WHEEL);
        SDL_Delay(10);
    }
    SDL_RaiseWindow(gfx_window);
    if (!answer) return 0;
    char path[4096];
    const char *file = answer;
    for (const char *a = answer; *a; a++) if (*a == '/' || *a == '\\') file = a + 1;
    snprintf(path, sizeof path, "%s%s", answer, len && !strchr(file, '.') ? ".json" : "");
    SDL_free(answer);
    answer = NULL;
    return give(path, out, n);
}
/// "today at 14:32". Days are in English like the rest of the game, the clock as this computer has it.
uint64_t tyrants_window_day(double ms, uint8_t *out, uint64_t n) {
    static const char *const months[] = {"January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"};
    SDL_DateTime d, today, before;
    SDL_Time t = 0;
    SDL_TimeFormat how = SDL_TIME_FORMAT_24HR;
    SDL_GetCurrentTime(&t);
    if (!SDL_TimeToDateTime((SDL_Time)(ms * 1e6), &d, true) || !SDL_TimeToDateTime(t, &today, true)) return 0;
    before = today;
    before.hour = 12;
    if (SDL_DateTimeToTime(&before, &t)) SDL_TimeToDateTime(t - SDL_SECONDS_TO_NS(86400), &before, true);
    SDL_GetDateTimeLocalePreferences(NULL, &how);
    char time[24], day[40];
    if (how == SDL_TIME_FORMAT_12HR) snprintf(time, sizeof time, "%d:%02d\u00a0%s", (d.hour + 11) % 12 + 1, d.minute, d.hour < 12 ? "AM" : "PM");
    else snprintf(time, sizeof time, "%02d:%02d", d.hour, d.minute);
#define SAME(a) (d.year == a.year && d.month == a.month && d.day == a.day)
    if (SAME(today)) snprintf(day, sizeof day, "today");
    else if (SAME(before)) snprintf(day, sizeof day, "yesterday");
    else if (d.year == today.year) snprintf(day, sizeof day, "%s %d", months[SDL_clamp(d.month, 1, 12) - 1], d.day);
    else snprintf(day, sizeof day, "%s %d, %d", months[SDL_clamp(d.month, 1, 12) - 1], d.day, d.year);
#undef SAME
    char all[72];
    snprintf(all, sizeof all, "%s at %s", day, time);
    return give(all, out, n);
}
/// Says why the game cannot begin: whoever opened it with the mouse sees no other text of it.
void tyrants_window_fault(const uint8_t *s, uint64_t n) {
    char *text = SDL_strndup((const char *)s, n);
    if (text) SDL_ShowSimpleMessageBox(SDL_MESSAGEBOX_ERROR, "Age of Tyrants", text, NULL);
    SDL_free(text);
}
