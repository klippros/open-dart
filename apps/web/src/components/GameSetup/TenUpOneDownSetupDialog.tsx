import { GameModeId } from '@open-dart/game/types/gameMode'
import { buildPracticeGamePath } from '../../lib/game/gameRoute'
import { PracticeStartDialog } from './PracticeStartDialog'

export interface TenUpOneDownSetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const TenUpOneDownSetupDialog = ({ open, onOpenChange }: TenUpOneDownSetupDialogProps) => (
  <PracticeStartDialog
    open={open}
    onOpenChange={onOpenChange}
    title="10 Up 1 Down"
    description="Checkout practice that rewards finishing and nudges the target when you miss."
    details={[
      'Start on a checkout total. Hit the checkout and the next target goes up by 10; miss and it drops by 1 (down to a minimum).',
      'Double-out checkouts. Use the board for each dart, or the Visit tab for a quick Checkout / Failed.',
    ]}
    gamePath={buildPracticeGamePath(GameModeId.TenUpOneDown)}
  />
)
