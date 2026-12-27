// Draws the home-screen icons from public/logo.svg. Run with: npm run icons
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const logo = await readFile('public/logo.svg', 'utf8')
// Phones cut their own icon shape, so these need the colour right to the corners.
const square = logo.replace('rx="23"', 'rx="0"')

const draw = (svg, size, file) =>
  sharp(Buffer.from(svg), { density: 600 }).resize(size, size).png().toFile(`public/${file}`)

await draw(logo, 192, 'icon-192.png')
await draw(logo, 512, 'icon-512.png')
await draw(square, 512, 'icon-maskable-512.png')
await sharp(Buffer.from(square), { density: 600 })
  .resize(180, 180)
  .flatten({ background: '#12402f' })
  .png()
  .toFile('public/apple-touch-icon.png')
