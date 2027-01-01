import { useTheme } from '../context/ThemeContext'

export default function CampusSky() {
  const { theme } = useTheme()
  if (theme !== 'campus') return null
  return (
    <div className="campus-night" aria-hidden="true">
      <i />
      <i />
      <span />
    </div>
  )
}
