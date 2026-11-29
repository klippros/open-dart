import { Box, Button, Heading, HStack, Link, Stack, Text, Textarea } from '@chakra-ui/react'
import { useMemo, useState } from 'react'
import {
  buildSupportMailtoHref,
  formatSupportErrorReport,
} from '../../lib/errors/formatSupportErrorReport'
import { SUPPORT_EMAIL } from '../../lib/errors/supportContact'
import { ContentContainer } from '../ContentContainer'

export interface AppErrorFallbackProps {
  error: unknown
  onReset?: () => void
}

export const AppErrorFallback = ({ error, onReset }: AppErrorFallbackProps) => {
  const report = useMemo(() => formatSupportErrorReport({ error }), [error])
  const mailtoHref = useMemo(() => buildSupportMailtoHref(report), [report])
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(report)
        setCopied(true)
      } catch {
        setCopied(false)
      }
    })()
  }

  return (
    <ContentContainer>
      <Box py={{ base: 8, md: 12 }} maxW="720px" w="full" mx="auto">
        <Stack gap={5}>
          <Heading as="h1" size="2xl" color="white" fontFamily="Archivo Black, sans-serif">
            Something went wrong
          </Heading>
          <Text color="whiteAlpha.800">
            An unexpected error stopped this page. Please email the details below to{' '}
            <Link
              href={mailtoHref}
              color="whiteAlpha.900"
              textDecoration="underline"
              textUnderlineOffset="2px"
              _hover={{ color: 'white' }}
            >
              {SUPPORT_EMAIL}
            </Link>{' '}
            so we can fix it.
          </Text>
          <Textarea
            value={report}
            readOnly
            rows={12}
            fontFamily="mono"
            fontSize="sm"
            color="whiteAlpha.900"
            bg="blackAlpha.500"
            borderColor="whiteAlpha.300"
            _focusVisible={{ borderColor: 'whiteAlpha.500', outline: 'none' }}
          />
          <HStack gap={3} flexWrap="wrap">
            <Button variant="cta" onClick={handleCopy}>
              {copied ? 'Copied' : 'Copy error details'}
            </Button>
            <Button
              variant="emphasis"
              onClick={() => {
                if (onReset !== undefined) {
                  onReset()
                  return
                }
                window.location.assign('/')
              }}
            >
              Go home
            </Button>
          </HStack>
        </Stack>
      </Box>
    </ContentContainer>
  )
}
