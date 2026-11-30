import { Box } from '@chakra-ui/react'

export const SummaryCardLogo = () => (
  <Box as="span" display="block" flexShrink={0} h="40px">
    <img
      src={`${import.meta.env.BASE_URL}logo.png`}
      alt="Open Dart"
      style={{ height: '40px', width: 'auto', display: 'block' }}
    />
  </Box>
)
