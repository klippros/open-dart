import { Box, Text } from '@chakra-ui/react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

export interface MatchCameraQrPreviewProps {
  url: string | null
}

/** Square QR placeholder that fills the camera preview slot while pairing. */
export const MatchCameraQrPreview = ({ url }: MatchCameraQrPreviewProps) => {
  const [dataUrl, setDataUrl] = useState<string | null>(null)

  useEffect(() => {
    if (url === null) {
      setDataUrl(null)
      return undefined
    }

    let cancelled = false
    const render = async (): Promise<void> => {
      try {
        const next = await QRCode.toDataURL(url, {
          errorCorrectionLevel: 'M',
          margin: 1,
          width: 512,
          color: { dark: '#000000', light: '#ffffff' },
        })
        if (!cancelled) {
          setDataUrl(next)
        }
      } catch {
        if (!cancelled) {
          setDataUrl(null)
        }
      }
    }
    void render()

    return () => {
      cancelled = true
    }
  }, [url])

  return (
    <Box
      position="relative"
      w="full"
      aspectRatio="1 / 1"
      borderRadius="lg"
      overflow="hidden"
      bg="white"
      borderWidth="1px"
      borderColor="whiteAlpha.200"
      display="flex"
      alignItems="center"
      justifyContent="center"
      p={4}
    >
      {dataUrl !== null ? (
        <img
          src={dataUrl}
          alt="Camera pairing QR code"
          style={{ maxWidth: '100%', maxHeight: '100%' }}
        />
      ) : (
        <Text fontSize="sm" color="blackAlpha.600">
          Preparing link…
        </Text>
      )}
    </Box>
  )
}
