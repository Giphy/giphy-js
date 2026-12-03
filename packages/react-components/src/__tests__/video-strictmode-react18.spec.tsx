// Exercise React 18's StrictMode replay rather than the Activity suite's React 19 alias.
jest.mock('react', () => jest.requireActual(require.resolve('react/package.json').replace('package.json', 'index.js')))
jest.mock('react-dom/client', () =>
    jest.requireActual(require.resolve('react-dom/package.json').replace('package.json', 'client.js'))
)

import React, { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Video from '../components/video/video'
import type { IGif } from '@giphy/js-types'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

it('preserves muted autoplay fallback during React 18 StrictMode replay', async () => {
    expect(React.version).toMatch(/^18\./)
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    let paused = true
    jest.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => paused)
    const play = jest
        .spyOn(HTMLMediaElement.prototype, 'play')
        .mockRejectedValueOnce(new DOMException('Autoplay denied', 'NotAllowedError'))
        .mockImplementation(async () => {
            paused = false
        })
    jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {
        paused = true
    })
    const gif = {
        id: 'strict-video',
        images: {},
        video: { assets: { '720p': { url: '/clip.mp4', width: 640, height: 360 } } },
    } as IGif
    try {
        await act(async () =>
            root.render(
                <StrictMode>
                    <Video gif={gif} width={640} height={360} />
                </StrictMode>
            )
        )
        const video = container.querySelector('video')!
        expect(video.muted).toBe(true)
        expect(video.paused).toBe(false)
        expect(play).toHaveBeenCalledTimes(2)
    } finally {
        await act(async () => root.unmount())
        container.remove()
        jest.restoreAllMocks()
    }
})
