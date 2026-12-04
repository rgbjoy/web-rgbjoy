import { Globe, LaptopMinimal, Smartphone, type LucideProps } from 'lucide-react'
import type { ProjectPlatform } from '../data/platforms'

export function PlatformIcon({
  platform,
  ...props
}: { platform: ProjectPlatform } & LucideProps) {
  switch (platform) {
    case 'web':
      return <Globe {...props} />
    case 'macos':
      return <LaptopMinimal {...props} />
    case 'ios':
      return <Smartphone {...props} />
  }
}
