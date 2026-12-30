// The window of the game: what the player does in it, the pointer, and the few things that only the system can show.
#import <AppKit/AppKit.h>
#import <QuartzCore/CAMetalLayer.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#include "host.h"

enum { KEY = 1, KEY_UP, TEXT, DOWN, UP, MOVE, WHEEL, PINCH, SIZE, BLUR, CLOSE, OUT, DRAG_END };
enum { SHIFT = 1, CTRL = 2, ALT = 4, META = 8 };
enum { NUMBERS = 8, ROOM = 256 };
typedef struct { int32_t kind; double n[NUMBERS]; char text[64]; } Event;

static Event line[ROOM];
static int first, count;
static NSWindow *window;
static CAMetalLayer *layer;
static NSMutableDictionary<NSString *, NSCursor *> *made;
static NSCursor *pointer;
static int32_t mods;

static NSString *str(const uint8_t *s, uint64_t n) { return [[NSString alloc] initWithBytes:s length:n encoding:NSUTF8StringEncoding] ?: @""; }
static uint64_t give(NSString *s, uint8_t *out, uint64_t n) {
    const uint64_t len = [s lengthOfBytesUsingEncoding:NSUTF8StringEncoding];
    if (len <= n) memcpy(out, s.UTF8String, len);
    return len;
}
static Event *add(int32_t kind) {
    // a pointer that moves on, before anyone asked where it was, is where it is now
    if (kind == MOVE && count && line[(first + count - 1) % ROOM].kind == MOVE) count--;
    if (count == ROOM) { first = (first + 1) % ROOM; count--; }
    Event *e = &line[(first + count++) % ROOM];
    *e = (Event){.kind = kind};
    e->n[3] = mods;
    return e;
}

/// The names that web pages use for the keys, by the number of the key.
static const char *const KEYS[128] = {
    [0] = "KeyA", "KeyS", "KeyD", "KeyF", "KeyH", "KeyG", "KeyZ", "KeyX", "KeyC", "KeyV", "IntlBackslash", "KeyB", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyY", "KeyT",
    "Digit1", "Digit2", "Digit3", "Digit4", "Digit6", "Digit5", "Equal", "Digit9", "Digit7", "Minus", "Digit8", "Digit0", "BracketRight", "KeyO", "KeyU", "BracketLeft", "KeyI", "KeyP",
    "Enter", "KeyL", "KeyJ", "Quote", "KeyK", "Semicolon", "Backslash", "Comma", "Slash", "KeyN", "KeyM", "Period", "Tab", "Space", "Backquote", "Backspace",
    [53] = "Escape", [65] = "NumpadDecimal", [67] = "NumpadMultiply", [69] = "NumpadAdd", [75] = "NumpadDivide", [76] = "NumpadEnter", [78] = "NumpadSubtract", [81] = "NumpadEqual",
    "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6", "Numpad7", [91] = "Numpad8", "Numpad9",
    [96] = "F5", "F6", "F7", "F3", "F8", "F9", [103] = "F11", [109] = "F10", [111] = "F12", [115] = "Home", "PageUp", "Delete", "F4", "End", "F2", "PageDown", "F1", "ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp",
};
static const char *key(NSEvent *e) { return e.keyCode < 128 && KEYS[e.keyCode] ? KEYS[e.keyCode] : ""; }

@interface Field : NSView <NSWindowDelegate>
@end
@implementation Field
- (CALayer *)makeBackingLayer { return layer; }
- (BOOL)isFlipped { return YES; }
- (BOOL)acceptsFirstResponder { return YES; }
- (BOOL)acceptsFirstMouse:(NSEvent *)e { (void)e; return YES; }
- (void)viewDidChangeBackingProperties { layer.contentsScale = self.window.backingScaleFactor; add(SIZE); }
- (void)setFrameSize:(NSSize)s { [super setFrameSize:s]; add(SIZE); }
- (void)updateTrackingAreas {
    [super updateTrackingAreas];
    for (NSTrackingArea *a in self.trackingAreas) [self removeTrackingArea:a];
    [self addTrackingArea:[[NSTrackingArea alloc] initWithRect:NSZeroRect options:NSTrackingMouseMoved | NSTrackingMouseEnteredAndExited | NSTrackingCursorUpdate | NSTrackingActiveInKeyWindow | NSTrackingInVisibleRect owner:self userInfo:nil]];
}
- (void)cursorUpdate:(NSEvent *)e { (void)e; [pointer ?: NSCursor.arrowCursor set]; }
- (Event *)add:(int32_t)kind at:(NSEvent *)e {
    const NSPoint p = [self convertPoint:e.locationInWindow fromView:nil];
    Event *o = add(kind);
    o->n[0] = p.x;
    o->n[1] = p.y;
    return o;
}
- (void)press:(NSEvent *)e button:(int)b { Event *o = [self add:DOWN at:e]; o->n[2] = b; o->n[6] = e.clickCount; }
- (void)lift:(NSEvent *)e button:(int)b { [self add:UP at:e]->n[2] = b; }
// a click with Control is a click with the right button, as everywhere on a Mac
- (void)mouseDown:(NSEvent *)e { [self press:e button:e.modifierFlags & NSEventModifierFlagControl ? 2 : 0]; }
- (void)mouseUp:(NSEvent *)e { [self lift:e button:0]; }
- (void)rightMouseDown:(NSEvent *)e { [self press:e button:2]; }
- (void)rightMouseUp:(NSEvent *)e { [self lift:e button:2]; }
- (void)otherMouseDown:(NSEvent *)e { [self press:e button:1]; }
- (void)otherMouseUp:(NSEvent *)e { [self lift:e button:1]; }
- (void)mouseMoved:(NSEvent *)e { [self add:MOVE at:e]; }
- (void)mouseDragged:(NSEvent *)e { [self add:MOVE at:e]; }
- (void)rightMouseDragged:(NSEvent *)e { [self add:MOVE at:e]; }
- (void)otherMouseDragged:(NSEvent *)e { [self add:MOVE at:e]; }
- (void)mouseExited:(NSEvent *)e { [self add:OUT at:e]; }
- (void)scrollWheel:(NSEvent *)e {
    Event *o = [self add:WHEEL at:e];
    const bool fine = e.hasPreciseScrollingDeltas;
    // a notch is as far as Chrome says it is
    o->n[4] = -e.scrollingDeltaX * (fine ? 1 : 40);
    o->n[5] = -e.scrollingDeltaY * (fine ? 1 : 40);
    o->n[7] = fine;
}
- (void)magnifyWithEvent:(NSEvent *)e { [self add:PINCH at:e]->n[5] = -e.magnification * 100; }
- (void)keyDown:(NSEvent *)e {
    Event *o = add(KEY);
    o->n[6] = e.isARepeat;
    strlcpy(o->text, key(e), sizeof o->text);
    if (!(e.modifierFlags & (NSEventModifierFlagCommand | NSEventModifierFlagControl))) [self interpretKeyEvents:@[e]];
}
- (void)keyUp:(NSEvent *)e { strlcpy(add(KEY_UP)->text, key(e), sizeof line[0].text); }
- (void)insertText:(id)s { strlcpy(add(TEXT)->text, ([s isKindOfClass:NSAttributedString.class] ? [s string] : (NSString *)s).UTF8String, sizeof line[0].text); }
- (void)doCommandBySelector:(SEL)s { (void)s; }
- (BOOL)windowShouldClose:(NSWindow *)w { (void)w; add(CLOSE); return NO; }
- (void)windowDidResignKey:(NSNotification *)n { (void)n; mods = 0; add(BLUR); }
@end
/// The bar at the top of the window, under its buttons. The system moves the window by it.
@interface Header : NSView
@end
@implementation Header
- (NSView *)hitTest:(NSPoint)p { (void)p; return nil; }
- (void)drawRect:(NSRect)r {
    (void)r;
    draw_header(NSGraphicsContext.currentContext.CGContext, self.bounds.size, NSMaxX([self.window standardWindowButton:NSWindowZoomButton].frame) + 12);
}
@end
@interface Tail : NSObject <NSApplicationDelegate>
@end
@implementation Tail
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)a { (void)a; add(CLOSE); return NSTerminateCancel; }
@end
static Tail *tail;

int32_t tyrants_window_open(int32_t w, int32_t h) {
    @autoreleasepool {
        if (!NSThread.isMainThread) return 0;
        [NSApplication sharedApplication];
        NSApp.activationPolicy = NSApplicationActivationPolicyRegular;
        NSApp.delegate = tail = [Tail new];
        [NSUserDefaults.standardUserDefaults registerDefaults:@{@"ApplePressAndHoldEnabled": @NO}];
        NSMenu *bar = [NSMenu new], *own = [NSMenu new];
        [bar addItemWithTitle:@"" action:nil keyEquivalent:@""].submenu = own;
        [[own addItemWithTitle:@"Full Screen" action:@selector(toggleFullScreen:) keyEquivalent:@"f"] setKeyEquivalentModifierMask:NSEventModifierFlagCommand | NSEventModifierFlagControl];
        [own addItemWithTitle:@"Quit Age of Tyrants" action:@selector(terminate:) keyEquivalent:@"q"];
        NSApp.mainMenu = bar;
        layer = [CAMetalLayer layer];
        CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB); // as a browser shows the colours of a page
        layer.colorspace = rgb;
        CGColorSpaceRelease(rgb);
        layer.maximumDrawableCount = 3;
        gfx_window(layer);
        window = [[NSWindow alloc] initWithContentRect:NSMakeRect(0, 0, w, h) styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable backing:NSBackingStoreBuffered defer:NO];
        window.releasedWhenClosed = NO;
        window.title = @"Age of Tyrants";
        window.titleVisibility = NSWindowTitleHidden;
        window.titlebarAppearsTransparent = YES;
        window.appearance = [NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];
        window.backgroundColor = NSColor.blackColor;
        window.contentMinSize = NSMakeSize(640, 420);
        window.collectionBehavior = NSWindowCollectionBehaviorFullScreenPrimary;
        window.tabbingMode = NSWindowTabbingModeDisallowed;
        Field *f = [Field new];
        f.wantsLayer = YES;
        window.contentView = f;
        window.delegate = f;
        [window makeFirstResponder:f];
        NSView *top = [window standardWindowButton:NSWindowCloseButton].superview;
        Header *h = [[Header alloc] initWithFrame:top.bounds];
        h.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
        h.clipsToBounds = YES;
        [top addSubview:h positioned:NSWindowBelow relativeTo:nil];
        [window center];
        [NSApp finishLaunching];
        [window makeKeyAndOrderFront:nil];
        [NSApp activateIgnoringOtherApps:YES];
        return 1;
    }
}
/// The next thing that happened: what kind it is, with its numbers in `n` (x, y, button, keys held, how far aside and down, how many times,
/// and whether a wheel glides) and its text in `s`, which ends with a zero. 0 when nothing did.
int32_t tyrants_window_next(double *n, uint64_t ns, uint8_t *s, uint64_t ss) {
    @autoreleasepool {
        while (!count) {
            NSEvent *e = [NSApp nextEventMatchingMask:NSEventMaskAny untilDate:nil inMode:NSDefaultRunLoopMode dequeue:YES];
            if (!e) return 0;
            const NSEventModifierFlags f = e.modifierFlags;
            mods = (f & NSEventModifierFlagShift ? SHIFT : 0) | (f & NSEventModifierFlagControl ? CTRL : 0) | (f & NSEventModifierFlagOption ? ALT : 0) | (f & NSEventModifierFlagCommand ? META : 0);
            [NSApp sendEvent:e];
        }
        const Event e = line[first];
        first = (first + 1) % ROOM;
        count--;
        if (ns >= NUMBERS) memcpy(n, e.n, sizeof e.n);
        if (ss >= sizeof e.text) memcpy(s, e.text, sizeof e.text);
        return e.kind;
    }
}
/// How wide and high the window is, how many pixels make one of its points, and whether any of it is on the screen.
void tyrants_window_size(double *out, uint64_t n) {
    if (n < 4) return;
    const NSSize s = window.contentView.bounds.size;
    out[0] = s.width;
    out[1] = s.height;
    out[2] = window.backingScaleFactor;
    out[3] = (window.occlusionState & NSWindowOcclusionStateVisible) != 0;
}
/// The pointer of a page by its name. One with `lines` is a drawn symbol beside the tip of an arrow.
void tyrants_window_cursor(const uint8_t *s, uint64_t n, const uint8_t *lines, uint64_t len) {
    @autoreleasepool {
        NSString *name = str(s, n);
        NSCursor *c = made[name];
        if (!c && len) {
            CGColorSpaceRef rgb = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
            CGContextRef to = CGBitmapContextCreate(NULL, 64, 64, 8, 0, rgb, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
            CGContextTranslateCTM(to, 0, 64);
            CGContextScaleCTM(to, 2, -2);
            draw_symbol(to, str(lines, len).UTF8String);
            CGImageRef im = CGBitmapContextCreateImage(to);
            c = [[NSCursor alloc] initWithImage:[[NSImage alloc] initWithCGImage:im size:NSMakeSize(32, 32)] hotSpot:NSMakePoint(1, 1)];
            CGImageRelease(im);
            CGContextRelease(to);
            CGColorSpaceRelease(rgb);
            if (!made) made = [NSMutableDictionary new];
            made[name] = c;
        }
        if (!c) c = [name isEqual:@"pointer"] ? NSCursor.pointingHandCursor : [name isEqual:@"text"] ? NSCursor.IBeamCursor : [name isEqual:@"crosshair"] ? NSCursor.crosshairCursor
            : [name isEqual:@"not-allowed"] ? NSCursor.operationNotAllowedCursor : [name isEqual:@"grab"] ? NSCursor.openHandCursor : [name isEqual:@"grabbing"] ? NSCursor.closedHandCursor : NSCursor.arrowCursor;
        const bool none = [name isEqual:@"none"];
        static bool hidden;
        if (none != hidden) {
            hidden = none;
            if (none) [NSCursor hide]; else [NSCursor unhide];
        }
        if (c != pointer) {
            pointer = c;
            [c set];
        }
    }
}
@interface Pick : NSObject
@property NSInteger at;
@end
@implementation Pick
- (void)take:(NSMenuItem *)i { self.at = i.tag; }
@end
/// Opens the list of a choice over the place where it is, and returns what was taken, or -1.
int32_t tyrants_window_choose(const uint8_t *s, uint64_t n, int32_t now, double x, double y, double w) {
    @autoreleasepool {
        Pick *p = [Pick new];
        p.at = -1;
        NSMenu *m = [NSMenu new];
        m.minimumWidth = w;
        NSInteger i = 0;
        for (NSString *one in [str(s, n) componentsSeparatedByString:@"\n"]) {
            NSMenuItem *q = [m addItemWithTitle:one action:@selector(take:) keyEquivalent:@""];
            q.target = p;
            q.tag = i;
            q.state = i++ == now ? NSControlStateValueOn : NSControlStateValueOff;
        }
        [m popUpMenuPositioningItem:now >= 0 && now < i ? [m itemAtIndex:now] : nil atLocation:NSMakePoint(x, y) inView:window.contentView];
        return (int32_t)p.at;
    }
}
void tyrants_window_full(void) { [window toggleFullScreen:nil]; }
int32_t tyrants_window_is_full(void) { return (window.styleMask & NSWindowStyleMaskFullScreen) != 0; }
void tyrants_window_copy(const uint8_t *s, uint64_t n) {
    [NSPasteboard.generalPasteboard clearContents];
    [NSPasteboard.generalPasteboard setString:str(s, n) forType:NSPasteboardTypeString];
}
uint64_t tyrants_window_paste(uint8_t *out, uint64_t n) { return give([NSPasteboard.generalPasteboard stringForType:NSPasteboardTypeString] ?: @"", out, n); }
void tyrants_window_link(const uint8_t *s, uint64_t n) { [NSWorkspace.sharedWorkspace openURL:[NSURL URLWithString:str(s, n)]]; }
/// Asks which file to read, or with a name where to write it. Returns how long its path is, 0 for none.
uint64_t tyrants_window_file(const uint8_t *name, uint64_t len, uint8_t *out, uint64_t n) {
    @autoreleasepool {
        NSSavePanel *p = len ? [NSSavePanel savePanel] : [NSOpenPanel openPanel];
        p.allowedContentTypes = @[UTTypeJSON];
        if (len) p.nameFieldStringValue = str(name, len);
        const bool yes = [p runModal] == NSModalResponseOK;
        [window makeKeyAndOrderFront:nil];
        return yes ? give(p.URL.path, out, n) : 0;
    }
}
/// "today at 14:32". Days are in English like the rest of the game, the clock as this computer has it.
uint64_t tyrants_window_day(double ms, uint8_t *out, uint64_t n) {
    @autoreleasepool {
        NSDate *d = [NSDate dateWithTimeIntervalSince1970:ms / 1000];
        NSCalendar *c = NSCalendar.currentCalendar;
        NSDateFormatter *f = [NSDateFormatter new];
        f.timeStyle = NSDateFormatterShortStyle;
        NSString *time = [[f stringFromDate:d] stringByReplacingOccurrencesOfString:@"[\\s\u202f]" withString:@"\u00a0" options:NSRegularExpressionSearch range:NSMakeRange(0, [f stringFromDate:d].length)];
        NSDateFormatter *day = [NSDateFormatter new];
        day.locale = [NSLocale localeWithLocaleIdentifier:@"en_US"];
        day.dateFormat = [c isDate:d equalToDate:NSDate.date toUnitGranularity:NSCalendarUnitYear] ? @"MMMM d" : @"MMMM d, y";
        NSString *when = [c isDateInToday:d] ? @"today" : [c isDateInYesterday:d] ? @"yesterday" : [day stringFromDate:d];
        return give([NSString stringWithFormat:@"%@ at %@", when, time], out, n);
    }
}
/// Says why the game cannot begin: whoever opened it from the Finder sees no other text of it.
void tyrants_window_fault(const uint8_t *s, uint64_t n) {
    @autoreleasepool {
        [NSApplication sharedApplication];
        NSApp.activationPolicy = NSApplicationActivationPolicyRegular;
        NSAlert *a = [NSAlert new];
        a.messageText = @"Age of Tyrants";
        a.informativeText = str(s, n);
        [NSApp activateIgnoringOtherApps:YES];
        [a runModal];
    }
}
