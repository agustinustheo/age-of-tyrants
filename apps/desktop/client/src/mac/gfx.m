// Draws with Metal. What is drawn, where and in which order the Blood side decides: this only holds meshes, textures and
// sheets by number, and carries out lists of draws. The shaders are in gfx.metal.
#import <Metal/Metal.h>
#import <QuartzCore/QuartzCore.h>
#include "host.h"

static const char SHADERS[] = {
#embed "gfx.metal"
    , 0};

enum { SKIN = 48 };
/// The ways to draw, by the numbers in a list of draws. Ground, water and marks come after the seven of a sprite.
enum { GROUND, WATER, SHADOW, BODY, FLAT, GHOST, SEEN, PLAN, RIM, DOTS, LINES, MARKS, WAYS };
typedef struct { __strong id<MTLBuffer> data; __strong id<MTLTexture> skin; uint32_t corners, index; float look[12]; } Mesh;
typedef struct { __strong id<MTLTexture> size[3]; __strong id<MTLBuffer> table; uint32_t n; float scale; } Sheet;

static id<MTLDevice> gpu;
static id<MTLCommandQueue> queue;
static id<MTLRenderPipelineState> ways[WAYS], bakes, casts, blits, shrinks, enlarges, icons, laid, layers;
static id<MTLCommandBuffer> last;
static CAMetalLayer *window;
static id<MTLDepthStencilState> near, behind, always;
static id<MTLTexture> plain, big, bigDepth, depth, shown, sheet, apart, target;
static NSMutableArray<id<MTLTexture>> *textures;
static Mesh meshes[1024];
static Sheet sheets[2048];
static int meshCount;

static id<MTLTexture> picture(MTLPixelFormat f, NSUInteger w, NSUInteger h, bool mips, int samples, MTLStorageMode where) {
    MTLTextureDescriptor *d = [MTLTextureDescriptor texture2DDescriptorWithPixelFormat:f width:w height:h mipmapped:mips];
    if (samples > 1) { d.textureType = MTLTextureType2DMultisample; d.sampleCount = (NSUInteger)samples; }
    d.usage = MTLTextureUsageShaderRead | MTLTextureUsageRenderTarget | MTLTextureUsagePixelFormatView;
    d.storageMode = where;
    return [gpu newTextureWithDescriptor:d];
}
enum { COPY, BLEND, OVER }; // as it is, by its alpha, or already thinned by it
static id<MTLRenderPipelineState> pipeline(id<MTLLibrary> lib, NSString *v, NSString *f, int blend, MTLPixelFormat deep, NSUInteger samples, MTLPixelFormat to) {
    MTLRenderPipelineDescriptor *d = [MTLRenderPipelineDescriptor new];
    d.vertexFunction = [lib newFunctionWithName:v];
    d.fragmentFunction = [lib newFunctionWithName:f];
    d.depthAttachmentPixelFormat = deep;
    d.rasterSampleCount = samples;
    MTLRenderPipelineColorAttachmentDescriptor *c = d.colorAttachments[0];
    c.pixelFormat = to;
    c.blendingEnabled = blend != COPY;
    c.sourceRGBBlendFactor = blend == OVER ? MTLBlendFactorOne : MTLBlendFactorSourceAlpha;
    c.destinationRGBBlendFactor = c.destinationAlphaBlendFactor = MTLBlendFactorOneMinusSourceAlpha;
    NSError *e = nil;
    id<MTLRenderPipelineState> p = [gpu newRenderPipelineStateWithDescriptor:d error:&e];
    if (!p) NSLog(@"%@ and %@: %@", v, f, e);
    return p;
}
static id<MTLDepthStencilState> depthState(MTLCompareFunction f, bool write) {
    MTLDepthStencilDescriptor *d = [MTLDepthStencilDescriptor new];
    d.depthCompareFunction = f;
    d.depthWriteEnabled = write;
    return [gpu newDepthStencilStateWithDescriptor:d];
}
static id<MTLRenderCommandEncoder> pass(id<MTLCommandBuffer> c, id<MTLTexture> to, id<MTLTexture> deep, bool clear) {
    MTLRenderPassDescriptor *d = [MTLRenderPassDescriptor new];
    d.colorAttachments[0].texture = to;
    d.colorAttachments[0].loadAction = clear ? MTLLoadActionClear : MTLLoadActionLoad;
    d.colorAttachments[0].storeAction = MTLStoreActionStore;
    d.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0);
    d.depthAttachment.texture = deep;
    d.depthAttachment.loadAction = MTLLoadActionClear;
    d.depthAttachment.clearDepth = 1;
    d.depthAttachment.storeAction = MTLStoreActionDontCare;
    return [c renderCommandEncoderWithDescriptor:d];
}
static id<MTLBuffer> bytes(const void *p, uint64_t n) {
    return [gpu newBufferWithBytes:p length:n options:MTLResourceStorageModeShared];
}
static void done(id<MTLCommandBuffer> c) {
    [c commit];
    [c waitUntilCompleted];
}

/// Returns 0 when there is no graphics card to draw with.
int32_t tyrants_gfx_open(void) {
    @autoreleasepool {
        if (gpu) return 1;
        gpu = MTLCreateSystemDefaultDevice();
        if (!gpu) return 0;
        NSError *e = nil;
        id<MTLLibrary> lib = [gpu newLibraryWithSource:@(SHADERS) options:nil error:&e];
        if (!lib) {
            NSLog(@"gfx.metal: %@", e);
            gpu = nil;
            return 0;
        }
        queue = [gpu newCommandQueue];
        textures = [NSMutableArray new];
        const MTLPixelFormat Z = MTLPixelFormatDepth32Float, none = MTLPixelFormatInvalid, RGBA = MTLPixelFormatRGBA8Unorm, BGRA = MTLPixelFormatBGRA8Unorm;
        NSArray *names = @[ @"ground", @"water", @"shadow", @"body", @"body", @"ghost", @"seen", @"plan", @"rim", @"dot", @"plain", @"plain" ];
        NSArray *corners = @[ @"ground", @"water", @"sprite", @"sprite", @"sprite", @"sprite", @"sprite", @"sprite", @"sprite", @"dot", @"line", @"mark" ];
        for (NSUInteger i = 0; i < WAYS; i++) {
            ways[i] = pipeline(lib, [corners[i] stringByAppendingString:@"_vertex"], [names[i] stringByAppendingString:@"_fragment"], i != GROUND ? BLEND : COPY, Z, 1, RGBA);
            if (!ways[i]) return 0;
        }
        bakes = pipeline(lib, @"model_vertex", @"bake_fragment", COPY, Z, 1, RGBA);
        icons = pipeline(lib, @"model_vertex", @"icon_fragment", COPY, Z, 4, RGBA);
        casts = pipeline(lib, @"cast_vertex", @"cast_fragment", COPY, Z, 1, RGBA);
        blits = pipeline(lib, @"full_vertex", @"blit_fragment", COPY, none, 1, RGBA);
        shrinks = pipeline(lib, @"full_vertex", @"shrink_fragment", COPY, none, 1, RGBA);
        enlarges = pipeline(lib, @"full_vertex", @"enlarge_fragment", COPY, none, 1, BGRA);
        laid = pipeline(lib, @"laid_vertex", @"laid_fragment", OVER, none, 1, BGRA);
        layers = pipeline(lib, @"full_vertex", @"layer_fragment", OVER, none, 1, BGRA);
        near = depthState(MTLCompareFunctionLessEqual, true);
        behind = depthState(MTLCompareFunctionGreater, false);
        always = depthState(MTLCompareFunctionAlways, false);
        plain = picture(MTLPixelFormatRGBA8Unorm, 1, 1, false, 1, MTLStorageModeShared);
        sheet = picture(MTLPixelFormatRGBA8Unorm, SHEET, SHEET, false, 1, MTLStorageModeShared);
        return bakes && icons && casts && blits && shrinks && enlarges && laid && layers;
    }
}

void gfx_sheet(int x, int y, int w, int h, const uint8_t *px) {
    [sheet replaceRegion:MTLRegionMake2D((NSUInteger)x, (NSUInteger)y, (NSUInteger)w, (NSUInteger)h) mipmapLevel:0 withBytes:px bytesPerRow:(NSUInteger)w * 4];
}

/// `kind`: 0 for painted colours with smaller copies, 1 for plain numbers, 2 for pairs of 16-bit floats, 3 for a picture of the interface with smaller copies.
int32_t tyrants_gfx_texture(const uint8_t *px, uint64_t n, int32_t w, int32_t h, int32_t kind) {
    @autoreleasepool {
        if (w < 1 || h < 1 || n < (uint64_t)w * (uint64_t)h * 4) return -1;
        MTLPixelFormat f = kind == 0 ? MTLPixelFormatRGBA8Unorm_sRGB : kind == 2 ? MTLPixelFormatRG16Float : MTLPixelFormatRGBA8Unorm;
        const bool mips = kind == 0 || kind == 3;
        id<MTLTexture> t = picture(f, (NSUInteger)w, (NSUInteger)h, mips, 1, MTLStorageModeShared);
        [t replaceRegion:MTLRegionMake2D(0, 0, (NSUInteger)w, (NSUInteger)h) mipmapLevel:0 withBytes:px bytesPerRow:(NSUInteger)w * 4];
        if (mips && w + h > 2) {
            id<MTLCommandBuffer> c = [queue commandBuffer];
            id<MTLBlitCommandEncoder> b = [c blitCommandEncoder];
            [b generateMipmapsForTexture:t];
            [b endEncoding];
            done(c);
        }
        [textures addObject:t];
        return (int32_t)textures.count - 1;
    }
}
static id<MTLTexture> texture(int32_t i) { return i >= 0 && (NSUInteger)i < textures.count ? textures[(NSUInteger)i] : plain; }
/// Paints a texture again.
void tyrants_gfx_repaint(int32_t i, const uint8_t *px, uint64_t n) {
    id<MTLTexture> t = texture(i);
    [last waitUntilCompleted];
    if (n >= t.width * t.height * 4) [t replaceRegion:MTLRegionMake2D(0, 0, t.width, t.height) mipmapLevel:0 withBytes:px bytesPerRow:t.width * 4];
}
void tyrants_gfx_drop_texture(int32_t i) {
    if (i >= 0 && (NSUInteger)i < textures.count) textures[(NSUInteger)i] = plain;
}

/// Numbers of the corners, then the order they are joined in. `look` says how its skin lies on it.
int32_t tyrants_gfx_mesh(const uint8_t *data, uint64_t n, int32_t corners, int32_t index, int32_t skin, const float *look, uint64_t looks) {
    @autoreleasepool {
        if (meshCount == 1024 || looks < 12) return -1;
        Mesh *m = &meshes[meshCount];
        m->data = bytes(data, n);
        m->corners = (uint32_t)corners;
        m->index = (uint32_t)index;
        m->skin = texture(skin);
        memcpy(m->look, look, SKIN);
        return meshCount++;
    }
}
/// Paints a mesh again: the ground of the next battle.
void tyrants_gfx_remesh(int32_t i, const uint8_t *data, uint64_t n, int32_t corners, int32_t index) {
    if (i < 0 || i >= meshCount) return;
    meshes[i].data = bytes(data, n);
    meshes[i].corners = (uint32_t)corners;
    meshes[i].index = (uint32_t)index;
}

static void drawMesh(id<MTLRenderCommandEncoder> e, Mesh *m, uint32_t first, uint32_t count) {
    [e setVertexBuffer:m->data offset:0 atIndex:0];
    [e setVertexBytes:&m->corners length:4 atIndex:1];
    [e setFragmentBytes:m->look length:SKIN atIndex:1];
    [e setFragmentTexture:m->skin atIndex:0];
    [e drawIndexedPrimitives:MTLPrimitiveTypeTriangle indexCount:m->index indexType:MTLIndexTypeUInt32 indexBuffer:m->data indexBufferOffset:m->corners * 100 instanceCount:count baseVertex:0 baseInstance:first];
}
static void studio(id<MTLRenderCommandEncoder> e, const float *light, uint64_t n, id<MTLBuffer> posed, float flip) {
    [e setVertexBytes:light length:n * 4 atIndex:3];
    [e setVertexBytes:&flip length:4 atIndex:4];
    [e setVertexBuffer:posed offset:0 atIndex:2];
    [e setFragmentBytes:light length:n * 4 atIndex:0];
    [e setFragmentTexture:texture(0) atIndex:1];
    [e setFragmentTexture:texture(1) atIndex:2];
}

/// Photographs models row by row and makes a sheet of them. For each row: y, height, and the first of its poses and
/// their number for each of two meshes. `leaf` and `scale` are for the step that makes pixels of it.
int32_t tyrants_gfx_bake(const int32_t *mesh, uint64_t kinds, const int32_t *rows, uint64_t rowLen, const float *poses, uint64_t poseLen, const float *light, uint64_t lightLen, const float *table,
                         uint64_t tableLen, int32_t w, int32_t h, float leaf, float scale, int32_t shadow) {
    @autoreleasepool {
        int at = 0;
        while (at < 2048 && sheets[at].size[0]) at++;
        if (at == 2048 || rowLen < 6 || w < 1 || h < 1) return -1;
        Sheet *s = &sheets[at];
        s->size[0] = picture(MTLPixelFormatRGBA8Unorm, (NSUInteger)w, (NSUInteger)h, false, 1, MTLStorageModeShared);
        s->table = bytes(table, tableLen * 4);
        s->n = (uint32_t)(tableLen / 8);
        s->scale = scale;
        NSUInteger bw = (NSUInteger)w * 2, bh = (NSUInteger)rows[1] * 2;
        if (!big || big.width != bw || big.height != bh) {
            big = picture(MTLPixelFormatRGBA8Unorm, bw, bh, false, 1, MTLStorageModePrivate);
            bigDepth = picture(MTLPixelFormatDepth32Float, bw, bh, false, 1, MTLStorageModePrivate);
        }
        id<MTLBuffer> posed = bytes(poses, poseLen * 4);
        id<MTLCommandBuffer> c = [queue commandBuffer];
        for (uint64_t r = 0; r + 5 < rowLen; r += 6) {
            id<MTLRenderCommandEncoder> e = pass(c, big, bigDepth, true);
            studio(e, light, lightLen, posed, -1);
            [e setFrontFacingWinding:MTLWindingClockwise];
            for (int step = shadow ? 0 : 1; step < 2; step++) {
                [e setRenderPipelineState:step ? bakes : casts];
                [e setDepthStencilState:step ? near : always];
                [e setCullMode:step ? MTLCullModeBack : MTLCullModeNone];
                for (uint64_t k = 0; k < kinds && k < 2; k++) {
                    if (rows[r + 3 + k * 2] > 0) drawMesh(e, &meshes[mesh[k]], (uint32_t)rows[r + 2 + k * 2], (uint32_t)rows[r + 3 + k * 2]);
                }
            }
            [e endEncoding];
            e = pass(c, s->size[0], nil, r == 0);
            [e setRenderPipelineState:blits];
            [e setScissorRect:(MTLScissorRect){0, (NSUInteger)rows[r], (NSUInteger)w, (NSUInteger)rows[r + 1]}];
            [e setFragmentTexture:big atIndex:0];
            [e setFragmentBytes:(float[]){(float)rows[r], leaf} length:8 atIndex:0];
            [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
            [e endEncoding];
        }
        [c commit];
        return at;
    }
}
void tyrants_gfx_drop_sheet(int32_t i) {
    if (i >= 0 && i < 2048) sheets[i] = (Sheet){0};
}
/// The sheet as it is, or halved once or twice for a picture seen from far away. Made when it is first asked for.
static id<MTLTexture> halved(id<MTLCommandBuffer> c, Sheet *s, int times) {
    for (int i = 1; i <= times; i++) {
        if (s->size[i]) continue;
        id<MTLTexture> from = s->size[i - 1];
        s->size[i] = picture(MTLPixelFormatRGBA8Unorm, (from.width + 1) / 2, (from.height + 1) / 2, false, 1, MTLStorageModePrivate);
        id<MTLRenderCommandEncoder> e = pass(c, s->size[i], nil, true);
        [e setRenderPipelineState:shrinks];
        [e setFragmentTexture:from atIndex:0];
        [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
        [e endEncoding];
    }
    return s->size[times];
}

/// Draws one picture of w by h of the field, for tyrants_gfx_show. Each draw is a way, the mesh, sheet or kind of mark it is about,
/// where its numbers begin, and how many there are. `scene` ends with size, zoom and the rest.
void tyrants_gfx_frame(int32_t w, int32_t h, const float *scene, uint64_t sceneLen, const float *data, uint64_t dataLen, const int32_t *draws, uint64_t drawLen, int32_t fog, int32_t height) {
    @autoreleasepool {
        if (!gpu || w < 1 || h < 1 || sceneLen < 56) return;
        NSUInteger W = (NSUInteger)w, H = (NSUInteger)h;
        if (!shown || shown.width != W || shown.height != H) {
            shown = picture(MTLPixelFormatRGBA8Unorm, W, H, false, 1, MTLStorageModeShared);
            depth = picture(MTLPixelFormatDepth32Float, W, H, false, 1, MTLStorageModePrivate);
        }
        id<MTLCommandBuffer> c = [queue commandBuffer];
        const float zoom = scene[50];
        id<MTLTexture> maps[drawLen / 4 + 1];
        float more[drawLen / 4 + 1], less[drawLen / 4 + 1];
        for (uint64_t i = 0; i < drawLen / 4; i++) {
            int32_t way = draws[i * 4], id = draws[i * 4 + 1];
            if (way < SHADOW || way > RIM) continue;
            Sheet *s = &sheets[id];
            float k = zoom / s->scale;
            int times = s->scale > 1 ? 0 : (int)fmaxf(0, fminf(2, floorf(log2f(1 / k) - .1f + .5f)));
            maps[i] = halved(c, s, times);
            less[i] = (float)(1 << times);
            more[i] = k * less[i];
        }
        id<MTLRenderCommandEncoder> e = pass(c, shown, depth, true);
        id<MTLBuffer> numbers = dataLen ? bytes(data, dataLen * 4) : nil;
        [e setVertexBytes:scene length:sceneLen * 4 atIndex:1];
        [e setFrontFacingWinding:MTLWindingCounterClockwise];
        for (uint64_t i = 0; i < drawLen / 4; i++) {
            const int32_t way = draws[i * 4], id = draws[i * 4 + 1];
            const NSUInteger count = (NSUInteger)draws[i * 4 + 3];
            [e setRenderPipelineState:ways[way]];
            [e setDepthStencilState:way == BODY ? near : way == GHOST || way == SEEN || way == PLAN ? behind : always];
            [e setCullMode:way == GROUND ? MTLCullModeBack : MTLCullModeNone];
            if (way <= WATER) {
                [e setFragmentBytes:scene length:sceneLen * 4 atIndex:0];
                [e setFragmentTexture:texture(fog) atIndex:0];
                [e setFragmentTexture:texture(height) atIndex:1];
            }
            [e setVertexBuffer:numbers offset:(NSUInteger)draws[i * 4 + 2] * 4 atIndex:0];
            if (way == GROUND) {
                [e setVertexBuffer:meshes[id].data offset:0 atIndex:0];
                [e drawIndexedPrimitives:MTLPrimitiveTypeTriangle indexCount:meshes[id].index indexType:MTLIndexTypeUInt32 indexBuffer:meshes[id].data indexBufferOffset:meshes[id].corners * 36];
                continue;
            }
            if (way >= SHADOW && way <= RIM) {
                struct { float less, more, scale; uint32_t n; } sheet = {less[i], more[i], sheets[id].scale, sheets[id].n};
                [e setVertexBytes:&sheet length:16 atIndex:2];
                [e setFragmentBytes:&sheet length:16 atIndex:0];
                [e setVertexBuffer:sheets[id].table offset:0 atIndex:3];
                [e setVertexTexture:texture(fog) atIndex:0];
                [e setFragmentTexture:maps[i] atIndex:0];
            } else if (way == MARKS) {
                uint32_t kind = (uint32_t)id;
                [e setVertexBytes:&kind length:4 atIndex:2];
                [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:(NSUInteger[]){288, 54, 24, 30}[kind & 3] instanceCount:count];
                continue;
            }
            [e drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4 instanceCount:count];
        }
        [e endEncoding];
        [c commit];
    }
}

/// The layer of the window that tyrants_gfx_show draws on from now on.
void gfx_window(CAMetalLayer *l) {
    window = l;
    window.device = gpu;
    window.pixelFormat = MTLPixelFormatBGRA8Unorm;
    window.framebufferOnly = YES;
}
/// Shows the field, if there is one, and lays the interface over it. Each step is what to do, where its pieces begin, how many there are, and a picture:
/// 0 draws them, 1 begins to paint apart from the rest, and 2 lays that over it, `count` of 1000 thick.
void tyrants_gfx_show(int32_t w, int32_t h, int32_t field, const float *bits, uint64_t bitLen, const int32_t *steps, uint64_t stepLen, int32_t grain) {
    @autoreleasepool {
        if (!gpu || w < 1 || h < 1) return;
        const NSUInteger W = (NSUInteger)w, H = (NSUInteger)h;
        [last waitUntilCompleted]; // textures may be painted again after this
        id<CAMetalDrawable> to = nil;
        id<MTLTexture> on;
        if (window) {
            if (window.drawableSize.width != w || window.drawableSize.height != h) window.drawableSize = CGSizeMake(w, h);
            to = [window nextDrawable];
            if (!to) return;
            on = to.texture;
        } else {
            if (!target || target.width != W || target.height != H) target = picture(MTLPixelFormatBGRA8Unorm, W, H, false, 1, MTLStorageModeShared);
            on = target;
        }
        id<MTLCommandBuffer> c = [queue commandBuffer];
        __block id<MTLRenderCommandEncoder> e = pass(c, on, nil, true);
        if (field && shown) {
            [e setRenderPipelineState:enlarges];
            [e setFragmentTexture:shown atIndex:0];
            [e setFragmentBytes:(float[]){(float)w, (float)h} length:8 atIndex:0];
            [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
        }
        id<MTLBuffer> pieces = bitLen ? bytes(bits, bitLen * 4) : nil;
        void (^ready)(void) = ^{
            [e setRenderPipelineState:laid];
            [e setVertexBuffer:pieces offset:0 atIndex:0];
            [e setVertexBytes:(float[]){(float)w, (float)h} length:8 atIndex:1];
            [e setFragmentBuffer:pieces offset:0 atIndex:0];
            [e setFragmentTexture:sheet atIndex:0];
            [e setFragmentTexture:texture(grain) atIndex:1];
        };
        ready();
        for (uint64_t i = 0; i + 3 < stepLen; i += 4) {
            const int32_t *s = steps + i;
            if (s[0] == 0 && s[2] > 0) {
                [e setFragmentTexture:texture(s[3]) atIndex:2];
                [e drawPrimitives:MTLPrimitiveTypeTriangleStrip vertexStart:0 vertexCount:4 instanceCount:(NSUInteger)s[2] baseInstance:(NSUInteger)s[1]];
            } else if (s[0] == 1) {
                if (!apart || apart.width != W || apart.height != H) apart = picture(MTLPixelFormatBGRA8Unorm, W, H, false, 1, MTLStorageModePrivate);
                [e endEncoding];
                e = pass(c, apart, nil, true);
                ready();
            } else if (s[0] == 2) {
                [e endEncoding];
                e = pass(c, on, nil, false);
                [e setRenderPipelineState:layers];
                [e setFragmentTexture:apart atIndex:0];
                [e setFragmentBytes:&(float){(float)s[2] / 1000} length:4 atIndex:0];
                [e drawPrimitives:MTLPrimitiveTypeTriangle vertexStart:0 vertexCount:3];
                ready();
            }
        }
        [e endEncoding];
        if (to) [c presentDrawable:to];
        [c commit];
        last = c;
    }
}

static int32_t copyOut(id<MTLTexture> t, int32_t x, int32_t y, int32_t w, int32_t h, uint8_t *out, uint64_t n) {
    if (!t || x < 0 || y < 0 || w < 1 || h < 1 || (NSUInteger)(x + w) > t.width || (NSUInteger)(y + h) > t.height || n < (uint64_t)w * (uint64_t)h * 4) return 0;
    [t getBytes:out bytesPerRow:(NSUInteger)w * 4 fromRegion:MTLRegionMake2D((NSUInteger)x, (NSUInteger)y, (NSUInteger)w, (NSUInteger)h) mipmapLevel:0];
    return 1;
}
/// The pixels of a sheet, of the field when `from` is -1, or of all that was shown when it is -2.
int32_t tyrants_gfx_read(int32_t from, int32_t x, int32_t y, int32_t w, int32_t h, uint8_t *out, uint64_t n) {
    @autoreleasepool {
        done([queue commandBuffer]); // what was asked for before is drawn now
        if (from == -2) {
            if (!copyOut(target, x, y, w, h, out, n)) return 0;
            for (int64_t i = 0; i < (int64_t)w * h * 4; i += 4) {
                const uint8_t b = out[i];
                out[i] = out[i + 2];
                out[i + 2] = b;
            }
            return 1;
        }
        return copyOut(from < 0 ? shown : sheets[from & 2047].size[0], x, y, w, h, out, n);
    }
}
/// A picture of one model for a button, `size` pixels wide.
int32_t tyrants_gfx_icon(int32_t mesh, const float *pose, uint64_t poseLen, const float *light, uint64_t lightLen, int32_t size, uint8_t *out, uint64_t n) {
    @autoreleasepool {
        if (mesh < 0 || mesh >= meshCount || size < 1) return 0;
        NSUInteger s = (NSUInteger)size;
        id<MTLTexture> soft = picture(MTLPixelFormatRGBA8Unorm, s, s, false, 4, MTLStorageModePrivate);
        id<MTLTexture> flat = picture(MTLPixelFormatRGBA8Unorm, s, s, false, 1, MTLStorageModeShared);
        MTLRenderPassDescriptor *d = [MTLRenderPassDescriptor new];
        d.colorAttachments[0].texture = soft;
        d.colorAttachments[0].resolveTexture = flat;
        d.colorAttachments[0].loadAction = MTLLoadActionClear;
        d.colorAttachments[0].storeAction = MTLStoreActionMultisampleResolve;
        d.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0);
        d.depthAttachment.texture = picture(MTLPixelFormatDepth32Float, s, s, false, 4, MTLStorageModePrivate);
        d.depthAttachment.loadAction = MTLLoadActionClear;
        d.depthAttachment.clearDepth = 1;
        id<MTLCommandBuffer> c = [queue commandBuffer];
        id<MTLRenderCommandEncoder> e = [c renderCommandEncoderWithDescriptor:d];
        [e setRenderPipelineState:icons];
        [e setDepthStencilState:near];
        [e setCullMode:MTLCullModeBack];
        [e setFrontFacingWinding:MTLWindingCounterClockwise];
        studio(e, light, lightLen, bytes(pose, poseLen * 4), 1);
        drawMesh(e, &meshes[mesh], 0, 1);
        [e endEncoding];
        done(c);
        return copyOut(flat, 0, 0, size, size, out, n);
    }
}
