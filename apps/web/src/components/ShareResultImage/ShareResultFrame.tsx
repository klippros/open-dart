import type { ReactNode } from 'react'

export const SHARE_CAPTURE_WIDTH_PX = 420

export interface ShareResultFrameProps {
  playerName: string | null
  children: ReactNode
}

/** Branded chrome for share captures (plain DOM styles so no Chakra provider is required). */
export const ShareResultFrame = ({ playerName, children }: ShareResultFrameProps) => (
  <div
    style={{
      width: SHARE_CAPTURE_WIDTH_PX,
      boxSizing: 'border-box',
      background: '#12182a',
      color: '#ffffff',
      padding: 20,
      fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        marginBottom: 16,
      }}
    >
      <img
        src={`${import.meta.env.BASE_URL}logo.png`}
        alt="Open Dart"
        style={{ height: 40, width: 'auto', display: 'block' }}
      />
      {playerName !== null && (
        <div style={{ fontWeight: 600, fontSize: 16, lineHeight: 1.3, minWidth: 0 }}>
          {playerName}
        </div>
      )}
    </div>
    <div>{children}</div>
    <div
      style={{
        marginTop: 16,
        fontSize: 14,
        lineHeight: 1.4,
        color: 'rgba(255, 255, 255, 0.85)',
        textDecoration: 'underline',
      }}
    >
      play at opendart.app
    </div>
  </div>
)
