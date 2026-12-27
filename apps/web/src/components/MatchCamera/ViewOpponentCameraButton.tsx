import { Button } from '@chakra-ui/react'

export interface ViewOpponentCameraButtonProps {
  onView: () => void
  label?: string
}

export const ViewOpponentCameraButton = ({
  onView,
  label = 'Watch camera',
}: ViewOpponentCameraButtonProps) => (
  <Button
    size="lg"
    variant="solid"
    colorPalette="blue"
    fontSize="md"
    fontWeight="semibold"
    px={8}
    h="48px"
    borderRadius="full"
    shadow="lg"
    onClick={onView}
  >
    {label}
  </Button>
)
