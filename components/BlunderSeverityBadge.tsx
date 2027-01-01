import { blunderSeverity } from '@/lib/analysis'
import { getStrings } from '@/lib/i18n/strings'
import { Badge } from './Badge'
import { Tooltip } from './Tooltip'

export function BlunderSeverityBadge({ winDrop }: { winDrop: number }) {
  const s = getStrings()
  const severity = blunderSeverity(winDrop)
  return (
    <Tooltip text={s.blunderBadge.titles[severity]} className="">
      <Badge tone={severity === 'severe' ? 'rose' : 'amber'} shape="tag">
        {s.blunderBadge.labels[severity]}
      </Badge>
    </Tooltip>
  )
}
