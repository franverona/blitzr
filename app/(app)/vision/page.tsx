import { getVisionStats } from '@/app/actions'
import { VisionTrainer } from '@/components/VisionTrainer'
import { visionCategoryKey } from '@/lib/visionStats'

export default async function VisionPage() {
  const stats = await getVisionStats()
  const bests = Object.fromEntries(
    stats.flatMap((c) =>
      c.best === null
        ? []
        : [[visionCategoryKey(c.mode, c.answer, c.timeMode, c.timeLimitMs), c.best]],
    ),
  )
  return <VisionTrainer initialBests={bests} />
}
