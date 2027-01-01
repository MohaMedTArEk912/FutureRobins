import { useTheme } from '../context/ThemeContext'

export default function CampusRobin({
  portrait = false,
  quiet = false,
}: {
  portrait?: boolean
  quiet?: boolean
}) {
  const { theme } = useTheme()
  if (theme !== 'campus') return null
  return (
    <img
      className={portrait ? 'campus-portrait' : 'campus-mark'}
      data-quiet={quiet}
      width="24"
      height="22"
      src={portrait ? "/campus/robin.png" : "/favicon.svg"}
      alt=""
    />
  )
}
