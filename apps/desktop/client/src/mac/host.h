// What the Objective-C files of the client share.
#pragma once
#import <CoreGraphics/CoreGraphics.h>
#include <stdbool.h>
#include <stdint.h>

/// The sheet that holds the letters and symbols of the interface is this wide and high.
enum { SHEET = 4096 };
/// Copies painted pixels onto it. In gfx.m.
void gfx_sheet(int x, int y, int w, int h, const uint8_t *px);
/// From now on everything is shown on this layer. In gfx.m.
@class CAMetalLayer;
void gfx_window(CAMetalLayer *to);
/// Paints a drawn symbol: each line has a fill, a line colour, its width, and the path. In text.m.
void draw_symbol(CGContextRef c, const char *lines);
/// Paints the header of the window in the colours of the icon, with its skull and the name of the game from `x` on. In text.m.
void draw_header(CGContextRef c, CGSize s, double x);
