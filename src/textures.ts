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
