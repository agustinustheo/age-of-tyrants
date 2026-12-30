// What the C files of the client share on Linux and Windows. They do what the Objective-C files do on a Mac.
#pragma once
#include <SDL3/SDL.h>
#include <stdbool.h>
#include <stdint.h>

/// The sheet that holds the letters and symbols of the interface is this wide and high.
enum { SHEET = 4096 };
/// Copies painted pixels onto it. In gfx.c.
void gfx_sheet(int x, int y, int w, int h, const uint8_t *px);
/// The window that everything is drawn for. It stays hidden until tyrants_window_open. In gfx.c.
extern SDL_Window *gfx_window;
/// From now on tyrants_gfx_show draws on the window too. In gfx.c.
extern bool gfx_on_window;
/// Shows the last picture again. In gfx.c.
void gfx_again(void);
/// The same with these pixels of w by h over it. In gfx.c.
void gfx_over(const uint8_t *px, int x, int y, int w, int h);
/// How large the units of a drawing are in pixels, and where it begins.
typedef struct { double sx, sy, x, y; } Place;
/// Paints a drawn symbol on w by h pixels: each line has a fill, a line colour, its width, and the path. In text.c.
void draw_symbol(uint8_t *px, int w, int h, const char *lines, Place at);
/// Lays a line of text over w by h pixels, on the line `y` from the top. In text.c.
void draw_text(uint8_t *px, int w, int h, const char *text, double size, double x, double y, const double colour[4]);
/// How wide it is. In text.c.
double draw_width(const char *text, double size);
/// Paints the icon of the game. In text.c.
bool draw_icon(uint8_t *px, int side);
