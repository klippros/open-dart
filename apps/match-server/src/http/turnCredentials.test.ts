import { describe, expect, it } from 'vitest'
import { parseTurnIceServersResponse } from './turnCredentials'

describe('parseTurnIceServersResponse', () => {
  it('parses the Cloudflare generate-ice-servers array shape', () => {
    expect(
      parseTurnIceServersResponse({
        iceServers: [
          { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:443'] },
          {
            urls: [
              'turn:turn.cloudflare.com:3478?transport=udp',
              'turns:turn.cloudflare.com:443?transport=tcp',
            ],
            username: 'user',
            credential: 'pass',
          },
        ],
      }),
    ).toEqual([
      { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:443'] },
      {
        urls: [
          'turn:turn.cloudflare.com:3478?transport=udp',
          'turns:turn.cloudflare.com:443?transport=tcp',
        ],
        username: 'user',
        credential: 'pass',
      },
    ])
  })

  it('parses the legacy generate single-object shape', () => {
    expect(
      parseTurnIceServersResponse({
        iceServers: {
          urls: 'turn:turn.cloudflare.com:3478',
          username: 'user',
          credential: 'pass',
        },
      }),
    ).toEqual([
      {
        urls: 'turn:turn.cloudflare.com:3478',
        username: 'user',
        credential: 'pass',
      },
    ])
  })

  it('drops malformed entries', () => {
    expect(
      parseTurnIceServersResponse({
        iceServers: [{ urls: 12 }, { urls: ['turn:ok'], username: 1 }, { urls: ['turn:ok'] }],
      }),
    ).toEqual([{ urls: ['turn:ok'] }])
  })
})
