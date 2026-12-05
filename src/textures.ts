import * as THREE from 'three'
import { seeded } from './noise'

/** Procedural canvas textures for the greenhouse. Everything is painted at start-up, so no assets are shipped. */
function paint(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return { canvas, ctx: canvas.getContext('2d')! }
}

function texture(canvas: HTMLCanvasElement, srgb = true, repeat = false) {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = 8
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

// ---------- Wood ----------

export function woodTexture(palette: string[], planks = 8, seed = 3) {
  const size = 1024
  const rand = seeded(seed)
  const color = paint(size, size)
  const height = paint(size, size)
  color.ctx.fillStyle = '#7a5230'
  color.ctx.fillRect(0, 0, size, size)
  height.ctx.fillStyle = '#888'
  height.ctx.fillRect(0, 0, size, size)
  const width = size / planks
  for (let p = 0; p < planks; p++) {
    const x0 = p * width
    const joint = rand() * size
    for (const [y0, y1] of [
      [joint - size, joint],
      [joint, joint + size],
    ]) {
      const base = palette[Math.floor(rand() * palette.length)]
      for (const [c, h] of [
        [color.ctx, height.ctx],
      ] as const) {
        c.save()
        h.save()
        for (const g of [c, h]) {
          g.beginPath()
          g.rect(x0 + 1.5, y0 + 1.5, width - 3, y1 - y0 - 3)
          g.clip()
        }
        c.fillStyle = base
        c.fillRect(x0, y0, width, y1 - y0)
        const tilt = (rand() - 0.5) * 0.04
        for (let i = 0; i < 70; i++) {
          const x = x0 + rand() * width
          const wave = rand() * 6 + 2
          const phase = rand() * 6
          const dark = rand() < 0.65
          c.strokeStyle = dark ? `rgba(70,38,14,${0.05 + rand() * 0.12})` : `rgba(255,224,170,${0.04 + rand() * 0.1})`
          h.strokeStyle = dark ? `rgba(0,0,0,${0.1 + rand() * 0.22})` : `rgba(255,255,255,${0.06 + rand() * 0.12})`
          c.lineWidth = h.lineWidth = 0.6 + rand() * 1.8
          for (const g of [c, h]) {
            g.beginPath()
            for (let y = y0; y <= y1; y += 16) g.lineTo(x + Math.sin(y * 0.012 + phase) * wave + (y - y0) * tilt, y)
            g.stroke()
          }
        }
        if (rand() < 0.45) {
          const kx = x0 + width * (0.25 + rand() * 0.5)
          const ky = y0 + (y1 - y0) * (0.2 + rand() * 0.6)
          for (let r = 3; r < 30; r += 4) {
            c.strokeStyle = `rgba(60,30,10,${0.35 - r * 0.009})`
            h.strokeStyle = `rgba(0,0,0,${0.5 - r * 0.014})`
            c.lineWidth = h.lineWidth = 1.5
            for (const g of [c, h]) {
              g.beginPath()
              g.ellipse(kx, ky, r * 0.9, r * 2.1, 0, 0, Math.PI * 2)
              g.stroke()
            }
          }
        }
        c.restore()
        h.restore()
      }
    }
  }
  return { map: texture(color.canvas, true, true), bump: texture(height.canvas, false, true) }
}

// ---------- Rug ----------

export function rugTexture() {
  const size = 1024
  const { canvas, ctx } = paint(size, size)
  const rand = seeded(11)
  const c = size / 2
  const ring = (r0: number, r1: number, fill: string) => {
    ctx.beginPath()
    ctx.arc(c, c, r1, 0, Math.PI * 2)
    ctx.arc(c, c, r0, 0, Math.PI * 2, true)
    ctx.fillStyle = fill
    ctx.fill('evenodd')
  }
  ring(0, 512, '#f1e4c4')
  ring(0, 494, '#d96b4b')
  ring(0, 472, '#f1e4c4')
  ring(0, 456, '#3f8a73')
  ring(300, 456, '#4c9a80')
  ring(0, 300, '#f1e4c4')
  ring(0, 286, '#e7a93a')
  ring(0, 260, '#2f6b55')
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    ctx.save()
    ctx.translate(c + Math.cos(a) * 378, c + Math.sin(a) * 378)
    ctx.rotate(a + Math.PI / 2)
    ctx.fillStyle = i % 2 ? '#f6ead0' : '#e7a93a'
    ctx.beginPath()
    ctx.moveTo(0, -42)
    ctx.quadraticCurveTo(26, 0, 0, 42)
    ctx.quadraticCurveTo(-26, 0, 0, -42)
    ctx.fill()
    ctx.fillStyle = '#d96b4b'
    ctx.beginPath()
    ctx.arc(0, 0, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  const petals = ['#f4a3b8', '#f8c9d4', '#ef7f9a']
  for (let layer = 0; layer < 3; layer++) {
    const n = 10 - layer * 2
    for (let i = 0; i < n; i++) {
      ctx.save()
      ctx.translate(c, c)
      ctx.rotate((i / n) * Math.PI * 2 + layer * 0.3)
      ctx.fillStyle = petals[layer]
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(46 - layer * 10, -60, 34 - layer * 8, -(210 - layer * 60), 0, -(235 - layer * 62))
      ctx.bezierCurveTo(-34 + layer * 8, -(210 - layer * 60), -46 + layer * 10, -60, 0, 0)
      ctx.fill()
      ctx.strokeStyle = 'rgba(120,40,70,0.25)'
      ctx.lineWidth = 3
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.fillStyle = '#e7a93a'
  ctx.beginPath()
  ctx.arc(c, c, 34, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 26000; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'
    ctx.fillRect(rand() * size, rand() * size, 2, 2)
  }
  return texture(canvas)
}

export function weaveTexture() {
  const { canvas, ctx } = paint(64, 64)
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, 64, 64)
  for (let i = 0; i < 64; i += 4) {
    ctx.fillStyle = i % 8 ? '#a0a0a0' : '#5a5a5a'
    ctx.fillRect(0, i, 64, 3)
    ctx.fillStyle = i % 8 ? '#6a6a6a' : '#b0b0b0'
    ctx.fillRect(i, 0, 3, 64)
  }
  return texture(canvas, false, true)
}

// ---------- Sky ----------

export function skyTexture(sun: THREE.Vector3) {
  const w = 2048
  const h = 1024
  const { canvas, ctx } = paint(w, h)
  const rand = seeded(5)
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#4f9be0')
  sky.addColorStop(0.28, '#8fcbf2')
  sky.addColorStop(0.44, '#dcefe6')
  sky.addColorStop(0.5, '#fbf1cf')
  sky.addColorStop(0.52, '#cfdca0')
  sky.addColorStop(1, '#6f8f4c')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  const blob = (x: number, y: number, rx: number, ry: number, rgb: string, alpha: number) => {
    for (const dx of [-w, 0, w]) {
      ctx.save()
      ctx.translate(x + dx, y)
      ctx.scale(rx, ry)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, `rgba(${rgb},${alpha})`)
      g.addColorStop(0.55, `rgba(${rgb},${alpha * 0.5})`)
      g.addColorStop(1, `rgba(${rgb},0)`)
      ctx.fillStyle = g
      ctx.fillRect(-1, -1, 2, 2)
      ctx.restore()
    }
  }
  for (let i = 0; i < 46; i++) blob(rand() * w, h * (0.16 + rand() * 0.27), 70 + rand() * 150, 14 + rand() * 24, '255,255,255', 0.35 + rand() * 0.3)
  const horizon = h * 0.5
  for (const [count, size, rgb, lift] of [
    [260, 46, '154,190,170', 0],
    [220, 60, '104,160,96', 10],
    [200, 76, '66,128,74', 26],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const s = size * (0.5 + rand())
      blob(rand() * w, horizon - lift * rand() + s * 0.1, s, s * (0.6 + rand() * 0.5), rgb, 0.85)
    }
  }
  const phi = (Math.atan2(sun.z, -sun.x) + Math.PI * 2) % (Math.PI * 2)
  const sx = (phi / (Math.PI * 2)) * w
  const sy = (1 - (0.5 + Math.asin(sun.clone().normalize().y) / Math.PI)) * h
  blob(sx, sy, 420, 300, '255,244,214', 0.65)
  blob(sx, sy, 150, 110, '255,250,236', 0.95)
  blob(sx, sy, 46, 46, '255,255,255', 1)
  return texture(canvas)
}

// ---------- Soft light shapes ----------

export function beamTexture() {
  const w = 64
  const h = 256
  const { canvas, ctx } = paint(w, h)
  const data = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1)
    const along = Math.min(v * 6, 1) * Math.pow(1 - v, 0.9)
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1) - 0.5
      const across = Math.exp(-((u / 0.24) ** 2))
      const i = (y * w + x) * 4
      data.data.set([255, 244, 214, Math.round(255 * across * along)], i)
    }
  }
  ctx.putImageData(data, 0, 0)
  return texture(canvas)
}

export function glowTexture() {
  const { canvas, ctx } = paint(128, 128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.3, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return texture(canvas)
}

// ---------- Leaves ----------

export type LeafKind = 'ficus' | 'monstera' | 'palm' | 'fern' | 'heart' | 'banana' | 'calathea'

type Outline = (t: number) => number

function leafPath(ctx: CanvasRenderingContext2D, W: number, H: number, half: Outline, steps = 80) {
  ctx.beginPath()
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    ctx.lineTo(W / 2 + half(t) * W * 0.48, H * (1 - t * 0.985) - H * 0.005)
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps
    ctx.lineTo(W / 2 - half(t) * W * 0.48, H * (1 - t * 0.985) - H * 0.005)
  }
  ctx.closePath()
}

function shade(ctx: CanvasRenderingContext2D, W: number, H: number, base: string, tip: string, edge: string) {
  const g = ctx.createLinearGradient(0, H, 0, 0)
  g.addColorStop(0, base)
  g.addColorStop(1, tip)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const e = ctx.createLinearGradient(0, 0, W, 0)
  e.addColorStop(0, edge)
  e.addColorStop(0.28, 'rgba(0,0,0,0)')
  e.addColorStop(0.72, 'rgba(0,0,0,0)')
  e.addColorStop(1, edge)
  ctx.fillStyle = e
  ctx.fillRect(0, 0, W, H)
}

function veins(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  half: Outline,
  count: number,
  sweep: number,
  color: string,
  rib = 3,
) {
  ctx.lineCap = 'round'
  ctx.strokeStyle = color
  for (let i = 1; i < count; i++) {
    const t = (i / count) * 0.92
    const t2 = Math.min(t + sweep, 0.99)
    for (const side of [-1, 1]) {
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(W / 2, H * (1 - t))
      ctx.quadraticCurveTo(
        W / 2 + side * half(t + sweep * 0.4) * W * 0.3,
        H * (1 - t - sweep * 0.35),
        W / 2 + side * half(t2) * W * 0.44,
        H * (1 - t2),
      )
      ctx.stroke()
    }
  }
  ctx.lineWidth = rib
  ctx.beginPath()
  ctx.moveTo(W / 2, H)
  ctx.lineTo(W / 2, H * 0.03)
  ctx.stroke()
}

function pinnate(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  pairs: number,
  reach: number,
  angle: number,
  thickness: number,
  colors: [string, string],
) {
  ctx.lineCap = 'round'
  ctx.strokeStyle = colors[0]
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(W / 2, H)
  ctx.lineTo(W / 2, H * 0.02)
  ctx.stroke()
  for (let i = 0; i < pairs; i++) {
    const t = 0.08 + (i / pairs) * 0.9
    const len = reach * W * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(0.12 + t * 0.9, 1)), 0.75)
    for (const side of [-1, 1]) {
      const x0 = W / 2
      const y0 = H * (1 - t)
      const x1 = x0 + side * len * Math.cos(angle)
      const y1 = y0 - len * Math.sin(angle)
      const g = ctx.createLinearGradient(x0, y0, x1, y1)
      g.addColorStop(0, colors[0])
      g.addColorStop(1, colors[1])
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(x0, y0 + thickness)
      ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + thickness * 1.5, x1, y1)
      ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - thickness * 1.2, x0, y0 - thickness)
      ctx.fill()
    }
  }
}

export function leafTexture(kind: LeafKind) {
  const tall = kind === 'palm' || kind === 'banana' || kind === 'fern'
  const W = tall ? 512 : 256
  const H = tall ? 1024 : 512
  const { canvas, ctx } = paint(W, H)
  const rand = seeded(kind.length * 17)
  if (kind === 'palm') {
    pinnate(ctx, W, H, 34, 0.98, 0.95, 5, ['#2d6e3a', '#8dc24f'])
  } else if (kind === 'fern') {
    pinnate(ctx, W, H, 40, 0.8, 1.15, 4, ['#3f8a3f', '#a8d65f'])
  } else {
    const shapes: Record<string, Outline> = {
      ficus: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.85),
      monstera: (t) => (t < 0.08 ? 0.55 + t * 4 : Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.55) * (1 - 0.1 * t)),
      heart: (t) => (t < 0.18 ? Math.sin((t / 0.18) * 1.7) * 0.9 + 0.12 : Math.pow(Math.sin(Math.PI * Math.pow((t - 0.05) / 0.95, 0.75)), 0.8)),
      banana: (t) => 0.55 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.9)), 0.45),
      calathea: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.7),
    }
    const half = shapes[kind]
    ctx.save()
    leafPath(ctx, W, H, half)
    ctx.clip()
    if (kind === 'monstera') shade(ctx, W, H, '#1f5d34', '#6dae4a', 'rgba(8,40,20,0.5)')
    else if (kind === 'heart') shade(ctx, W, H, '#2f7a3a', '#88c25a', 'rgba(8,50,20,0.4)')
    else if (kind === 'banana') shade(ctx, W, H, '#3b8f3c', '#9fd356', 'rgba(8,50,20,0.35)')
    else if (kind === 'calathea') shade(ctx, W, H, '#2c6b3c', '#7dba58', 'rgba(8,40,20,0.45)')
    else shade(ctx, W, H, '#2a6a30', '#7cb849', 'rgba(8,40,16,0.45)')
    if (kind === 'heart') {
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = `rgba(250,236,140,${0.25 + rand() * 0.35})`
        ctx.beginPath()
        ctx.ellipse(W * (0.2 + rand() * 0.6), H * (0.15 + rand() * 0.75), 6 + rand() * 20, 4 + rand() * 12, rand() * 3, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    if (kind === 'calathea') {
      ctx.strokeStyle = 'rgba(210,235,170,0.7)'
      ctx.lineWidth = 7
      for (let i = 1; i < 9; i++) {
        const t = i / 9
        for (const s of [-1, 1]) {
          ctx.beginPath()
          ctx.moveTo(W / 2, H * (1 - t))
          ctx.lineTo(W / 2 + s * half(t + 0.1) * W * 0.4, H * (1 - t - 0.1))
          ctx.stroke()
        }
      }
    }
    veins(ctx, W, H, half, kind === 'banana' ? 34 : 12, kind === 'banana' ? 0.05 : 0.16, 'rgba(225,245,170,0.5)', kind === 'banana' ? 5 : 4)
    ctx.restore()
    if (kind === 'monstera') {
      ctx.globalCompositeOperation = 'destination-out'
      for (let i = 1; i < 6; i++) {
        const t = 0.1 + i * 0.14
        for (const s of [-1, 1]) {
          ctx.lineWidth = 15
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(W / 2 + s * W * 0.58, H * (1 - t - 0.05))
          ctx.lineTo(W / 2 + s * W * 0.14, H * (1 - t + 0.015))
          ctx.stroke()
          ctx.beginPath()
          ctx.ellipse(W / 2 + s * W * 0.22, H * (1 - t - 0.06), 9, 17, s * 0.5, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalCompositeOperation = 'source-over'
    }
    if (kind === 'banana') {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.lineWidth = 3
      for (let i = 0; i < 16; i++) {
        const t = 0.1 + rand() * 0.8
        for (const s of [-1, 1]) {
          ctx.beginPath()
          ctx.moveTo(W / 2 + s * W * 0.55, H * (1 - t))
          ctx.lineTo(W / 2 + s * W * (0.3 + rand() * 0.1), H * (1 - t + 0.03))
          ctx.stroke()
        }
      }
      ctx.globalCompositeOperation = 'source-over'
    }
  }
  const t = texture(canvas)
  t.anisotropy = 4
  return t
}
