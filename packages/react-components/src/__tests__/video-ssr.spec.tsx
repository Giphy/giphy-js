/** @jest-environment node */
// SSR must use the package's React 18 runtime, which warns on useLayoutEffect.
// Activity tests map bare `react` to 19, so resolve the installed 18 entry directly.
jest.mock('react', () => jest.requireActual(require.resolve('react/package.json').replace('package.json', 'index.js')))

import React from 'react'
import { renderToString } from 'react-dom/server'
import Video from '../components/video'
import type { IGif } from '@giphy/js-types'

it('renders Video on React 18 without layout-effect SSR warnings', () => {
    expect(React.version).toMatch(/^18\./)
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const gif = {
        id: 'ssr-video',
        images: {},
        video: { assets: { '720p': { url: '/clip.mp4', width: 640, height: 360 } } },
    } as IGif
    try {
        expect(renderToString(<Video gif={gif} width={640} height={360} />)).toContain('<video')
        expect(error).not.toHaveBeenCalled()
    } finally {
        error.mockRestore()
    }
})
