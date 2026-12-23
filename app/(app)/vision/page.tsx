import { getVisionStats, getWeakSquares } from '@/app/actions'
import { VisionTrainer } from '@/components/VisionTrainer'
import { parseVisionSetup } from '@/lib/vision'
import { visionCategoryKey } from '@/lib/visionStats'

export default async function VisionPage({
  searchParams,
}: {
  searchParams: Promise<{ [param: string]: string | string[] | undefined }>
}) {
  const [stats, weakSquares, params] = await Promise.all([
    getVisionStats(),
    getWeakSquares(),
    searchParams,
  ])
  const setup = parseVisionSetup(params)
  const bests = Object.fromEntries(
    stats.flatMap((c) =>
      c.best === null
        ? []
        : [[visionCategoryKey(c.mode, c.answer, c.timeMode, c.timeLimitMs), c.best]],
    ),
  )
  return (
    <VisionTrainer
      key={`${setup.mode}:${setup.answer}:${setup.side}`}
      initialBests={bests}
      initialSetup={setup}
      weakSquares={weakSquares}
    />
  )
}
