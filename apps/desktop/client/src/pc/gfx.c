// Draws with OpenGL 3.3, as mac/gfx.m does with Metal: the same lists of draws, and shaders that match line by line. The rows of every
// picture lie from top to bottom, so only the last step to the window turns it round.
#define GL_GLEXT_PROTOTYPES
#include "host.h"
#define SDL_MAIN_HANDLED
#include <SDL3/SDL_main.h>
#include <SDL3/SDL_opengl.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// Windows still has these words from the time of 16 bits
#undef near
#undef far
#undef NEAR
#undef FAR

static const char SHADERS[] = {
#embed "gfx.glsl"
    , 0};

#define FUNCTIONS(F) \
    F(ActiveTexture) F(AttachShader) F(BindBuffer) F(BindBufferBase) F(BindFramebuffer) F(BindRenderbuffer) F(BindSampler) F(BindTexture) F(BindVertexArray) F(BlendFuncSeparate) F(BlitFramebuffer) \
    F(BufferData) F(Clear) F(ClearColor) F(ClearDepth) F(CompileShader) F(CreateProgram) F(CreateShader) F(CullFace) F(DeleteBuffers) \
    F(DeleteRenderbuffers) F(DeleteShader) F(DeleteTextures) F(DepthFunc) F(DepthMask) F(Disable) F(DrawArrays) F(DrawArraysInstanced) F(DrawElements) F(DrawElementsInstanced) F(Enable) \
    F(FramebufferRenderbuffer) F(FramebufferTexture2D) F(FrontFace) F(GenBuffers) F(GenFramebuffers) F(GenRenderbuffers) F(GenSamplers) F(GenTextures) F(GenVertexArrays) F(GenerateMipmap) \
    F(GetIntegerv) F(GetProgramInfoLog) F(GetProgramiv) F(GetShaderInfoLog) F(GetShaderiv) F(GetUniformBlockIndex) F(GetUniformLocation) F(LinkProgram) F(PixelStorei) \
    F(ReadPixels) F(RenderbufferStorageMultisample) F(SamplerParameterf) F(SamplerParameteri) F(Scissor) F(ShaderSource) F(TexBuffer) F(TexImage2D) F(TexParameteri) F(TexSubImage2D) \
    F(Uniform1f) F(Uniform1i) F(Uniform2f) F(Uniform3f) F(UniformBlockBinding) F(UseProgram) F(Viewport)
#define FIELD(name) __typeof__(gl##name) *name;
static struct { FUNCTIONS(FIELD) } gl;

/// The ways to draw, by the numbers in a list of draws. Ground, water and marks come after the seven of a sprite.
enum { GROUND, WATER, SHADOW, BODY, FLAT, GHOST, SEEN, PLAN, RIM, DOTS, LINES, MARKS, WAYS };
/// Where each picture and each list of numbers of a shader is bound.
enum { AT_G, AT_I, AT_TAB, AT_B, AT_MAP, AT_FOG, AT_HEIGHT, AT_HIDE, AT_SHEET, AT_DFG, AT_GRAIN, AT_IMAGE };
static const struct { const char *name; int at; } PLACES[] = {
    {"g", AT_G}, {"I", AT_I}, {"tab", AT_TAB}, {"B", AT_B}, {"map", AT_MAP}, {"t", AT_MAP}, {"fog", AT_FOG}, {"height", AT_HEIGHT}, {"hide", AT_HIDE}, {"sheet", AT_SHEET}, {"dfg", AT_DFG}, {"grain", AT_GRAIN}, {"image", AT_IMAGE},
};
enum { SCENE, SKIN, BLOCKS };
enum { SCENE_BYTES = 224, SKIN_BYTES = 48 };
typedef struct { GLuint id; int w, h; } Picture;
/// Numbers for a shader: a buffer, and the texture through which it is read.
typedef struct { GLuint data, seen; } Numbers;
typedef struct { Numbers data; int32_t skin; int corners, index; float look[12]; } Mesh;
typedef struct { Picture size[3]; Numbers table; int n; float scale; } Sheet;
typedef struct { GLuint id; int blend; GLint first, count, flip, u, T, from, n, size, kind, a; } Way;
enum { COPY, BLEND, OVER }; // as it is, by its alpha, or already thinned by it
enum { NEAR, BEHIND, ALWAYS };

SDL_Window *gfx_window;
bool gfx_on_window;
static SDL_GLContext context;
static Way ways[WAYS], bakes, casts, blits, shrinks, enlarges, icons, laid, layers;
static GLuint frames[2], blocks[BLOCKS];
static Picture plain, big, bigDepth, depth, shown, sheet, apart, target;
static Picture *textures;
static int textureCount;
static Mesh meshes[1024];
static Sheet sheets[2048];
static int meshCount;
static Numbers poses, numbers, pieces;

static GLuint shader(GLenum kind, const char *name) {
    char top[96];
    snprintf(top, sizeof top, "#version 330 core\n#define %s\n%s#line 1\n", name, kind == GL_VERTEX_SHADER ? "#define VERTEX\n" : "");
    const GLuint s = gl.CreateShader(kind);
    gl.ShaderSource(s, 2, (const char *[]){top, SHADERS}, NULL);
    gl.CompileShader(s);
    GLint ok;
    gl.GetShaderiv(s, GL_COMPILE_STATUS, &ok);
    if (ok) return s;
    char why[2048] = "";
    gl.GetShaderInfoLog(s, sizeof why, NULL, why);
    SDL_Log("gfx.glsl, %s: %s", name, why);
    return 0;
}
static Way pipeline(const char *v, const char *f, int blend) {
    Way w = {.blend = blend};
    const GLuint a = shader(GL_VERTEX_SHADER, v), b = shader(GL_FRAGMENT_SHADER, f);
    if (!a || !b) return w;
    w.id = gl.CreateProgram();
    gl.AttachShader(w.id, a);
    gl.AttachShader(w.id, b);
    gl.LinkProgram(w.id);
    gl.DeleteShader(a);
    gl.DeleteShader(b);
    GLint ok;
    gl.GetProgramiv(w.id, GL_LINK_STATUS, &ok);
    if (!ok) {
        char why[2048] = "";
        gl.GetProgramInfoLog(w.id, sizeof why, NULL, why);
        SDL_Log("%s and %s: %s", v, f, why);
        w.id = 0;
        return w;
    }
    gl.UseProgram(w.id);
    for (size_t i = 0; i < SDL_arraysize(PLACES); i++) {
        const GLint at = gl.GetUniformLocation(w.id, PLACES[i].name);
        if (at >= 0) gl.Uniform1i(at, PLACES[i].at);
    }
    const char *const names[] = {"Scene", "Studio", "Skin"};
    for (int i = 0; i < 3; i++) {
        const GLuint at = gl.GetUniformBlockIndex(w.id, names[i]);
        if (at != GL_INVALID_INDEX) gl.UniformBlockBinding(w.id, at, i == 2 ? SKIN : SCENE);
    }
#define PLACE(name) w.name = gl.GetUniformLocation(w.id, #name)
    PLACE(first); PLACE(count); PLACE(flip); PLACE(u); PLACE(T); PLACE(from); PLACE(n); PLACE(size); PLACE(kind); PLACE(a);
#undef PLACE
    return w;
}
static void use(const Way *w) {
    gl.UseProgram(w->id);
    if (w->blend == COPY) { gl.Disable(GL_BLEND); return; }
    gl.Enable(GL_BLEND);
    gl.BlendFuncSeparate(w->blend == OVER ? GL_ONE : GL_SRC_ALPHA, GL_ONE_MINUS_SRC_ALPHA, GL_ONE, GL_ONE_MINUS_SRC_ALPHA);
}
static void deep(int how) {
    gl.DepthFunc(how == NEAR ? GL_LEQUAL : how == BEHIND ? GL_GREATER : GL_ALWAYS);
    gl.DepthMask(how == NEAR);
}
/// Metal looks at a picture from the other side, so what turns left there turns right here.
static void cull(bool on, bool clockwise) {
    if (on) gl.Enable(GL_CULL_FACE); else gl.Disable(GL_CULL_FACE);
    gl.FrontFace(clockwise ? GL_CCW : GL_CW);
}
static void bind(int at, GLenum kind, GLuint t) {
    gl.ActiveTexture(GL_TEXTURE0 + (GLenum)at);
    gl.BindTexture(kind, t);
}
enum { SPARE = 15 }; // where a texture is bound to be changed
static Picture picture(GLenum form, int w, int h, bool mips, const void *px) {
    Picture p = {.w = w, .h = h};
    const bool far = form == GL_DEPTH_COMPONENT32F, pairs = form == GL_RG16F;
    gl.GenTextures(1, &p.id);
    bind(SPARE, GL_TEXTURE_2D, p.id);
    gl.TexImage2D(GL_TEXTURE_2D, 0, (GLint)form, w, h, 0, far ? GL_DEPTH_COMPONENT : pairs ? GL_RG : GL_RGBA, far ? GL_FLOAT : pairs ? GL_HALF_FLOAT : GL_UNSIGNED_BYTE, px);
    if (mips) gl.GenerateMipmap(GL_TEXTURE_2D);
    else gl.TexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAX_LEVEL, 0);
    return p;
}
static void drop(Picture *p) {
    if (p->id) gl.DeleteTextures(1, &p->id);
    *p = (Picture){0};
}
/// Makes a picture anew when it has another size.
static void fit(Picture *p, GLenum form, int w, int h) {
    if (p->w == w && p->h == h) return;
    drop(p);
    *p = picture(form, w, h, false, NULL);
}
static void begin(const Picture *to, const Picture *deepTo, bool clear) {
    gl.BindFramebuffer(GL_FRAMEBUFFER, frames[0]);
    gl.FramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, to->id, 0);
    gl.FramebufferTexture2D(GL_FRAMEBUFFER, GL_DEPTH_ATTACHMENT, GL_TEXTURE_2D, deepTo ? deepTo->id : 0, 0);
    gl.Viewport(0, 0, to->w, to->h);
    gl.Disable(GL_SCISSOR_TEST);
    if (deepTo) gl.Enable(GL_DEPTH_TEST); else gl.Disable(GL_DEPTH_TEST);
    gl.DepthMask(GL_TRUE);
    const GLbitfield what = (clear ? GL_COLOR_BUFFER_BIT : 0) | (deepTo ? GL_DEPTH_BUFFER_BIT : 0);
    if (what) gl.Clear(what);
}
/// Sends numbers, which are read four at a time or one by one.
static void fill(Numbers *b, const void *p, uint64_t n, bool fours) {
    const bool fresh = !b->data;
    if (fresh) gl.GenBuffers(1, &b->data);
    gl.BindBuffer(GL_TEXTURE_BUFFER, b->data);
    gl.BufferData(GL_TEXTURE_BUFFER, (GLsizeiptr)(n ? n : 16), n ? p : NULL, GL_STREAM_DRAW);
    if (!fresh) return;
    gl.GenTextures(1, &b->seen);
    bind(SPARE, GL_TEXTURE_BUFFER, b->seen);
    gl.TexBuffer(GL_TEXTURE_BUFFER, fours ? GL_RGBA32F : GL_R32F, b->data);
}
static void lose(Numbers *b) {
    if (b->seen) gl.DeleteTextures(1, &b->seen);
    if (b->data) gl.DeleteBuffers(1, &b->data);
    *b = (Numbers){0};
}
static void block(int which, const float *p, uint64_t n) {
    const size_t whole = which == SKIN ? SKIN_BYTES : SCENE_BYTES;
    float all[SCENE_BYTES / 4] = {0};
    memcpy(all, p, n * 4 < whole ? n * 4 : whole);
    gl.BindBuffer(GL_UNIFORM_BUFFER, blocks[which]);
    gl.BufferData(GL_UNIFORM_BUFFER, (GLsizeiptr)whole, all, GL_STREAM_DRAW);
}

/// Says why the game cannot begin where nobody would read it otherwise.
static int32_t refuse(const char *why) {
    SDL_Log("%s", why);
    if (context) SDL_GL_DestroyContext(context);
    if (gfx_window) SDL_DestroyWindow(gfx_window);
    context = NULL;
    gfx_window = NULL;
    return 0;
}
/// Returns 0 when there is no graphics card to draw with.
int32_t tyrants_gfx_open(void) {
    if (context) return 1;
    SDL_SetMainReady();
    SDL_SetHint(SDL_HINT_APP_NAME, "Age of Tyrants");
    SDL_SetHint(SDL_HINT_APP_ID, "com.mitrateklabs.ageoftyrants");
    SDL_SetHint(SDL_HINT_MOUSE_FOCUS_CLICKTHROUGH, "1");
    if (!SDL_Init(SDL_INIT_VIDEO)) return refuse(SDL_GetError());
    SDL_GL_SetAttribute(SDL_GL_CONTEXT_MAJOR_VERSION, 3);
    SDL_GL_SetAttribute(SDL_GL_CONTEXT_MINOR_VERSION, 3);
    SDL_GL_SetAttribute(SDL_GL_CONTEXT_PROFILE_MASK, SDL_GL_CONTEXT_PROFILE_CORE);
    SDL_GL_SetAttribute(SDL_GL_CONTEXT_FLAGS, SDL_GL_CONTEXT_FORWARD_COMPATIBLE_FLAG);
    SDL_GL_SetAttribute(SDL_GL_DEPTH_SIZE, 0);
    gfx_window = SDL_CreateWindow("Age of Tyrants", 1280, 720, SDL_WINDOW_OPENGL | SDL_WINDOW_HIDDEN | SDL_WINDOW_RESIZABLE | SDL_WINDOW_HIGH_PIXEL_DENSITY);
    if (!gfx_window) return refuse(SDL_GetError());
    context = SDL_GL_CreateContext(gfx_window);
    if (!context) return refuse(SDL_GetError());
#define LOAD(name) \
    gl.name = (__typeof__(gl.name))SDL_GL_GetProcAddress("gl" #name); \
    if (!gl.name) return refuse("OpenGL has no gl" #name);
    FUNCTIONS(LOAD)
#undef LOAD
    GLint most = 0;
    gl.GetIntegerv(GL_MAX_TEXTURE_BUFFER_SIZE, &most);
    if (most < 1 << 22) return refuse("The graphics card cannot read the models.");
    gl.GetIntegerv(GL_MAX_TEXTURE_SIZE, &most);
    if (most < SHEET) return refuse("The graphics card cannot hold the letters.");

    GLuint one;
    gl.GenVertexArrays(1, &one);
    gl.BindVertexArray(one);
    gl.GenFramebuffers(2, frames);
    gl.GenBuffers(BLOCKS, blocks);
    for (GLuint i = 0; i < BLOCKS; i++) gl.BindBufferBase(GL_UNIFORM_BUFFER, i, blocks[i]);
    gl.PixelStorei(GL_PACK_ALIGNMENT, 1);
    gl.PixelStorei(GL_UNPACK_ALIGNMENT, 1);
    gl.ClearColor(0, 0, 0, 0);
    gl.ClearDepth(1);
    gl.CullFace(GL_BACK);
    // smooth, painted with smaller copies, the same over and over, and one that takes a smaller copy as it is
    GLuint ways4[4];
    gl.GenSamplers(4, ways4);
    for (int i = 0; i < 4; i++) {
        const GLint edge = i == 2 ? GL_REPEAT : GL_CLAMP_TO_EDGE;
        gl.SamplerParameteri(ways4[i], GL_TEXTURE_WRAP_S, edge);
        gl.SamplerParameteri(ways4[i], GL_TEXTURE_WRAP_T, edge);
        gl.SamplerParameteri(ways4[i], GL_TEXTURE_MAG_FILTER, GL_LINEAR);
        gl.SamplerParameteri(ways4[i], GL_TEXTURE_MIN_FILTER, i == 1 ? GL_LINEAR_MIPMAP_LINEAR : i == 3 ? GL_LINEAR_MIPMAP_NEAREST : GL_LINEAR);
    }
    if (SDL_GL_ExtensionSupported("GL_EXT_texture_filter_anisotropic")) gl.SamplerParameterf(ways4[1], GL_TEXTURE_MAX_ANISOTROPY_EXT, 4);
    const struct { GLuint at; int way; } own[] = {{AT_MAP, 0}, {AT_FOG, 0}, {AT_HEIGHT, 0}, {AT_HIDE, 1}, {AT_SHEET, 1}, {AT_DFG, 0}, {AT_GRAIN, 2}, {AT_IMAGE, 3}};
    for (size_t i = 0; i < SDL_arraysize(own); i++) gl.BindSampler(own[i].at, ways4[own[i].way]);

    const char *const names[] = {"ground", "water", "shadow", "body", "body", "ghost", "seen", "plan", "rim", "dot", "plain", "plain"};
    const char *const corners[] = {"ground", "water", "sprite", "sprite", "sprite", "sprite", "sprite", "sprite", "sprite", "dot", "line", "mark"};
    for (int i = 0; i < WAYS; i++) {
        char v[32], f[32];
        snprintf(v, sizeof v, "%s_vertex", corners[i]);
        snprintf(f, sizeof f, "%s_fragment", names[i]);
        ways[i] = pipeline(v, f, i != GROUND ? BLEND : COPY);
        if (!ways[i].id) return refuse("The graphics card cannot draw the field.");
    }
    bakes = pipeline("model_vertex", "bake_fragment", COPY);
    icons = pipeline("model_vertex", "icon_fragment", COPY);
    casts = pipeline("cast_vertex", "cast_fragment", COPY);
    blits = pipeline("full_vertex", "blit_fragment", COPY);
    shrinks = pipeline("full_vertex", "shrink_fragment", COPY);
    enlarges = pipeline("full_vertex", "enlarge_fragment", COPY);
    laid = pipeline("laid_vertex", "laid_fragment", OVER);
    layers = pipeline("full_vertex", "layer_fragment", OVER);
    plain = picture(GL_RGBA8, 1, 1, false, (uint8_t[4]){0});
    sheet = picture(GL_RGBA8, SHEET, SHEET, false, NULL);
    if (!bakes.id || !icons.id || !casts.id || !blits.id || !shrinks.id || !enlarges.id || !laid.id || !layers.id) return refuse("The graphics card cannot draw the models.");
    return 1;
}

static void paint(const Picture *t, int x, int y, int w, int h, GLenum form, GLenum kind, const uint8_t *px) {
    bind(SPARE, GL_TEXTURE_2D, t->id);
    gl.TexSubImage2D(GL_TEXTURE_2D, 0, x, y, w, h, form, kind, px);
}
void gfx_sheet(int x, int y, int w, int h, const uint8_t *px) {
    if (context) paint(&sheet, x, y, w, h, GL_RGBA, GL_UNSIGNED_BYTE, px);
}

/// `kind`: 0 for painted colours with smaller copies, 1 for plain numbers, 2 for pairs of 16-bit floats, 3 for a picture of the interface with smaller copies.
int32_t tyrants_gfx_texture(const uint8_t *px, uint64_t n, int32_t w, int32_t h, int32_t kind) {
    if (!context || w < 1 || h < 1 || n < (uint64_t)w * (uint64_t)h * 4) return -1;
    Picture *more = realloc(textures, (size_t)(textureCount + 1) * sizeof *more);
    if (!more) return -1;
    textures = more;
    textures[textureCount] = picture(kind == 0 ? GL_SRGB8_ALPHA8 : kind == 2 ? GL_RG16F : GL_RGBA8, w, h, kind == 0 || kind == 3, px);
    return textureCount++;
}
static const Picture *texture(int32_t i) { return i >= 0 && i < textureCount && textures[i].id ? &textures[i] : &plain; }
/// Paints a texture again.
void tyrants_gfx_repaint(int32_t i, const uint8_t *px, uint64_t n) {
    const Picture *t = texture(i);
    if (t != &plain && n >= (uint64_t)t->w * (uint64_t)t->h * 4) paint(t, 0, 0, t->w, t->h, GL_RGBA, GL_UNSIGNED_BYTE, px);
}
void tyrants_gfx_drop_texture(int32_t i) {
    if (i < 0 || i >= textureCount) return;
    for (int k = 0; k < meshCount; k++) if (meshes[k].skin == i) return;
    drop(&textures[i]);
}

/// Numbers of the corners, then the order they are joined in. `look` says how its skin lies on it.
int32_t tyrants_gfx_mesh(const uint8_t *data, uint64_t n, int32_t corners, int32_t index, int32_t skin, const float *look, uint64_t looks) {
    if (!context || meshCount == 1024 || looks < 12) return -1;
    Mesh *m = &meshes[meshCount];
    fill(&m->data, data, n, false);
    m->corners = corners;
    m->index = index;
    m->skin = skin;
    memcpy(m->look, look, SKIN_BYTES);
    return meshCount++;
}
/// Paints a mesh again: the ground of the next battle.
void tyrants_gfx_remesh(int32_t i, const uint8_t *data, uint64_t n, int32_t corners, int32_t index) {
    if (i < 0 || i >= meshCount) return;
    fill(&meshes[i].data, data, n, false);
    meshes[i].corners = corners;
    meshes[i].index = index;
}

static void drawMesh(const Way *w, const Mesh *m, int first, int count) {
    bind(AT_G, GL_TEXTURE_BUFFER, m->data.seen);
    bind(AT_HIDE, GL_TEXTURE_2D, texture(m->skin)->id);
    block(SKIN, m->look, 12);
    gl.Uniform1i(w->count, m->corners);
    gl.Uniform1i(w->first, first);
    gl.BindBuffer(GL_ELEMENT_ARRAY_BUFFER, m->data.data);
    gl.DrawElementsInstanced(GL_TRIANGLES, m->index, GL_UNSIGNED_INT, (const void *)((uintptr_t)m->corners * 100), count);
}
static void studio(const float *light, uint64_t n, const float *pose, uint64_t len) {
    block(SCENE, light, n);
    fill(&poses, pose, len * 4, true);
    bind(AT_I, GL_TEXTURE_BUFFER, poses.seen);
    bind(AT_SHEET, GL_TEXTURE_2D, texture(0)->id);
    bind(AT_DFG, GL_TEXTURE_2D, texture(1)->id);
}

/// Photographs models row by row and makes a sheet of them. For each row: y, height, and the first of its poses and
/// their number for each of two meshes. `leaf` and `scale` are for the step that makes pixels of it.
int32_t tyrants_gfx_bake(const int32_t *mesh, uint64_t kinds, const int32_t *rows, uint64_t rowLen, const float *pose, uint64_t poseLen, const float *light, uint64_t lightLen, const float *table,
                         uint64_t tableLen, int32_t w, int32_t h, float leaf, float scale, int32_t shadow) {
    int at = 0;
    while (at < 2048 && sheets[at].size[0].id) at++;
    if (!context || at == 2048 || rowLen < 6 || w < 1 || h < 1) return -1;
    Sheet *s = &sheets[at];
    s->size[0] = picture(GL_RGBA8, w, h, false, NULL);
    fill(&s->table, table, tableLen * 4, true);
    s->n = (int)(tableLen / 8);
    s->scale = scale;
    fit(&big, GL_RGBA8, w * 2, rows[1] * 2);
    fit(&bigDepth, GL_DEPTH_COMPONENT32F, w * 2, rows[1] * 2);
    studio(light, lightLen, pose, poseLen);
    for (uint64_t r = 0; r + 5 < rowLen; r += 6) {
        begin(&big, &bigDepth, true);
        for (int step = shadow ? 0 : 1; step < 2; step++) {
            const Way *way = step ? &bakes : &casts;
            use(way);
            gl.Uniform1f(way->flip, -1);
            deep(step ? NEAR : ALWAYS);
            cull(step, true);
            for (uint64_t k = 0; k < kinds && k < 2; k++) {
                if (rows[r + 3 + k * 2] > 0) drawMesh(way, &meshes[mesh[k]], rows[r + 2 + k * 2], rows[r + 3 + k * 2]);
            }
        }
        begin(&s->size[0], NULL, r == 0);
        use(&blits);
        cull(false, false);
        gl.Enable(GL_SCISSOR_TEST);
        gl.Scissor(0, rows[r], w, rows[r + 1]);
        bind(AT_MAP, GL_TEXTURE_2D, big.id);
        gl.Uniform2f(blits.u, (float)rows[r], leaf);
        gl.DrawArrays(GL_TRIANGLES, 0, 3);
    }
    return at;
}
void tyrants_gfx_drop_sheet(int32_t i) {
    if (i < 0 || i >= 2048) return;
    for (int k = 0; k < 3; k++) drop(&sheets[i].size[k]);
    lose(&sheets[i].table);
    sheets[i] = (Sheet){0};
}
/// The sheet as it is, or halved once or twice for a picture seen from far away. Made when it is first asked for.
static GLuint halved(Sheet *s, int times) {
    for (int i = 1; i <= times; i++) {
        if (s->size[i].id) continue;
        const Picture *from = &s->size[i - 1];
        s->size[i] = picture(GL_RGBA8, (from->w + 1) / 2, (from->h + 1) / 2, false, NULL);
        begin(&s->size[i], NULL, true);
        use(&shrinks);
        cull(false, false);
        bind(AT_MAP, GL_TEXTURE_2D, from->id);
        gl.DrawArrays(GL_TRIANGLES, 0, 3);
    }
    return s->size[times].id;
}

/// Draws one picture of w by h of the field, for tyrants_gfx_show. Each draw is a way, the mesh, sheet or kind of mark it is about,
/// where its numbers begin, and how many there are. `scene` ends with size, zoom and the rest.
void tyrants_gfx_frame(int32_t w, int32_t h, const float *scene, uint64_t sceneLen, const float *data, uint64_t dataLen, const int32_t *draws, uint64_t drawLen, int32_t fog, int32_t height) {
    if (!context || w < 1 || h < 1 || sceneLen < 56) return;
    fit(&shown, GL_RGBA8, w, h);
    fit(&depth, GL_DEPTH_COMPONENT32F, w, h);
    const float zoom = scene[50];
    const uint64_t all = drawLen / 4;
    typedef struct { GLuint map; float more, less; } Seen;
    Seen *maps = calloc(all + 1, sizeof *maps);
    if (!maps) return;
    for (uint64_t i = 0; i < all; i++) {
        const int32_t way = draws[i * 4], id = draws[i * 4 + 1];
        if (way < SHADOW || way > RIM) continue;
        Sheet *s = &sheets[id];
        const float k = zoom / s->scale;
        const int times = s->scale > 1 ? 0 : (int)fmaxf(0, fminf(2, floorf(log2f(1 / k) - .1f + .5f)));
        maps[i] = (Seen){halved(s, times), k * (float)(1 << times), (float)(1 << times)};
    }
    begin(&shown, &depth, true);
    fill(&numbers, data, dataLen * 4, false);
    block(SCENE, scene, sceneLen);
    bind(AT_FOG, GL_TEXTURE_2D, texture(fog)->id);
    bind(AT_HEIGHT, GL_TEXTURE_2D, texture(height)->id);
    bind(AT_I, GL_TEXTURE_BUFFER, numbers.seen);
    for (uint64_t i = 0; i < all; i++) {
        const int32_t way = draws[i * 4], id = draws[i * 4 + 1], count = draws[i * 4 + 3];
        const Way *q = &ways[way];
        use(q);
        deep(way == BODY ? NEAR : way == GHOST || way == SEEN || way == PLAN ? BEHIND : ALWAYS);
        cull(way == GROUND, false);
        if (way == GROUND) {
            bind(AT_G, GL_TEXTURE_BUFFER, meshes[id].data.seen);
            gl.BindBuffer(GL_ELEMENT_ARRAY_BUFFER, meshes[id].data.data);
            gl.DrawElements(GL_TRIANGLES, meshes[id].index, GL_UNSIGNED_INT, (const void *)((uintptr_t)meshes[id].corners * 36));
            continue;
        }
        gl.Uniform1i(q->from, draws[i * 4 + 2]);
        if (way >= SHADOW && way <= RIM) {
            gl.Uniform3f(q->T, maps[i].less, maps[i].more, sheets[id].scale);
            gl.Uniform1i(q->n, sheets[id].n);
            bind(AT_TAB, GL_TEXTURE_BUFFER, sheets[id].table.seen);
            bind(AT_MAP, GL_TEXTURE_2D, maps[i].map);
        } else if (way == MARKS) {
            gl.Uniform1i(q->kind, id);
            gl.DrawArraysInstanced(GL_TRIANGLES, 0, (int[]){288, 54, 24, 30}[id & 3], count);
            continue;
        }
        gl.DrawArraysInstanced(GL_TRIANGLE_STRIP, 0, 4, count);
    }
    free(maps);
}

static void ready(int w, int h, int32_t grain) {
    use(&laid);
    gl.Uniform2f(laid.size, (float)w, (float)h);
    bind(AT_B, GL_TEXTURE_BUFFER, pieces.seen);
    bind(AT_SHEET, GL_TEXTURE_2D, sheet.id);
    bind(AT_GRAIN, GL_TEXTURE_2D, texture(grain)->id);
}
/// Copies a picture to the window, whose rows lie the other way round.
static void lift(const Picture *p, int x, int y) {
    int high;
    SDL_GetWindowSizeInPixels(gfx_window, NULL, &high);
    begin(p, NULL, false);
    gl.BindFramebuffer(GL_DRAW_FRAMEBUFFER, 0);
    gl.Viewport(0, 0, p->w, p->h); // some drivers only look here how large the window is by now
    gl.BlitFramebuffer(0, 0, p->w, p->h, x, high - y, x + p->w, high - y - p->h, GL_COLOR_BUFFER_BIT, GL_NEAREST);
}
/// Shows the field, if there is one, and lays the interface over it. Each step is what to do, where its pieces begin, how many there are, and a picture:
/// 0 draws them, 1 begins to paint apart from the rest, and 2 lays that over it, `count` of 1000 thick.
void tyrants_gfx_show(int32_t w, int32_t h, int32_t field, const float *bits, uint64_t bitLen, const int32_t *steps, uint64_t stepLen, int32_t grain) {
    if (!context || w < 1 || h < 1) return;
    fit(&target, GL_RGBA8, w, h);
    begin(&target, NULL, true);
    cull(false, false);
    if (field && shown.id) {
        use(&enlarges);
        bind(AT_MAP, GL_TEXTURE_2D, shown.id);
        gl.Uniform2f(enlarges.u, (float)w, (float)h);
        gl.DrawArrays(GL_TRIANGLES, 0, 3);
    }
    fill(&pieces, bits, bitLen * 4, true);
    ready(w, h, grain);
    for (uint64_t i = 0; i + 3 < stepLen; i += 4) {
        const int32_t *s = steps + i;
        if (s[0] == 0 && s[2] > 0) {
            bind(AT_IMAGE, GL_TEXTURE_2D, texture(s[3])->id);
            gl.Uniform1i(laid.first, s[1]);
            gl.DrawArraysInstanced(GL_TRIANGLE_STRIP, 0, 4, s[2]);
        } else if (s[0] == 1) {
            fit(&apart, GL_RGBA8, w, h);
            begin(&apart, NULL, true);
            ready(w, h, grain);
        } else if (s[0] == 2) {
            begin(&target, NULL, false);
            use(&layers);
            bind(AT_MAP, GL_TEXTURE_2D, apart.id);
            gl.Uniform1f(layers.a, (float)s[2] / 1000);
            gl.DrawArrays(GL_TRIANGLES, 0, 3);
            ready(w, h, grain);
        }
    }
    if (!gfx_on_window) return;
    lift(&target, 0, 0);
    SDL_GL_SwapWindow(gfx_window);
}
void gfx_again(void) {
    if (!context || !target.id || !gfx_on_window) return;
    lift(&target, 0, 0);
    SDL_GL_SwapWindow(gfx_window);
}
void gfx_over(const uint8_t *px, int x, int y, int w, int h) {
    if (!context || !target.id) return;
    lift(&target, 0, 0);
    Picture p = picture(GL_RGBA8, w, h, false, px);
    lift(&p, x, y);
    drop(&p);
    SDL_GL_SwapWindow(gfx_window);
}

static int32_t copyOut(const Picture *t, int32_t x, int32_t y, int32_t w, int32_t h, uint8_t *out, uint64_t n) {
    if (!t->id || x < 0 || y < 0 || w < 1 || h < 1 || x + w > t->w || y + h > t->h || n < (uint64_t)w * (uint64_t)h * 4) return 0;
    begin(t, NULL, false);
    gl.ReadPixels(x, y, w, h, GL_RGBA, GL_UNSIGNED_BYTE, out);
    return 1;
}
/// The pixels of a sheet, of the field when `from` is -1, or of all that was shown when it is -2.
int32_t tyrants_gfx_read(int32_t from, int32_t x, int32_t y, int32_t w, int32_t h, uint8_t *out, uint64_t n) {
    return context ? copyOut(from == -2 ? &target : from < 0 ? &shown : &sheets[from & 2047].size[0], x, y, w, h, out, n) : 0;
}
/// A picture of one model for a button, `size` pixels wide.
int32_t tyrants_gfx_icon(int32_t mesh, const float *pose, uint64_t poseLen, const float *light, uint64_t lightLen, int32_t size, uint8_t *out, uint64_t n) {
    if (!context || mesh < 0 || mesh >= meshCount || size < 1) return 0;
    GLuint soft[2];
    gl.GenRenderbuffers(2, soft);
    Picture flat = picture(GL_RGBA8, size, size, false, NULL);
    begin(&flat, NULL, true);
    gl.BindFramebuffer(GL_FRAMEBUFFER, frames[1]);
    for (int i = 0; i < 2; i++) {
        gl.BindRenderbuffer(GL_RENDERBUFFER, soft[i]);
        gl.RenderbufferStorageMultisample(GL_RENDERBUFFER, 4, i ? GL_DEPTH_COMPONENT32F : GL_RGBA8, size, size);
        gl.FramebufferRenderbuffer(GL_FRAMEBUFFER, i ? GL_DEPTH_ATTACHMENT : GL_COLOR_ATTACHMENT0, GL_RENDERBUFFER, soft[i]);
    }
    gl.Enable(GL_DEPTH_TEST);
    gl.Clear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
    use(&icons);
    gl.Uniform1f(icons.flip, 1);
    deep(NEAR);
    cull(true, false);
    studio(light, lightLen, pose, poseLen);
    drawMesh(&icons, &meshes[mesh], 0, 1);
    gl.BindFramebuffer(GL_READ_FRAMEBUFFER, frames[1]);
    gl.BindFramebuffer(GL_DRAW_FRAMEBUFFER, frames[0]);
    gl.BlitFramebuffer(0, 0, size, size, 0, 0, size, size, GL_COLOR_BUFFER_BIT, GL_NEAREST);
    const int32_t ok = copyOut(&flat, 0, 0, size, size, out, n);
    gl.DeleteRenderbuffers(2, soft);
    drop(&flat);
    return ok;
}
