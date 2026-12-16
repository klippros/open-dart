import { Dialog, Portal, Stack, Text } from '@chakra-ui/react'
import type { ReactNode } from 'react'
import { darkDialogContentProps } from '../darkDialogContentProps'
import { SetupPageActions } from '../SetupPageLayout/SetupPageActions'

export interface SetupDialogShellProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: ReactNode
  primaryLabel: string
  primaryDisabled?: boolean
  backLabel?: string
  onBack: () => void
  onPrimary: () => void
  /** Settings / form controls below the description. */
  children?: ReactNode
  /** Nested dialogs (e.g. sign-in) rendered inside the root. */
  overlays?: ReactNode
}

export const SetupDialogShell = ({
  open,
  onOpenChange,
  title,
  description,
  primaryLabel,
  primaryDisabled = false,
  backLabel = 'Back',
  onBack,
  onPrimary,
  children,
  overlays,
}: SetupDialogShellProps) => (
  <Dialog.Root
    open={open}
    placement="center"
    scrollBehavior="inside"
    onOpenChange={(details) => {
      onOpenChange(details.open)
    }}
  >
    <Portal>
      <Dialog.Backdrop />
      <Dialog.Positioner>
        <Dialog.Content
          bg={darkDialogContentProps.bg}
          borderWidth={darkDialogContentProps.borderWidth}
          borderColor={darkDialogContentProps.borderColor}
          color={darkDialogContentProps.color}
          shadow={darkDialogContentProps.shadow}
          maxW="32rem"
          w="full"
          mx={4}
          maxH="90dvh"
          display="flex"
          flexDirection="column"
        >
          <Dialog.Body flex="1" minH={0} overflowY="auto" className="hide-scrollbar" py={5}>
            <Stack gap={6} align="stretch">
              <Dialog.Title
                color="white"
                fontSize="xl"
                fontFamily="Archivo Black, sans-serif"
                lineHeight="1.2"
              >
                {title}
              </Dialog.Title>
              {typeof description === 'string' ? (
                <Text color="whiteAlpha.700" fontSize="md" lineHeight="1.65">
                  {description}
                </Text>
              ) : (
                description
              )}
              {children}
            </Stack>
          </Dialog.Body>
          <Dialog.Footer flexShrink={0} pt={2} pb={5}>
            <SetupPageActions
              backLabel={backLabel}
              primaryLabel={primaryLabel}
              primaryDisabled={primaryDisabled}
              onBack={onBack}
              onPrimary={onPrimary}
            />
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Positioner>
    </Portal>
    {overlays}
  </Dialog.Root>
)
