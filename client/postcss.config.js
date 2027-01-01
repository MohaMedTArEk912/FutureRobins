import tailwind from '@tailwindcss/postcss'
import autoprefixer from 'autoprefixer'
import campus from './config/campus-palette.mjs'

export default { plugins: [tailwind(), autoprefixer(), campus] }
