// Letters, drawn symbols and pictures for the interface, and the style sheets of the web client that it follows, as in mac/text.m.
// HarfBuzz puts the letters in their places and gives their outlines, and what is painted here is painted by `cover`.
#include "host.h"
#include <harfbuzz/hb-ot.h>
#include <harfbuzz/hb.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef __clang__
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Weverything"
#endif
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_JPEG
#define STBI_ONLY_PNG
#define STBI_NO_STDIO
#define STB_IMAGE_STATIC
#include <stb_image.h>
#define STB_IMAGE_WRITE_IMPLEMENTATION
#define STBI_WRITE_NO_STDIO
#define STB_IMAGE_WRITE_STATIC
#include <stb_image_write.h>
#ifdef __clang__
#pragma clang diagnostic pop
#endif

static const double TURN = 6.283185307179586;
static const uint8_t BODY[] = {
#embed "../../fonts/Grenze.ttf"
}, SLANT[] = {
#embed "../../fonts/Grenze-Italic.ttf"
}, HEAD[] = {
#embed "../../fonts/GrenzeGotisch.ttf"
};
/// In the order of apps/web/src/style.css.
static const uint8_t SHEETS[] = {
#embed "../../../../web/src/styles/base.css"
    ,
#embed "../../../../web/src/styles/hud.css"
    ,
#embed "../../../../web/src/styles/screens.css"
    ,
#embed "../../../../web/src/styles/dialogs.css"
    ,
#embed "../../../../web/src/styles/report.css"
    ,
#embed "../../../../web/src/styles/saves.css"
    ,
#embed "../../../../web/src/styles/small.css"
    ,
#embed "../../../../web/src/styles/watch.css"
}, LOGO[] = {
#embed "../../../../web/public/icon.svg"
};
/// Copies a text that comes with the program: 0 for the style sheets, 1 for the picture of the title, and 2 for the folder where the program is.
/// Returns its length.
uint64_t tyrants_text_file(int32_t which, uint8_t *out, uint64_t n) {
    const char *here = which == 2 ? SDL_GetBasePath() : NULL;
    const void *from = which == 2 ? (const void *)(here ? here : "") : which ? LOGO : SHEETS;
    uint64_t len = which == 2 ? strlen(from) : which ? sizeof LOGO : sizeof SHEETS;
    if (which == 2 && len > 1 && strchr("/\\", here[len - 1])) len--;
    if (n >= len) memcpy(out, from, len);
    return len;
}

// ---- lines and areas

typedef struct { double x, y; } Point;
typedef struct { size_t from; bool closed; } Part;
/// Straight lines that follow a drawing. `fine` is how far they may be from it.
typedef struct { Point *p; Part *part; size_t n, parts, room, partRoom; double fine; } Path;

static void *grow(void *p, size_t n, size_t *room, size_t one) {
    if (n < *room) return p;
    *room = *room ? *room * 2 : 64;
    p = realloc(p, *room * one);
    if (!p) abort();
    return p;
}
static void lineTo(Path *p, double x, double y) {
    p->p = grow(p->p, p->n, &p->room, sizeof *p->p);
    p->p[p->n++] = (Point){x, y};
}
static void moveTo(Path *p, double x, double y) {
    if (p->parts && p->part[p->parts - 1].from + 1 == p->n) p->n--, p->parts--; // nothing began at the last place
    p->part = grow(p->part, p->parts, &p->partRoom, sizeof *p->part);
    p->part[p->parts++] = (Part){p->n, false};
    lineTo(p, x, y);
}
static Point now(const Path *p) { return p->n ? p->p[p->n - 1] : (Point){0, 0}; }
static int pieces(double bend, double fine) { return (int)fmin(200, fmax(1, ceil(sqrt(bend / fine)))); }
static void curveTo(Path *p, double ax, double ay, double bx, double by, double x, double y) {
    const Point o = now(p);
    const int n = pieces(.75 * fmax(hypot(o.x - 2 * ax + bx, o.y - 2 * ay + by), hypot(ax - 2 * bx + x, ay - 2 * by + y)), p->fine);
    for (int i = 1; i <= n; i++) {
        const double t = (double)i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
        lineTo(p, a * o.x + b * ax + c * bx + d * x, a * o.y + b * ay + c * by + d * y);
    }
}
static void bendTo(Path *p, double ax, double ay, double x, double y) {
    const Point o = now(p);
    const int n = pieces(.25 * hypot(o.x - 2 * ax + x, o.y - 2 * ay + y), p->fine);
    for (int i = 1; i <= n; i++) {
        const double t = (double)i / n, u = 1 - t;
        lineTo(p, u * u * o.x + 2 * u * t * ax + t * t * x, u * u * o.y + 2 * u * t * ay + t * t * y);
    }
}
static void freePath(Path *p) {
    free(p->p);
    free(p->part);
    *p = (Path){0};
}
static double area(const Point *p, size_t n) {
    double a = 0;
    for (size_t i = 0; i < n; i++) a += p[i].x * p[(i + 1) % n].y - p[(i + 1) % n].x * p[i].y;
    return a;
}
/// The area of a line of this width with round ends and corners: a box for each piece and a disc for each point, all turning the same way.
static Path stroked(const Path *p, double width) {
    Path o = {.fine = p->fine};
    const double r = width / 2;
    const int round = (int)fmin(64, fmax(8, ceil(TURN / 2 / acos(1 - fmin(.9, p->fine / fmax(r, 1e-9))))));
    for (size_t k = 0; k < p->parts; k++) {
        const size_t from = p->part[k].from, to = k + 1 < p->parts ? p->part[k + 1].from : p->n;
        if (to - from < 2) continue;
        for (size_t i = from; i < to; i++) {
            const Point a = p->p[i];
            for (int j = 0; j < round; j++) (j ? lineTo : moveTo)(&o, a.x + r * cos(TURN * j / round), a.y + r * sin(TURN * j / round));
            if (i + 1 == to && !p->part[k].closed) continue;
            const Point b = p->p[i + 1 == to ? from : i + 1];
            const double l = hypot(b.x - a.x, b.y - a.y);
            if (l < 1e-9) continue;
            const double nx = -(b.y - a.y) / l * r, ny = (b.x - a.x) / l * r;
            Point q[4] = {{a.x + nx, a.y + ny}, {a.x - nx, a.y - ny}, {b.x - nx, b.y - ny}, {b.x + nx, b.y + ny}};
            const bool turned = area(q, 4) < 0;
            for (int j = 0; j < 4; j++) (j ? lineTo : moveTo)(&o, q[turned ? 3 - j : j].x, q[turned ? 3 - j : j].y);
        }
    }
    return o;
}

typedef struct { float x; int32_t way; } Cross;
static int byPlace(const void *a, const void *b) { return (((const Cross *)a)->x > ((const Cross *)b)->x) - (((const Cross *)a)->x < ((const Cross *)b)->x); }
/// How much of each pixel lies inside a path, from 0 to 1. Every row is looked at along 16 lines, and along a line exactly.
static float *cover(const Path *p, Place at, int w, int h, bool even) {
    enum { FINE = 16 };
    float *out = calloc((size_t)w * (size_t)h, sizeof *out);
    const size_t rows = (size_t)h * FINE;
    size_t *start = calloc(rows + 2, sizeof *start);
    Cross *all = NULL;
    if (!out || !start) abort();
    for (int step = 0; step < 2; step++) { // counts what each line meets, then keeps it
        for (size_t k = 0; k < p->parts; k++) {
            const size_t from = p->part[k].from, to = k + 1 < p->parts ? p->part[k + 1].from : p->n;
            for (size_t i = from; i < to; i++) {
                Point a = p->p[i], b = p->p[i + 1 == to ? from : i + 1];
                a = (Point){a.x * at.sx + at.x, (a.y * at.sy + at.y) * FINE - .5};
                b = (Point){b.x * at.sx + at.x, (b.y * at.sy + at.y) * FINE - .5};
                if (a.y == b.y) continue;
                const int way = a.y < b.y ? 1 : -1;
                if (way < 0) { const Point t = a; a = b; b = t; }
                const double lean = (b.x - a.x) / (b.y - a.y);
                for (double y = fmax(0, ceil(a.y)); y < b.y && y < (double)rows; y++) {
                    const size_t r = (size_t)y;
                    if (step) all[start[r + 1]++] = (Cross){(float)fmin(w, fmax(0, a.x + (y - a.y) * lean)), way};
                    else start[r + 2]++;
                }
            }
        }
        if (step) break;
        for (size_t r = 0; r < rows; r++) start[r + 2] += start[r + 1];
        all = malloc((start[rows + 1] + 1) * sizeof *all);
        if (!all) abort();
    }
    for (size_t r = 0; r < rows; r++) { // start[r] is where the line begins now
        Cross *c = all + start[r];
        const size_t n = start[r + 1] - start[r];
        if (n < 2) continue;
        qsort(c, n, sizeof *c, byPlace);
        float *row = out + r / FINE * (size_t)w;
        int inside = 0;
        for (size_t i = 0; i + 1 < n; i++) {
            inside += c[i].way;
            if (even ? i & 1 : inside == 0) continue;
            const float a = c[i].x, b = c[i + 1].x;
            const int first = (int)a, last = (int)b;
            if (first == last) { if (first < w) row[first] += (b - a) / FINE; continue; }
            row[first] += ((float)first + 1 - a) / FINE;
            for (int x = first + 1; x < last; x++) row[x] += 1.f / FINE;
            if (last < w) row[last] += (b - (float)last) / FINE;
        }
    }
    free(all);
    free(start);
    return out;
}
/// Lays a colour over pixels as far as each is covered.
static void lay(uint8_t *px, int w, int h, const float *part, const double *c) {
    for (int i = 0; i < w * h; i++) {
        if (part[i] <= 0) continue;
        const double a = fmin(1, part[i]) * c[3];
        for (int k = 0; k < 4; k++) px[i * 4 + k] = (uint8_t)(fmin(255, (k < 3 ? c[k] : 1) * a * 255 + px[i * 4 + k] * (1 - a)) + .5);
    }
}

// ---- letters

enum { LARGE = 1024 }; // steps of a pixel in which HarfBuzz counts
typedef struct { double key[6]; hb_font_t *font; } Font;
static hb_face_t *face(const void *from, size_t len) {
    hb_blob_t *b = hb_blob_create(from, (unsigned)len, HB_MEMORY_MODE_READONLY, NULL, NULL);
    hb_face_t *f = hb_face_create(b, 0);
    hb_blob_destroy(b);
    return f;
}
/// `f` is size, weight, space between letters, and head, slant, even and lining as 0 or 1.
static hb_font_t *font(const double *f, double scale) {
    static hb_face_t *faces[3];
    static Font *fonts;
    static size_t n, room;
    const double key[6] = {f[0] * scale, f[1], f[3], f[4], 0, 0};
    for (size_t i = 0; i < n; i++) if (!memcmp(fonts[i].key, key, sizeof key)) return fonts[i].font;
    if (!faces[0]) {
        faces[0] = face(BODY, sizeof BODY);
        faces[1] = face(SLANT, sizeof SLANT);
        faces[2] = face(HEAD, sizeof HEAD);
    }
    hb_font_t *made = hb_font_create(faces[f[3] > 0 ? 2 : f[4] > 0 ? 1 : 0]);
    const int large = (int)lround(key[0] * LARGE);
    hb_font_set_scale(made, large, large);
    hb_font_set_variations(made, &(hb_variation_t){HB_TAG('w', 'g', 'h', 't'), (float)f[1]}, 1);
    fonts = grow(fonts, n, &room, sizeof *fonts);
    memcpy(fonts[n].key, key, sizeof key);
    fonts[n].font = made;
    return fonts[n++].font;
}
/// Letters that the fonts of the game do not have come from one of the system that does: a player may have any name.
static hb_font_t *other(uint32_t letter, double size) {
    static const char *const files[] = {
#ifdef _WIN32
        "segoeui.ttf", "seguisym.ttf", "msyh.ttc", "YuGothR.ttc", "malgun.ttf", "Nirmala.ttc", "Nirmala.ttf", "LeelawUI.ttf",
#else
        "truetype/dejavu/DejaVuSans.ttf", "TTF/DejaVuSans.ttf", "dejavu-sans-fonts/DejaVuSans.ttf", "truetype/noto/NotoSans-Regular.ttf", "noto/NotoSans-Regular.ttf", "google-noto/NotoSans-Regular.ttf",
        "opentype/noto/NotoSansCJK-Regular.ttc", "noto-cjk/NotoSansCJK-Regular.ttc", "google-noto-sans-cjk-fonts/NotoSansCJK-Regular.ttc", "truetype/wqy/wqy-zenhei.ttc", "truetype/droid/DroidSansFallbackFull.ttf",
#endif
    };
    static hb_font_t *known[SDL_arraysize(files)];
    static bool tried[SDL_arraysize(files)];
    for (size_t i = 0; i < SDL_arraysize(files); i++) {
        if (!tried[i]) {
            char path[512];
            tried[i] = true;
#ifdef _WIN32
            const char *root = SDL_getenv("SYSTEMROOT");
            snprintf(path, sizeof path, "%s\\Fonts\\%s", root ? root : "C:\\Windows", files[i]);
#else
            snprintf(path, sizeof path, "/usr/share/fonts/%s", files[i]);
#endif
            hb_blob_t *b = hb_blob_create_from_file_or_fail(path);
            if (!b) continue;
            hb_face_t *f = hb_face_create(b, 0);
            known[i] = hb_font_create(f);
            hb_face_destroy(f);
            hb_blob_destroy(b);
        }
        hb_codepoint_t glyph;
        if (!known[i] || !hb_font_get_nominal_glyph(known[i], letter, &glyph)) continue;
        const int large = (int)lround(size * LARGE);
        hb_font_set_scale(known[i], large, large);
        return known[i];
    }
    return NULL;
}
typedef struct { Path *to; double x, y; } Pen;
static Pen *pen(void *p) { return p; }
#define AT(n) q->x + x##n / LARGE, q->y + y##n / LARGE
static void penMove(hb_draw_funcs_t *f, void *p, hb_draw_state_t *s, float x1, float y1, void *u) { (void)f, (void)s, (void)u; Pen *q = pen(p); moveTo(q->to, AT(1)); }
static void penLine(hb_draw_funcs_t *f, void *p, hb_draw_state_t *s, float x1, float y1, void *u) { (void)f, (void)s, (void)u; Pen *q = pen(p); lineTo(q->to, AT(1)); }
static void penBend(hb_draw_funcs_t *f, void *p, hb_draw_state_t *s, float x1, float y1, float x2, float y2, void *u) { (void)f, (void)s, (void)u; Pen *q = pen(p); bendTo(q->to, AT(1), AT(2)); }
static void penCurve(hb_draw_funcs_t *f, void *p, hb_draw_state_t *s, float x1, float y1, float x2, float y2, float x3, float y3, void *u) {
    (void)f, (void)s, (void)u;
    Pen *q = pen(p);
    curveTo(q->to, AT(1), AT(2), AT(3));
}
#undef AT
static hb_draw_funcs_t *pens(void) {
    static hb_draw_funcs_t *f;
    if (f) return f;
    f = hb_draw_funcs_create();
    hb_draw_funcs_set_move_to_func(f, penMove, NULL, NULL);
    hb_draw_funcs_set_line_to_func(f, penLine, NULL, NULL);
    hb_draw_funcs_set_quadratic_to_func(f, penBend, NULL, NULL);
    hb_draw_funcs_set_cubic_to_func(f, penCurve, NULL, NULL);
    return f;
}
/// Sets a line of text, and adds the outlines of its letters to `to`, which look up. Returns how wide it is.
static double set(const uint8_t *s, uint64_t n, const double *f, double scale, Path *to) {
    hb_font_t *own = font(f, scale);
    hb_feature_t how[4];
    unsigned hows = 0;
#define FEATURE(a, b, c, d, on) how[hows++] = (hb_feature_t){HB_TAG(a, b, c, d), on, HB_FEATURE_GLOBAL_START, HB_FEATURE_GLOBAL_END}
    if (f[5] > 0) FEATURE('t', 'n', 'u', 'm', 1);
    if (f[6] > 0) FEATURE('l', 'n', 'u', 'm', 1);
    if (f[2] != 0) { FEATURE('l', 'i', 'g', 'a', 0); FEATURE('c', 'l', 'i', 'g', 0); }
#undef FEATURE
    const char *at = (const char *)s;
    size_t left = n;
    double x = 0;
    static hb_buffer_t *b;
    if (!b) b = hb_buffer_create();
    while (left) { // as much as one font can write
        const char *from = at;
        hb_font_t *with = NULL;
        while (left) {
            const char *before = at;
            const size_t was = left;
            const uint32_t c = SDL_StepUTF8(&at, &left);
            hb_codepoint_t glyph;
            hb_font_t *one = hb_font_get_nominal_glyph(own, c, &glyph) ? own : other(c, f[0] * scale);
            if (!one) one = own;
            if (with && one != with) { at = before; left = was; break; }
            with = one;
        }
        hb_buffer_clear_contents(b);
        hb_buffer_add_utf8(b, from, (int)(at - from), 0, (int)(at - from));
        hb_buffer_guess_segment_properties(b);
        hb_shape(with, b, how, hows);
        unsigned count;
        const hb_glyph_info_t *g = hb_buffer_get_glyph_infos(b, &count);
        const hb_glyph_position_t *q = hb_buffer_get_glyph_positions(b, &count);
        for (unsigned i = 0; i < count; i++) {
            if (to) hb_font_draw_glyph(with, g[i].codepoint, pens(), &(Pen){to, x + (double)q[i].x_offset / LARGE, (double)q[i].y_offset / LARGE});
            x += (double)q[i].x_advance / LARGE + f[2] * scale;
        }
    }
    return x;
}
double tyrants_text_measure(const uint8_t *s, uint64_t n, const double *f, uint64_t numbers) { return numbers < 7 ? 0 : set(s, n, f, 1, NULL); }
/// How far letters reach above and below their line, in whole pixels.
void tyrants_text_metrics(const double *f, uint64_t numbers, double *out, uint64_t n) {
    if (numbers < 7 || n < 2) return;
    hb_font_extents_t e = {0};
    hb_font_get_h_extents(font(f, 1), &e);
    out[0] = round((double)e.ascender / LARGE);
    out[1] = round(-(double)e.descender / LARGE);
}

// ---- the sheet

static int shelfX, shelfY, shelfH;
/// Finds room on the sheet. When it is full it begins anew, and says so.
static bool place(int w, int h, int *x, int *y) {
    bool same = true;
    if (shelfX + w > SHEET) {
        shelfX = 0;
        shelfY += shelfH;
        shelfH = 0;
    }
    if (shelfY + h > SHEET) {
        shelfX = shelfY = shelfH = 0;
        same = false;
    }
    *x = shelfX;
    *y = shelfY;
    shelfX += w + 1;
    if (h + 1 > shelfH) shelfH = h + 1;
    return same;
}
/// Softens what is painted: a bell curve across, then down.
static void soften(uint8_t *px, int w, int h, double sigma) {
    const int r = (int)ceil(sigma * 3);
    double *k = calloc((size_t)r + 1, sizeof *k), sum = 0;
    float *a = calloc((size_t)(w * h), sizeof *a), *b = calloc((size_t)(w * h), sizeof *b);
    if (!k || !a || !b) abort();
    for (int i = 0; i <= r; i++) sum += (k[i] = exp(-i * i / (2 * sigma * sigma))) * (i ? 2 : 1);
    for (int i = 0; i < w * h; i++) a[i] = px[i * 4 + 3];
    for (int step = 0; step < 2; step++) {
        const int n = step ? h : w, by = step ? w : 1;
        for (int i = 0; i < w * h; i++) {
            const int at = step ? i / w : i % w;
            double v = 0;
            for (int j = -r; j <= r; j++) if (at + j >= 0 && at + j < n) v += a[i + j * by] * k[j < 0 ? -j : j];
            b[i] = (float)(v / sum);
        }
        float *t = a;
        a = b;
        b = t;
    }
    for (int i = 0; i < w * h * 4; i++) px[i] = (uint8_t)(a[i / 4] + .5f);
    free(k);
    free(a);
    free(b);
}
/// Puts painted pixels on the sheet, and frees them. `out` gets where they are, their size, and where in there the thing itself begins.
static int32_t put(uint8_t *px, int w, int h, double ox, double oy, double sigma, double *out) {
    if (!px) {
        memset(out, 0, 6 * sizeof *out);
        return 1;
    }
    if (sigma > 0) soften(px, w, h, sigma);
    int x, y;
    const bool same = place(w, h, &x, &y);
    gfx_sheet(x, y, w, h, px);
    free(px);
    const double all[] = {x, y, w, h, ox, oy};
    memcpy(out, all, sizeof all);
    return same;
}
static uint8_t *paper(int w, int h) { return w < 1 || h < 1 || w > SHEET || h > SHEET ? NULL : calloc((size_t)w * (size_t)h, 4); }
/// Puts white letters on the sheet, `scale` pixels to a point, `part` of a pixel to the right, and softened by `sigma` pixels.
/// Returns 0 when the sheet began anew, and all that was on it is gone.
int32_t tyrants_text_letters(const uint8_t *s, uint64_t n, const double *f, uint64_t numbers, double scale, double part, double sigma, double *out, uint64_t outs) {
    if (numbers < 7 || outs < 6) return 1;
    Path p = {.fine = .04};
    set(s, n, f, scale, &p);
    if (!p.n) {
        freePath(&p);
        return put(NULL, 0, 0, 0, 0, 0, out);
    }
    double x0 = p.p[0].x, x1 = x0, y0 = p.p[0].y, y1 = y0;
    for (size_t i = 0; i < p.n; i++) {
        x0 = fmin(x0, p.p[i].x), x1 = fmax(x1, p.p[i].x);
        y0 = fmin(y0, p.p[i].y), y1 = fmax(y1, p.p[i].y);
    }
    const double room = 2 + ceil(sigma * 3), left = floor(x0) - room, low = floor(y0) - room;
    const int w = (int)(ceil(x1) + room + 1 - left), h = (int)(ceil(y1) + room - low);
    uint8_t *px = paper(w, h);
    if (px) {
        float *c = cover(&p, (Place){1, -1, -left + part, h + low}, w, h, false);
        lay(px, w, h, c, (double[]){1, 1, 1, 1});
        free(c);
    }
    freePath(&p);
    return put(px, w, h, -left, h + low, sigma, out);
}
void draw_text(uint8_t *px, int w, int h, const char *text, double size, double x, double y, const double colour[4]) {
    Path p = {.fine = .04};
    set((const uint8_t *)text, strlen(text), (double[]){size, 500, 0, 0, 0, 0, 0}, 1, &p);
    float *c = cover(&p, (Place){1, -1, x, y}, w, h, false);
    lay(px, w, h, c, colour);
    free(c);
    freePath(&p);
}
double draw_width(const char *text, double size) { return set((const uint8_t *)text, strlen(text), (double[]){size, 500, 0, 0, 0, 0, 0}, 1, NULL); }

// ---- drawn symbols

static bool colour(const char *s, double *c) {
    if (!strncmp(s, "rgba(", 5)) return sscanf(s, "rgba(%lf,%lf,%lf,%lf)", &c[0], &c[1], &c[2], &c[3]) == 4 && (c[0] /= 255, c[1] /= 255, c[2] /= 255, true);
    unsigned v;
    if (*s != '#' || sscanf(s + 1, "%x", &v) != 1) return false;
    const size_t n = strcspn(s + 1, " ");
    if (n == 3) v = (v >> 8 & 15) * 0x11000000u | (v >> 4 & 15) * 0x110000u | (v & 15) * 0x1100u | 255;
    if (n == 6) v = v << 8 | 255;
    for (int i = 0; i < 4; i++) c[i] = (v >> (24 - i * 8) & 255) / 255.;
    return true;
}
static double number(const char **s) {
    while (**s == ' ' || **s == ',') ++*s;
    const char *a = *s;
    if (*a == '-' || *a == '+') a++;
    bool dot = false;
    while ((*a >= '0' && *a <= '9') || (*a == '.' && !dot)) dot |= *a++ == '.';
    char one[40];
    snprintf(one, sizeof one, "%.*s", (int)(a - *s), *s);
    *s = a > *s || !*a ? a : *s + 1;
    return strtod(one, NULL);
}
static double flag(const char **s) {
    while (**s == ' ' || **s == ',') ++*s;
    return **s && *(*s)++ == '1';
}
/// Part of an ellipse from the point where the path is to (x, y), as SVG asks for it.
static void arc(Path *p, double rx, double ry, double turn, bool large, bool sweep, double x, double y) {
    const Point a = now(p);
    const double t = turn * TURN / 360, dx = (a.x - x) / 2, dy = (a.y - y) / 2, u = (cos(t) * dx + sin(t) * dy) / rx, v = (-sin(t) * dx + cos(t) * dy) / ry, d = u * u + v * v;
    if (d == 0) return;
    if (d > 1) {
        rx *= sqrt(d);
        ry *= sqrt(d);
    }
    const double k = d >= 1 ? 0 : sqrt((1 - d) / d) * (large == sweep ? -1 : 1), g = d > 1 ? 1 / sqrt(d) : 1, cu = k * v * g, cv = -k * u * g;
    const double from = atan2(v * g - cv, u * g - cu);
    double by = atan2(-v * g - cv, -u * g - cu) - from;
    if (sweep && by < 0) by += TURN;
    if (!sweep && by > 0) by -= TURN;
    const double mx = cos(t) * cu * rx - sin(t) * cv * ry + (a.x + x) / 2, my = sin(t) * cu * rx + cos(t) * cv * ry + (a.y + y) / 2;
    const int n = (int)fmin(200, fmax(2, ceil(fabs(by) / 2 / acos(1 - fmin(.5, p->fine / fmax(rx, ry))))));
    for (int i = 1; i <= n; i++) {
        const double q = from + by * i / n, ex = rx * cos(q), ey = ry * sin(q);
        lineTo(p, cos(t) * ex - sin(t) * ey + mx, sin(t) * ex + cos(t) * ey + my);
    }
}
static Path path(const char *s, double fine) {
    Path p = {.fine = fine};
    char k = 0;
    Point last = {0, 0}, bend = {0, 0};
    while (*s) {
        if (*s == ' ' || *s == ',' || *s == '\n') { s++; continue; }
        if (strchr("MmLlHhVvCcSsQqAaZz", *s)) k = *s++;
        const Point at = now(&p), o = k >= 'a' ? at : (Point){0, 0};
#define N number(&s)
#define PAIR(a) const double a##x = o.x + N, a##y = o.y + N
        switch (k & ~32) {
            case 'M': { PAIR(a); moveTo(&p, ax, ay); last = (Point){ax, ay}; k = k == 'M' ? 'L' : 'l'; break; }
            case 'L': { PAIR(a); lineTo(&p, ax, ay); break; }
            case 'H': { const double x = o.x + N; lineTo(&p, x, at.y); break; }
            case 'V': { const double y = o.y + N; lineTo(&p, at.x, y); break; }
            case 'C': { PAIR(a); PAIR(b); PAIR(c); curveTo(&p, ax, ay, bx, by, cx, cy); bend = (Point){bx, by}; break; }
            case 'S': { PAIR(a); PAIR(b); curveTo(&p, 2 * at.x - bend.x, 2 * at.y - bend.y, ax, ay, bx, by); bend = (Point){ax, ay}; break; }
            case 'Q': { PAIR(a); PAIR(b); bendTo(&p, ax, ay, bx, by); break; }
            case 'A': { const double rx = N, ry = N, turn = N; const bool large = flag(&s) > 0, sweep = flag(&s) > 0; PAIR(a); arc(&p, rx, ry, turn, large, sweep, ax, ay); break; }
            case 'Z': if (p.parts) p.part[p.parts - 1].closed = true; moveTo(&p, last.x, last.y); k = 0; break;
            default: s++;
        }
#undef PAIR
#undef N
    }
    return p;
}
void draw_symbol(uint8_t *px, int w, int h, const char *lines, Place at) {
    char *all = SDL_strdup(lines), *rest = all;
    while (rest && *rest) {
        char *q[5] = {rest}, *end = strchr(rest, '\n');
        rest = end ? end + 1 : NULL;
        if (end) *end = 0;
        int n = 1;
        for (char *a = q[0]; n < 5 && (a = strchr(a, '|')); n++) { *a++ = 0; q[n] = a; }
        if (n < 4) continue;
        if (!strcmp(q[0], "at")) { // what comes after it stands there, and is as large
            const double k = strtod(q[3], NULL);
            at.x += strtod(q[1], NULL) * at.sx;
            at.y += strtod(q[2], NULL) * at.sy;
            at.sx *= k;
            at.sy *= k;
            continue;
        }
        Path p = path(q[3], .04 / fmax(1e-6, fmax(fabs(at.sx), fabs(at.sy))));
        double k[4];
        if (colour(q[0], k)) {
            float *c = cover(&p, at, w, h, n > 4);
            lay(px, w, h, c, k);
            free(c);
        }
        if (colour(q[1], k)) {
            Path o = stroked(&p, strtod(q[2], NULL));
            float *c = cover(&o, at, w, h, false);
            lay(px, w, h, c, k);
            free(c);
            freePath(&o);
        }
        freePath(&p);
    }
    SDL_free(all);
}
/// Puts a drawn symbol on the sheet, w by h pixels large. `across` is how wide the drawing says it is.
int32_t tyrants_text_symbol(const uint8_t *s, uint64_t n, double across, double w, double h, double sigma, double *out, uint64_t outs) {
    if (outs < 6) return 1;
    const double room = ceil(sigma * 3);
    const int wide = (int)ceil(w + 2 * room), high = (int)ceil(h + 2 * room);
    uint8_t *px = paper(wide, high);
    char *lines = SDL_strndup((const char *)s, n);
    if (px && lines) draw_symbol(px, wide, high, lines, (Place){w / across, h / across, room, room});
    SDL_free(lines);
    return put(px, wide, high, room, room, sigma, out);
}

// ---- picture files

/// Reads a picture file: its size into `size`, and its colours into `out` when they fit there.
int32_t tyrants_text_picture(const uint8_t *s, uint64_t n, int32_t *size, uint64_t sizes, uint8_t *out, uint64_t outs) {
    int w, h, k;
    if (sizes < 2 || n > INT32_MAX || !stbi_info_from_memory(s, (int)n, &w, &h, &k)) return 0;
    size[0] = w;
    size[1] = h;
    if (outs < (uint64_t)w * (uint64_t)h * 4) return 1;
    uint8_t *px = stbi_load_from_memory(s, (int)n, &w, &h, &k, 4);
    if (!px) return 0;
    for (size_t i = 0; i < (size_t)w * (size_t)h * 4; i++) out[i] = i % 4 == 3 ? px[i] : (uint8_t)((px[i] * px[i | 3] + 127) / 255);
    stbi_image_free(px);
    return 1;
}
typedef struct { uint8_t *out; uint64_t room, n; } File;
static void more(void *to, void *data, int n) {
    File *f = to;
    if (f->n + (uint64_t)n <= f->room) memcpy(f->out + f->n, data, (size_t)n);
    f->n += (uint64_t)n;
}
/// Makes a PNG of these colours. Returns how long it is; it is copied when it fits.
uint64_t tyrants_text_png(const uint8_t *px, uint64_t n, int32_t w, int32_t h, uint8_t *out, uint64_t outs) {
    if (w < 1 || h < 1 || n < (uint64_t)w * (uint64_t)h * 4) return 0;
    const size_t all = (size_t)w * (size_t)h;
    uint8_t *three = malloc(all * 3);
    if (!three) return 0;
    for (size_t i = 0; i < all; i++) memcpy(three + i * 3, px + i * 4, 3);
    File f = {out, outs, 0};
    const int ok = stbi_write_png_to_func(more, &f, w, h, 3, three, w * 3);
    free(three);
    return ok ? f.n : 0;
}
/// The icon of the website as a window shows it. False when it cannot be read.
bool draw_icon(uint8_t *px, int side) {
    char *all = SDL_strndup((const char *)LOGO, sizeof LOGO), *at = all ? strstr(all, "<g id=\"large\"") : NULL;
    if (at) {
        const Place whole = {side / 100., side / 100., 0, 0};
        memset(px, 0, (size_t)side * (size_t)side * 4);
        draw_symbol(px, side, side, "#a32c1e||0|M19 0H81A19 19 0 0 1 100 19V81A19 19 0 0 1 81 100H19A19 19 0 0 1 0 81V19A19 19 0 0 1 19 0Z", whole);
        while ((at = strstr(at, " d=\""))) {
            char *end = strchr(at += 4, '"'), one[1024];
            if (!end) break;
            snprintf(one, sizeof one, "#fff1d5||0|%.*s|", (int)(end - at), at);
            for (char *c = one; *c; c++) if (*c == '\n') *c = ' ';
            draw_symbol(px, side, side, one, whole);
            at = end;
        }
    }
    SDL_free(all);
    return all != NULL;
}
