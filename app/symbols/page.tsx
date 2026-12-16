import { getSymbolStats } from '@/app/actions'
import { SymbolTrainer } from '@/components/SymbolTrainer'
import { symbolCategoryKey } from '@/lib/symbolStats'

export default async function SymbolsPage() {
  const stats = await getSymbolStats()
  const bests = Object.fromEntries(
    stats.flatMap((c) =>
      c.best === null ? [] : [[symbolCategoryKey(c.mode, c.format, c.setSize), c.best]],
    ),
  )
  return <SymbolTrainer initialBests={bests} />
}
