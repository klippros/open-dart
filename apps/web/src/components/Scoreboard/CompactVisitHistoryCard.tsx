import { Box, Button, Flex, Popover, Portal, Text } from '@chakra-ui/react'
import { faStar } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { darkDialogContentProps } from '../darkDialogContentProps'
import { PressScaleContent } from '../PressScaleButton/PressScaleContent'
import { usePressScale } from '../PressScaleButton/usePressScale'
import { CompactVisitCardTone } from './compactVisitHistoryCards'
import type { CompactVisitCard } from './compactVisitHistoryCards'

/** Card chrome stays neutral; tone only colors the score. */
const SCORE_COLORS: Record<CompactVisitCardTone, string> = {
  [CompactVisitCardTone.White]: 'white',
  [CompactVisitCardTone.Red]: 'red.500',
  [CompactVisitCardTone.Green]: 'green.500',
  [CompactVisitCardTone.Gold]: 'yellow.400',
}

const CARD_BG = 'whiteAlpha.100'
const CARD_BORDER = 'whiteAlpha.300'
const SMALL_PRINT_COLOR = 'whiteAlpha.600'

/** Shared height so empty visit rows and cards stay aligned across panels. */
export const COMPACT_VISIT_CARD_MIN_HEIGHT = '3.5rem'
/** Floor width for short values; wider scores grow the card. */
export const COMPACT_VISIT_CARD_MIN_WIDTH = '2.75rem'

export interface CompactVisitHistoryCardProps {
  card: CompactVisitCard
}

export const CompactVisitHistoryCard = ({ card }: CompactVisitHistoryCardProps) => {
  const scoreColor = SCORE_COLORS[card.tone]
  const { scale, pressTargetProps, pointerHandlers } = usePressScale()
  const { detail } = card

  return (
    <Popover.Root positioning={{ placement: 'top', gutter: 8 }}>
      <Popover.Trigger asChild>
        <Button
          type="button"
          variant="ghost"
          flexShrink={0}
          w="auto"
          minW={COMPACT_VISIT_CARD_MIN_WIDTH}
          minH={COMPACT_VISIT_CARD_MIN_HEIGHT}
          h="auto"
          px={1.5}
          py={1.5}
          borderRadius="8px"
          borderWidth="1px"
          borderColor={CARD_BORDER}
          bg={CARD_BG}
          display="flex"
          flexDirection="column"
          alignItems="center"
          justifyContent="space-between"
          textAlign="center"
          fontWeight="normal"
          aria-label={`Visit details ${card.smallPrint} ${card.body}`}
          {...pressTargetProps}
          {...pointerHandlers}
          _hover={{ bg: CARD_BG, borderColor: CARD_BORDER }}
          _active={{ bg: CARD_BG }}
          _focusVisible={{
            outline: '2px solid',
            outlineColor: 'orange.300',
            outlineOffset: '2px',
          }}
        >
          <PressScaleContent scale={scale}>
            <Text fontSize="xs" lineHeight="1" color={SMALL_PRINT_COLOR} whiteSpace="nowrap">
              {card.smallPrint}
            </Text>
            <Text
              fontFamily="Archivo Black, sans-serif"
              fontSize="lg"
              lineHeight="1"
              color={scoreColor}
              mt={1}
              whiteSpace="nowrap"
            >
              {card.body}
            </Text>
          </PressScaleContent>
        </Button>
      </Popover.Trigger>
      <Portal>
        <Popover.Positioner>
          <Popover.Content
            bg={darkDialogContentProps.bg}
            borderWidth={darkDialogContentProps.borderWidth}
            borderColor={darkDialogContentProps.borderColor}
            color={darkDialogContentProps.color}
            borderRadius="12px"
            shadow="xl"
            minW="10rem"
            maxW="16rem"
            p={3}
            _focusVisible={{ outline: 'none' }}
          >
            <Popover.Body p={0}>
              {detail.sublabel !== undefined && (
                <Text
                  color="whiteAlpha.700"
                  fontSize="xs"
                  fontWeight="semibold"
                  textTransform="uppercase"
                  mb={1}
                >
                  {detail.sublabel}
                </Text>
              )}
              <Text color="white" fontWeight="bold" fontSize="lg" lineHeight="1.2">
                {detail.headline}
              </Text>
              {detail.detail !== undefined && (
                <Text mt={1} color="whiteAlpha.700" fontSize="sm" lineHeight="short">
                  {detail.detail}
                </Text>
              )}
              {detail.dartLine !== undefined && (
                <Flex mt={1} gap={2} align="center">
                  <Text color="whiteAlpha.700" fontSize="sm" lineHeight="short">
                    {detail.dartLine}
                  </Text>
                  {detail.showStar === true && (
                    <Box
                      as="span"
                      color="yellow.300"
                      fontSize="sm"
                      aria-label="Shanghai"
                      lineHeight="1"
                    >
                      <FontAwesomeIcon
                        icon={faStar}
                        aria-hidden
                        style={{ height: '0.85em', width: '0.85em' }}
                      />
                    </Box>
                  )}
                </Flex>
              )}
            </Popover.Body>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  )
}
