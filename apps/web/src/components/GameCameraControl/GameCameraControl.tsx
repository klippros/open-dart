import { Box, Popover, Portal } from '@chakra-ui/react'
import { faVideo, faVideoSlash } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { cloneElement } from 'react'
import { useMatchCamera } from '../../hooks/matchCameraContext'
import { createToolbarIconButton } from '../AppHeader/toolbarButtons'
import { darkDialogContentProps } from '../darkDialogContentProps'
import { MatchCameraMenuContent } from '../MatchCamera/MatchCameraMenuContent'
import { SettingsDismissBackdrop } from '../SettingsMenu/SettingsDismissBackdrop'

/** Camera settings trigger in the match top bar (sync online matches only). */
export const GameCameraControl = () => {
  const { available, menuOpen, setMenuOpen, isTransmitting, confirmedSource, transmitPaused } =
    useMatchCamera()

  if (!available) {
    return null
  }

  const showPausedBadge = transmitPaused && confirmedSource !== null

  return (
    <Popover.Root
      open={menuOpen}
      positioning={{ placement: 'bottom-end', gutter: 8 }}
      // getUserMedia / the browser camera indicator steals focus; don't treat that as dismiss.
      closeOnInteractOutside={false}
      onFocusOutside={(event) => {
        event.preventDefault()
      }}
      onOpenChange={(details) => {
        setMenuOpen(details.open)
      }}
    >
      <Popover.Trigger asChild>
        {cloneElement(
          createToolbarIconButton(
            'Camera settings',
            <Box position="relative" display="inline-flex">
              <FontAwesomeIcon icon={confirmedSource !== null ? faVideo : faVideoSlash} />
              {isTransmitting ? (
                <Box
                  position="absolute"
                  top="-2px"
                  right="-4px"
                  w="8px"
                  h="8px"
                  borderRadius="full"
                  bg="red.400"
                  aria-hidden
                />
              ) : null}
              {showPausedBadge ? (
                <Box
                  position="absolute"
                  top="-2px"
                  right="-4px"
                  w="8px"
                  h="8px"
                  borderRadius="full"
                  bg="orange.400"
                  aria-hidden
                />
              ) : null}
            </Box>,
          ),
          {},
        )}
      </Popover.Trigger>
      <Portal>
        {menuOpen ? (
          <SettingsDismissBackdrop
            onDismiss={() => {
              setMenuOpen(false)
            }}
          />
        ) : null}
        <Popover.Positioner css={{ '--z-index': 'zIndex.popover' }}>
          <Popover.Content
            bg={darkDialogContentProps.bg}
            borderWidth={darkDialogContentProps.borderWidth}
            borderColor={darkDialogContentProps.borderColor}
            color={darkDialogContentProps.color}
            borderRadius="xl"
            shadow="2xl"
            minW={{ base: 'min(92vw, 360px)', md: '360px' }}
            maxW="420px"
            overflow="hidden"
            p={0}
            _focusVisible={{ outline: 'none' }}
          >
            <Popover.Body px={4} py={3} maxH="70vh" overflowY="auto">
              {menuOpen ? <MatchCameraMenuContent /> : null}
            </Popover.Body>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  )
}
