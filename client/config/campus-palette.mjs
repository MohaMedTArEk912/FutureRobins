// Resolve legacy Tailwind arbitrary colors at build time. Keep the original
// declaration value as the fallback in Noir, Bento and exported material.
const palette = {
  161411: 'panel',
  151311: 'panel',
  '11100e': 'well',
  '0b0a09': 'well',
  '2f2a24': 'line',
  '3a342e': 'line',
  '23201c': 'hover',
  '26221e': 'hover',
  '1c2317': 'raised',
  '231e0f': 'raised',
  '231f14': 'raised',
  '171d14': 'raised',
  '1e1b13': 'raised',
  '0a0908': 'ink',
  '050504': 'shadow',
  '0e0d0b': 'well',
  141210: 'panel',
  '1c1917': 'raised',
  '1a1714': 'raised',
  181614: 'panel',
  181510: 'panel',
  '24201c': 'hover',
  '2e2924': 'line',
  '2b2722': 'line',
  292524: 'line',
  f5f3ec: 'paper',
  d6d0c7: 'secondary',
  b5aea4: 'secondary',
  a8a29e: 'muted',
  888177: 'muted',
  '78716c': 'muted',
  bef264: 'gold',
  fde047: 'gold',
  d2fa8a: 'sun',
  a3e635: 'amber',
  192211: 'well',
  '00e5ff': 'sky',
}
const rgbPalette = Object.fromEntries(
  Object.entries(palette).map(([hex, token]) => {
    const n = parseInt(hex, 16)
    const key = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
    return [key, { token, hex: '#' + hex }]
  }),
)

const toAlphaPercent = (alphaRaw) => {
  const a = alphaRaw.trim()
  if (a.endsWith('%')) return a
  const num = Number(a)
  if (!Number.isNaN(num)) return `${Math.round(num * 1000) / 10}%`
  return `calc(${a} * 100%)`
}

export default {
  postcssPlugin: 'future-robins-campus',
  OnceExit(root) {
    root.walkDecls((d) => {
      if (
        d.prop.startsWith('--campus-') ||
        /url\(|var\(--campus-/.test(d.value)
      )
        return
      if (d.value.includes('#')) {
        d.value = d.value.replace(/#([a-f0-9]{6})\b/gi, (hex, key) => {
          const token = palette[key.toLowerCase()]
          return token ? 'var(--campus-' + token + ', ' + hex + ')' : hex
        })
      }
      if (/rgba?\(/i.test(d.value)) {
        d.value = d.value.replace(
          /rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*([^)]+))?\s*\)/gi,
          (match, r, g, b, alpha) => {
            const entry = rgbPalette[`${Number(r)},${Number(g)},${Number(b)}`]
            if (!entry) return match
            const base = `var(--campus-${entry.token}, ${entry.hex})`
            if (!alpha || alpha.trim() === '1' || alpha.trim() === '100%') {
              return base
            }
            return `color-mix(in srgb, ${base} ${toAlphaPercent(alpha)}, transparent)`
          },
        )
      }
    })
  },
}
