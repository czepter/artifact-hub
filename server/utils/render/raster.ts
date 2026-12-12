// SVG -> PNG / WebP / JPEG. resvg (Rust, prebuilt binaries for linux amd64 and arm64, macOS, Windows) draws the SVG;
// WebP and JPEG are encoded by wasm codecs (@jsquash), so nothing here needs libvips, ImageMagick or a browser.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import v8 from 'node:v8'
import vm from 'node:vm'

export const RASTER_LIMITS = { maxScale: 4, maxEdge: 8192, maxPixels: 36_000_000 }
export interface RasterOptions { format: 'png' | 'webp' | 'jpeg', scale: number, max?: number, background: string, quality: number }

let webpReady: Promise<(d: ImageData, q: number) => Promise<ArrayBuffer>> | null = null
let jpegReady: Promise<(d: ImageData, q: number) => Promise<ArrayBuffer>> | null = null
type ImageData = { data: Uint8ClampedArray, width: number, height: number }
const wasmDir = (pkg: string) => dirname(createRequire(import.meta.url).resolve(`${pkg}/package.json`))
async function webpEncoder() {
  return webpReady ??= (async () => {
    const m = await import('@jsquash/webp/encode.js')
    await m.init(await WebAssembly.compile(readFileSync(join(wasmDir('@jsquash/webp'), 'codec/enc/webp_enc.wasm'))))
    return (d, q) => m.default(d as any, { quality: q })
  })()
}
async function jpegEncoder() {
  return jpegReady ??= (async () => {
    const m = await import('@jsquash/jpeg/encode.js')
    await m.init(await WebAssembly.compile(readFileSync(join(wasmDir('@jsquash/jpeg'), 'codec/enc/mozjpeg_enc.wasm'))))
    return (d, q) => m.default(d as any, { quality: q })
  })()
}

// The pixels of a large image live in native memory that V8 cannot see, so they pile up until a gc happens to run. After a
// large image we force one, once nothing references it. `gc` is obtained lazily; without it (or if the flag is refused) nothing happens.
const GC_PIXELS = 4_000_000
let gcFn: (() => void) | null | undefined
function forceGc() {
  if (gcFn === undefined) {
    try { v8.setFlagsFromString('--expose-gc'); gcFn = vm.runInNewContext('gc') as () => void } catch { gcFn = null }
    if (typeof gcFn !== 'function') gcFn = null
  }
  try { gcFn?.() } catch { /* a missing gc is harmless */ }
}

// One at a time, in order: two big images at once would double the native memory. A throwing call does not block the next.
let lane: Promise<unknown> = Promise.resolve()

export function rasterize(svg: string, req: RasterOptions, w: number, h: number, fontFiles: { regular: string, bold: string }): Promise<{ body: Buffer, width: number, height: number, scale: number }> {
  const run = lane.then(async () => {
    const r = await draw(svg, req, w, h, fontFiles)
    // `draw` has returned: its image is unreachable here, so the gc can free it.
    if (r.width * r.height > GC_PIXELS) { await new Promise(res => setTimeout(res, 30)); forceGc() }
    return r
  })
  lane = run.catch(() => {})
  return run
}

async function draw(svg: string, req: RasterOptions, w: number, h: number, fontFiles: { regular: string, bold: string }): Promise<{ body: Buffer, width: number, height: number, scale: number }> {
  const { renderAsync } = await import('@resvg/resvg-js')
  // Pixel size: the asked scale, lowered to honour `max` and the hard limits.
  let s = req.scale
  const edge = Math.max(w, h)
  if (req.max) s = Math.min(s, req.max / edge)
  s = Math.min(s, RASTER_LIMITS.maxEdge / edge, Math.sqrt(RASTER_LIMITS.maxPixels / (w * h)))
  const width = Math.max(1, Math.round(w * s)), height = Math.max(1, Math.round(h * s))
  const flat = req.format === 'jpeg' // no alpha in jpeg: a transparent background becomes white
  const img = await renderAsync(svg, {
    fitTo: { mode: 'width', value: width },
    background: flat && req.background === 'transparent' ? '#ffffff' : undefined,
    font: { fontFiles: [fontFiles.regular, fontFiles.bold], loadSystemFonts: process.env.HUB_RENDER_SYSTEM_FONTS === '1', defaultFontFamily: 'Liberation Sans', sansSerifFamily: 'Liberation Sans' },
    imageRendering: 0,
  })
  let body: Buffer
  if (req.format === 'png') body = img.asPng()
  else {
    // Only the encoders need the raw pixels, so only they get the copy.
    const px = { data: new Uint8ClampedArray(img.pixels.buffer, img.pixels.byteOffset, img.pixels.byteLength), width: img.width, height: img.height }
    body = Buffer.from(await (await (req.format === 'webp' ? webpEncoder() : jpegEncoder()))(px, req.quality))
  }
  return { body, width: img.width, height: img.height, scale: s }
}
