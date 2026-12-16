import { GameModeId } from '@open-dart/game/types/gameMode'
import { buildPracticeGamePath } from '../../lib/game/gameRoute'
import { PracticeStartDialog } from './PracticeStartDialog'

export interface JdcChallengeSetupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export const JdcChallengeSetupDialog = ({ open, onOpenChange }: JdcChallengeSetupDialogProps) => (
  <PracticeStartDialog
    open={open}
    onOpenChange={onOpenChange}
    title="JDC Challenge"
    description="A fixed routine: Shanghai on 10–15, a doubles run, then Shanghai on 15–20."
    details={[
      'Shanghai visits use three columns for the current number — Miss, Single, Treble, Double. Hitting all three rings earns a 100-point Shanghai bonus.',
      'Doubles visits are Hit or Miss only (D1, D2, D3…). The bullseye scores 100; the outer bull does not count.',
    ]}
    gamePath={buildPracticeGamePath(GameModeId.JdcChallenge)}
  />
)
