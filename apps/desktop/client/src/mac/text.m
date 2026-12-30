// Letters, drawn symbols and pictures for the interface, and the style sheets of the web client that it follows.
// Everything goes onto one large sheet, from which mac/gfx.m paints it.
#import <CoreText/CoreText.h>
#import <Foundation/Foundation.h>
#import <ImageIO/ImageIO.h>
#include <stdint.h>
#include "host.h"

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
/// Copies a text that comes with the program: 0 for the style sheets, 1 for the picture of the title, and 2 for the folder with the rest: the
/// Resources of the app, or where the program is when it is not in one. Returns its length.
uint64_t tyrants_text_file(int32_t which, uint8_t *out, uint64_t n) {
    @autoreleasepool {
        const char *rest = NSBundle.mainBundle.resourcePath.fileSystemRepresentation ?: "";
        const void *from = which == 2 ? (const void *)rest : which ? LOGO : SHEETS;
        const uint64_t len = which == 2 ? strlen(rest) : which ? sizeof LOGO : sizeof SHEETS;
        if (n >= len) memcpy(out, from, len);
        return len;
    }
}

/// `f` is size, weight, space between letters, and head, slant, even and lining as 0 or 1.
static CTFontRef font(const double *f, double scale) {
    static NSMutableDictionary *fonts;
    if (!fonts) fonts = [NSMutableDictionary new];
    NSString *key = [NSString stringWithFormat:@"%g %g %g %g %g %g", f[0] * scale, f[1], f[3], f[4], f[5], f[6]];
    id known = fonts[key];
    if (known) return (__bridge CTFontRef)known;
    const uint8_t *from = f[3] > 0 ? HEAD : f[4] > 0 ? SLANT : BODY;
    const NSUInteger len = f[3] > 0 ? sizeof HEAD : f[4] > 0 ? sizeof SLANT : sizeof BODY;
    NSData *data = [NSData dataWithBytesNoCopy:(void *)(uintptr_t)from length:len freeWhenDone:NO];
    CTFontDescriptorRef plain = CTFontManagerCreateFontDescriptorFromData((__bridge CFDataRef)data);
    NSMutableArray *features = [NSMutableArray new];
    void (^feature)(NSString *) = ^(NSString *tag) { [features addObject:@{(id)kCTFontOpenTypeFeatureTag : tag, (id)kCTFontOpenTypeFeatureValue : @1}]; };
    if (f[5] > 0) feature(@"tnum");
    if (f[6] > 0) feature(@"lnum");
    NSDictionary *more = @{(id)kCTFontVariationAttribute : @{@(0x77676874) : @(f[1])}, (id)kCTFontFeatureSettingsAttribute : features};
    CTFontDescriptorRef d = CTFontDescriptorCreateCopyWithAttributes(plain, (__bridge CFDictionaryRef)more);
    CTFontRef made = CTFontCreateWithFontDescriptor(d, f[0] * scale, NULL);
    fonts[key] = (__bridge id)made;
    CFRelease(plain);
    CFRelease(d);
    CFRelease(made);
    return (__bridge CTFontRef)fonts[key];
}
static CTLineRef line(const uint8_t *s, uint64_t n, const double *f, double scale) CF_RETURNS_RETAINED {
    NSString *text = [[NSString alloc] initWithBytes:s length:n encoding:NSUTF8StringEncoding] ?: @"";
    NSMutableDictionary *look = [@{(id)kCTFontAttributeName : (__bridge id)font(f, scale), (id)kCTForegroundColorFromContextAttributeName : @YES} mutableCopy];
    if (f[2] != 0) {
        look[(id)kCTKernAttributeName] = @(f[2] * scale);
        look[(id)kCTLigatureAttributeName] = @0;
    }
    return CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)[[NSAttributedString alloc] initWithString:text attributes:look]);
}
double tyrants_text_measure(const uint8_t *s, uint64_t n, const double *f, uint64_t numbers) {
    if (numbers < 7) return 0;
    @autoreleasepool {
        CTLineRef l = line(s, n, f, 1);
        double w = CTLineGetTypographicBounds(l, NULL, NULL, NULL);
        CFRelease(l);
        return w;
    }
}
/// How far letters reach above and below their line, in whole pixels.
void tyrants_text_metrics(const double *f, uint64_t numbers, double *out, uint64_t n) {
    if (numbers < 7 || n < 2) return;
    @autoreleasepool {
        out[0] = round(CTFontGetAscent(font(f, 1)));
        out[1] = round(CTFontGetDescent(font(f, 1)));
    }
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
    for (int i = 0; i <= r; i++) sum += (k[i] = exp(-i * i / (2 * sigma * sigma))) * (i ? 2 : 1);
    float *a = calloc((size_t)(w * h), sizeof *a), *b = calloc((size_t)(w * h), sizeof *b);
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
/// Paints something of w by h pixels, `ox` and `oy` being where its own beginning lies in there. `out` gets where it is on the sheet, its size and that beginning.
static int32_t put(int w, int h, double ox, double oy, double sigma, bool letters, double *out, void (^paint)(CGContextRef)) {
    if (w < 1 || h < 1 || w > SHEET || h > SHEET) {
        memset(out, 0, 6 * sizeof *out);
        return 1;
    }
    uint8_t *px = calloc((size_t)w * (size_t)h, 4);
    CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef c = CGBitmapContextCreate(px, (size_t)w, (size_t)h, 8, (size_t)w * 4, rgb, (CGBitmapInfo)(letters ? kCGImageAlphaNoneSkipLast : kCGImageAlphaPremultipliedLast));
    paint(c);
    CGContextRelease(c);
    CGColorSpaceRelease(rgb);
    if (letters) for (int i = 0; i < w * h; i++) memset(px + i * 4, px[i * 4 + 1], 4); // how bright it is says how much of it is there
    if (sigma > 0) soften(px, w, h, sigma);
    int x, y;
    const bool same = place(w, h, &x, &y);
    gfx_sheet(x, y, w, h, px);
    free(px);
    const double all[] = {x, y, w, h, ox, oy};
    memcpy(out, all, sizeof all);
    return same;
}
/// Puts white letters on the sheet, `scale` pixels to a point, `part` of a pixel to the right, and softened by `sigma` pixels.
/// Returns 0 when the sheet began anew, and all that was on it is gone.
int32_t tyrants_text_letters(const uint8_t *s, uint64_t n, const double *f, uint64_t numbers, double scale, double part, double sigma, double *out, uint64_t outs) {
    if (numbers < 7 || outs < 6) return 1;
    @autoreleasepool {
        CTLineRef l = line(s, n, f, scale);
        const CGRect r = CTLineGetBoundsWithOptions(l, kCTLineBoundsUseGlyphPathBounds);
        const double room = 2 + ceil(sigma * 3), left = floor(CGRectGetMinX(r)) - room, low = floor(CGRectGetMinY(r)) - room;
        const int w = (int)(ceil(CGRectGetMaxX(r)) + room + 1 - left), h = (int)(ceil(CGRectGetMaxY(r)) + room - low);
        const int32_t same = put(CGRectIsEmpty(r) ? 0 : w, h, -left, h + low, sigma, true, out, ^(CGContextRef c) {
            CGContextSetShouldSmoothFonts(c, true);
            CGContextSetAllowsFontSubpixelPositioning(c, true);
            CGContextSetShouldSubpixelPositionFonts(c, true);
            CGContextSetAllowsFontSubpixelQuantization(c, false);
            CGContextSetShouldSubpixelQuantizeFonts(c, false);
            CGContextSetRGBFillColor(c, 1, 1, 1, 1);
            CGContextSetTextPosition(c, -left + part, -low);
            CTLineDraw(l, c);
        });
        CFRelease(l);
        return same;
    }
}

static bool colour(const char *s, CGFloat *c) {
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
    const double v = strtod([[NSString alloc] initWithBytes:*s length:(NSUInteger)(a - *s) encoding:NSASCIIStringEncoding].UTF8String, NULL);
    *s = a > *s || !*a ? a : *s + 1;
    return v;
}
static double flag(const char **s) {
    while (**s == ' ' || **s == ',') ++*s;
    return **s && *(*s)++ == '1';
}
/// Part of an ellipse from the point where the path is to (x, y), as SVG asks for it.
static void arc(CGMutablePathRef p, double rx, double ry, double turn, bool large, bool sweep, double x, double y) {
    const CGPoint a = CGPathGetCurrentPoint(p);
    const double t = turn * M_PI / 180, dx = (a.x - x) / 2, dy = (a.y - y) / 2, u = (cos(t) * dx + sin(t) * dy) / rx, v = (-sin(t) * dx + cos(t) * dy) / ry, d = u * u + v * v;
    if (d == 0) return;
    if (d > 1) {
        rx *= sqrt(d);
        ry *= sqrt(d);
    }
    const double k = d >= 1 ? 0 : sqrt((1 - d) / d) * (large == sweep ? -1 : 1), g = d > 1 ? 1 / sqrt(d) : 1, cu = k * v * g, cv = -k * u * g;
    const double from = atan2(v * g - cv, u * g - cu);
    double by = atan2(-v * g - cv, -u * g - cu) - from;
    if (sweep && by < 0) by += 2 * M_PI;
    if (!sweep && by > 0) by -= 2 * M_PI;
    const double mx = cos(t) * cu * rx - sin(t) * cv * ry + (a.x + x) / 2, my = sin(t) * cu * rx + cos(t) * cv * ry + (a.y + y) / 2;
    const CGAffineTransform m = CGAffineTransformScale(CGAffineTransformRotate(CGAffineTransformMakeTranslation(mx, my), t), rx, ry);
    CGPathAddRelativeArc(p, &m, 0, 0, 1, from, by);
}
static CGPathRef path(const char *s) CF_RETURNS_RETAINED {
    CGMutablePathRef p = CGPathCreateMutable();
    char k = 0;
    CGPoint last = {0, 0}, bend = {0, 0};
    while (*s) {
        if (*s == ' ' || *s == ',' || *s == '\n') { s++; continue; }
        if (strchr("MmLlHhVvCcSsQqAaZz", *s)) k = *s++;
        const CGPoint at = CGPathIsEmpty(p) ? CGPointZero : CGPathGetCurrentPoint(p), o = k >= 'a' ? at : CGPointZero;
#define N number(&s)
#define PAIR(a) const double a##x = o.x + N, a##y = o.y + N
        switch (k & ~32) {
            case 'M': { PAIR(a); CGPathMoveToPoint(p, NULL, ax, ay); last = (CGPoint){ax, ay}; k = k == 'M' ? 'L' : 'l'; break; }
            case 'L': { PAIR(a); CGPathAddLineToPoint(p, NULL, ax, ay); break; }
            case 'H': { const double x = o.x + N; CGPathAddLineToPoint(p, NULL, x, at.y); break; }
            case 'V': { const double y = o.y + N; CGPathAddLineToPoint(p, NULL, at.x, y); break; }
            case 'C': { PAIR(a); PAIR(b); PAIR(c); CGPathAddCurveToPoint(p, NULL, ax, ay, bx, by, cx, cy); bend = (CGPoint){bx, by}; break; }
            case 'S': { PAIR(a); PAIR(b); CGPathAddCurveToPoint(p, NULL, 2 * at.x - bend.x, 2 * at.y - bend.y, ax, ay, bx, by); bend = (CGPoint){ax, ay}; break; }
            case 'Q': { PAIR(a); PAIR(b); CGPathAddQuadCurveToPoint(p, NULL, ax, ay, bx, by); break; }
            case 'A': { const double rx = N, ry = N, turn = N; const bool large = flag(&s) > 0, sweep = flag(&s) > 0; PAIR(a); arc(p, rx, ry, turn, large, sweep, ax, ay); break; }
            case 'Z': CGPathCloseSubpath(p); CGPathMoveToPoint(p, NULL, last.x, last.y); k = 0; break;
            default: s++;
        }
#undef PAIR
#undef N
    }
    return p;
}
void draw_symbol(CGContextRef c, const char *lines) {
    CGContextSetLineCap(c, kCGLineCapRound);
    CGContextSetLineJoin(c, kCGLineJoinRound);
    for (NSString *one in [@(lines) componentsSeparatedByString:@"\n"]) {
        NSArray<NSString *> *q = [one componentsSeparatedByString:@"|"];
        if (q.count < 4) continue;
        if ([q[0] isEqual:@"at"]) { // what comes after it stands there, and is as large
            CGContextTranslateCTM(c, q[1].doubleValue, q[2].doubleValue);
            CGContextScaleCTM(c, q[3].doubleValue, q[3].doubleValue);
            continue;
        }
        CGPathRef p = path(q[3].UTF8String);
        CGFloat k[4];
        if (colour(q[0].UTF8String, k)) {
            CGContextSetRGBFillColor(c, k[0], k[1], k[2], k[3]);
            CGContextAddPath(c, p);
            if (q.count > 4) CGContextEOFillPath(c); else CGContextFillPath(c);
        }
        if (colour(q[1].UTF8String, k)) {
            CGContextSetRGBStrokeColor(c, k[0], k[1], k[2], k[3]);
            CGContextSetLineWidth(c, q[2].doubleValue);
            CGContextAddPath(c, p);
            CGContextStrokePath(c);
        }
        CGPathRelease(p);
    }
}
void draw_header(CGContextRef c, CGSize s, double x) {
    NSString *icon = [[NSString alloc] initWithBytes:LOGO length:sizeof LOGO encoding:NSUTF8StringEncoding];
    NSString *(^between)(NSString *, NSString *, NSString *) = ^(NSString *in, NSString *a, NSString *b) {
        NSArray<NSString *> *parts = [in componentsSeparatedByString:a];
        return parts.count > 1 ? [parts[1] componentsSeparatedByString:b][0] : @"";
    };
    NSString *small = between(icon, @"<g id=\"small\"", @"</g>"), *bone = between(small, @"fill=\"", @"\"");
    CGFloat red[4], ink[4];
    if (!colour(between(icon, @"fill=\"", @"\"").UTF8String, red) || !colour(bone.UTF8String, ink)) return;
    CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGGradientRef fade = CGGradientCreateWithColorComponents(rgb, (CGFloat[]){red[0], red[1], red[2], 1, red[0] * .3, red[1] * .3, red[2] * .3, 1}, NULL, 2);
    CGContextDrawLinearGradient(c, fade, CGPointZero, CGPointMake(s.width, 0), 0);
    CGGradientRelease(fade);
    CGColorSpaceRelease(rgb);

    const double size = 18;
    CGContextSaveGState(c);
    CGContextTranslateCTM(c, x, (s.height + size) / 2);
    CGContextScaleCTM(c, size / 100, -size / 100);
    NSArray<NSString *> *d = [[small stringByReplacingOccurrencesOfString:@"\n" withString:@" "] componentsSeparatedByString:@" d=\""];
    for (NSUInteger i = 1; i < d.count; i++) draw_symbol(c, [NSString stringWithFormat:@"%@||0|%@|", bone, [d[i] componentsSeparatedByString:@"\""][0]].UTF8String);
    CGContextRestoreGState(c);

    const char *name = "Age of Tyrants";
    CTLineRef l = line((const uint8_t *)name, strlen(name), (double[]){18, 700, 0, 1, 0, 0, 0}, 1);
    CGContextSetRGBFillColor(c, ink[0], ink[1], ink[2], 1);
    CGContextSetTextPosition(c, x + size + 7, s.height / 2 - 5);
    CTLineDraw(l, c);
    CFRelease(l);
}
/// Puts a drawn symbol on the sheet, w by h pixels large. `across` is how wide the drawing says it is.
int32_t tyrants_text_symbol(const uint8_t *s, uint64_t n, double across, double w, double h, double sigma, double *out, uint64_t outs) {
    if (outs < 6) return 1;
    @autoreleasepool {
        NSString *lines = [[NSString alloc] initWithBytes:s length:n encoding:NSUTF8StringEncoding] ?: @"";
        const double room = ceil(sigma * 3), high = ceil(h + 2 * room);
        return put((int)ceil(w + 2 * room), (int)high, room, room, sigma, false, out, ^(CGContextRef c) {
            CGContextTranslateCTM(c, room, high - room);
            CGContextScaleCTM(c, w / across, -h / across);
            draw_symbol(c, lines.UTF8String);
        });
    }
}

// ---- picture files

/// Reads a picture file: its size into `size`, and its colours into `out` when they fit there.
int32_t tyrants_text_picture(const uint8_t *s, uint64_t n, int32_t *size, uint64_t sizes, uint8_t *out, uint64_t outs) {
    if (sizes < 2) return 0;
    @autoreleasepool {
        CGImageSourceRef from = CGImageSourceCreateWithData((__bridge CFDataRef)[NSData dataWithBytesNoCopy:(void *)(uintptr_t)s length:n freeWhenDone:NO], NULL);
        CGImageRef im = from ? CGImageSourceCreateImageAtIndex(from, 0, NULL) : NULL;
        if (from) CFRelease(from);
        if (!im) return 0;
        const size_t w = CGImageGetWidth(im), h = CGImageGetHeight(im);
        size[0] = (int32_t)w;
        size[1] = (int32_t)h;
        if (outs >= w * h * 4) {
            CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
            CGContextRef c = CGBitmapContextCreate(out, w, h, 8, w * 4, rgb, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
            CGContextSetBlendMode(c, kCGBlendModeCopy);
            CGContextDrawImage(c, CGRectMake(0, 0, w, h), im);
            CGContextRelease(c);
            CGColorSpaceRelease(rgb);
        }
        CGImageRelease(im);
        return 1;
    }
}
/// Makes a PNG of these colours. Returns how long it is; it is copied when it fits.
uint64_t tyrants_text_png(const uint8_t *px, uint64_t n, int32_t w, int32_t h, uint8_t *out, uint64_t outs) {
    if (w < 1 || h < 1 || n < (uint64_t)w * (uint64_t)h * 4) return 0;
    @autoreleasepool {
        CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
        CGDataProviderRef from = CGDataProviderCreateWithData(NULL, px, n, NULL);
        CGImageRef im = CGImageCreate((size_t)w, (size_t)h, 8, 32, (size_t)w * 4, rgb, (CGBitmapInfo)kCGImageAlphaNoneSkipLast, from, NULL, false, kCGRenderingIntentDefault);
        NSMutableData *made = [NSMutableData new];
        CGImageDestinationRef to = CGImageDestinationCreateWithData((__bridge CFMutableDataRef)made, CFSTR("public.png"), 1, NULL);
        CGImageDestinationAddImage(to, im, NULL);
        CGImageDestinationFinalize(to);
        CFRelease(to);
        CGImageRelease(im);
        CGDataProviderRelease(from);
        CGColorSpaceRelease(rgb);
        if (made.length <= outs) memcpy(out, made.bytes, made.length);
        return made.length;
    }
}
