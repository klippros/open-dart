import { Button } from '@chakra-ui/react'

export interface ViewOpponentCameraButtonProps {
  onView: () => void
}

export const ViewOpponentCameraButton = ({ onView }: ViewOpponentCameraButtonProps) => (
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
    Watch camera
  </Button>
)
