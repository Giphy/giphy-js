import { Activity } from './activity'
import React, { act, StrictMode, Suspense, useLayoutEffect, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import Video from '../components/video/video'
import * as playback from '../components/video/play-video'
import type { IGif } from '@giphy/js-types'
const gif = {
    id: 'activity-video',
    images: {},
    video: { assets: { '720p': { url: '/activity.mp4', width: 640, height: 360 } } },
} as IGif
;(globalThis as { React?: typeof React }).React = React
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('SDK Video retained playback', () => {
    let container: HTMLDivElement
    let root: Root
    let paused: boolean
    let play: jest.SpyInstance<ReturnType<HTMLMediaElement['play']>, []>
    let pause: jest.SpyInstance<void, []>

    beforeEach(() => {
        container = document.createElement('div')
        document.body.appendChild(container)
        root = createRoot(container)
        paused = true
        jest.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => paused)
        play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {
            paused = false
        })
        pause = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function(this: HTMLMediaElement) {
            paused = true
            this.dispatchEvent(new Event('pause'))
        })
    })

    afterEach(async () => {
        await act(async () => root.unmount())
        container.remove()
        jest.restoreAllMocks()
    })

    const render = (mode: 'visible' | 'hidden') =>
        act(async () =>
            root.render(
                <Activity mode={mode}>
                    <Video gif={gif} width={640} height={360} />
                </Activity>
            )
        )

    it('pauses retained video while hidden and resumes playback on reveal', async () => {
        await render('visible')
        const video = container.querySelector('video')!
        expect(video).not.toBeNull()
        expect(video.paused).toBe(false)
        video.currentTime = 12
        expect(play).toHaveBeenCalledTimes(1)
        await render('hidden')
        expect(video.isConnected).toBe(true)
        expect(video.paused).toBe(true)
        expect(pause).toHaveBeenCalledTimes(1)
        await render('visible')
        expect(container.querySelector('video')).toBe(video)
        expect(video.currentTime).toBe(12)
        expect(play).toHaveBeenCalledTimes(2)
        expect(video.paused).toBe(false)
    })

    it('keeps a user-paused video paused across Activity reveals', async () => {
        await render('visible')
        const video = container.querySelector('video')!
        video.currentTime = 12
        video.pause()
        for (let i = 0; i < 2; i++) {
            await render('hidden')
            await render('visible')
            expect(container.querySelector('video')).toBe(video)
            expect(video.currentTime).toBe(12)
            expect(video.paused).toBe(true)
        }
        expect(play).toHaveBeenCalledTimes(1)
    })

    it('registers playback handlers before initial autoplay and retains first-play tracking', async () => {
        play.mockImplementation(async function(this: HTMLMediaElement) {
            paused = false
            this.dispatchEvent(new Event('play'))
        })
        const onFirstPlay = jest.fn()
        const onStateChange = jest.fn()
        const renderTracked = (mode: 'visible' | 'hidden') =>
            act(async () => {
                root.render(
                    <Activity mode={mode}>
                        <Video
                            gif={gif}
                            width={640}
                            height={360}
                            onFirstPlay={onFirstPlay}
                            onStateChange={onStateChange}
                        />
                    </Activity>
                )
            })
        await renderTracked('visible')
        expect(onFirstPlay).toHaveBeenCalledTimes(1)
        expect(onStateChange).toHaveBeenCalledWith('playing')
        await renderTracked('hidden')
        await renderTracked('visible')
        expect(onFirstPlay).toHaveBeenCalledTimes(1)
        expect(play).toHaveBeenCalledTimes(2)
    })

    it('uses the muted autoplay fallback when resuming a previously playing video', async () => {
        await render('visible')
        const video = container.querySelector('video')!
        await render('hidden')
        play.mockRejectedValueOnce(new DOMException('Autoplay denied', 'NotAllowedError'))
        await render('visible')
        expect(play).toHaveBeenCalledTimes(3)
        expect(video.muted).toBe(true)
        expect(video.paused).toBe(false)
    })

    it('retains muted autoplay fallback through StrictMode setup replay', async () => {
        play.mockRejectedValueOnce(new DOMException('Autoplay denied', 'NotAllowedError'))
        await act(async () =>
            root.render(
                <StrictMode>
                    <Video gif={gif} width={640} height={360} />
                </StrictMode>
            )
        )
        expect(container.querySelector('video')!.muted).toBe(true)
        expect(container.querySelector('video')!.paused).toBe(false)
        expect(play).toHaveBeenCalledTimes(2)
    })

    it('cancels queued autoplay when removed during the same layout phase', async () => {
        const RemoveOnMount = () => {
            const [visible, setVisible] = useState(true)
            useLayoutEffect(() => {
                setVisible(false)
            }, [])
            return visible ? <Video gif={gif} width={640} height={360} /> : null
        }
        await act(async () => root.render(<RemoveOnMount />))
        expect(container.querySelector('video')).toBeNull()
        expect(pause).toHaveBeenCalledTimes(1)
        expect(play).not.toHaveBeenCalled()
    })

    it.each(['Activity', 'Suspense'])(
        'preserves user volume and initializes once across %s reveals',
        async (boundary) => {
            const setVideoEl = jest.fn()
            const suspended = new Promise<void>(() => {})
            const Suspend = ({ hidden }: { hidden: boolean }) => {
                if (hidden) throw suspended
                return null
            }
            const renderVolume = (mode: 'visible' | 'hidden') =>
                act(async () => {
                    const video = <Video gif={gif} width={640} height={360} volume={0.7} setVideoEl={setVideoEl} />
                    root.render(
                        boundary === 'Activity' ? (
                            <Activity mode={mode}>{video}</Activity>
                        ) : (
                            <Suspense fallback={<div>loading</div>}>
                                {video}
                                <Suspend hidden={mode === 'hidden'} />
                            </Suspense>
                        )
                    )
                })
            await renderVolume('visible')
            const video = container.querySelector('video')!
            expect(video.volume).toBe(0.7)
            video.volume = 0.2
            for (let i = 0; i < 2; i++) {
                await renderVolume('hidden')
                await renderVolume('visible')
                expect(container.querySelector('video')).toBe(video)
                expect(video.volume).toBe(0.2)
            }
            expect(setVideoEl).toHaveBeenCalledTimes(1)
            expect(setVideoEl).toHaveBeenCalledWith(video)
        }
    )

    it('does not retry a pending autoplay rejection after hiding', async () => {
        let rejectFetch!: (reason: unknown) => void
        play.mockImplementationOnce(() => new Promise<void>((_resolve, reject) => (rejectFetch = reject)))
        await render('visible')
        const invalidate = jest.spyOn(playback, 'invalidatePlayRequest')
        await render('hidden')
        await act(async () => rejectFetch(new DOMException('Autoplay denied', 'NotAllowedError')))
        expect(play).toHaveBeenCalledTimes(1)
        expect(container.querySelector('video')!.muted).toBe(false)
        expect(pause).toHaveBeenCalledTimes(1)
        expect(invalidate).toHaveBeenCalledWith(container.querySelector('video'))
        expect(invalidate.mock.invocationCallOrder[0]).toBeLessThan(pause.mock.invocationCallOrder[0])
        // This request never started playback, so reveal must not start another one.
        await render('visible')
        expect(play).toHaveBeenCalledTimes(1)
        expect(container.querySelector('video')!.muted).toBe(false)
    })

    it('pauses a playing video when its view unmounts', async () => {
        await render('visible')
        const video = container.querySelector('video')!
        await act(async () => root.render(null))
        expect(video.paused).toBe(true)
        expect(pause).toHaveBeenCalledTimes(1)
    })

    it.each([false, true])('preserves playback after Suspense reveal (user paused: %s)', async (userPaused) => {
        const suspended = new Promise<void>(() => {})
        const Suspend = ({ hidden }: { hidden: boolean }) => {
            if (hidden) throw suspended
            return null
        }
        const renderSuspense = (hidden: boolean) =>
            act(async () => {
                root.render(
                    <Suspense fallback={<div>loading</div>}>
                        <Video gif={gif} width={640} height={360} />
                        <Suspend hidden={hidden} />
                    </Suspense>
                )
            })
        await renderSuspense(false)
        const video = container.querySelector('video')!
        video.currentTime = 12
        expect(video.paused).toBe(false)
        if (userPaused) video.pause()
        for (let i = 0; i < 2; i++) {
            await renderSuspense(true)
            expect(video.isConnected).toBe(true)
            expect(video.paused).toBe(true)
            await renderSuspense(false)
            expect(container.querySelector('video')).toBe(video)
            expect(video.currentTime).toBe(12)
            expect(video.paused).toBe(userPaused)
        }
        expect(play).toHaveBeenCalledTimes(userPaused ? 1 : 3)
    })

    it('retains first-play and quartile tracking across repeated reveals', async () => {
        const onFirstPlay = jest.fn()
        const onQuartile = jest.fn()
        const onLoop = jest.fn()
        const renderTracked = (mode: 'visible' | 'hidden', currentGif = gif) =>
            act(async () => {
                root.render(
                    <Activity mode={mode}>
                        <Video
                            gif={currentGif}
                            width={640}
                            height={360}
                            onFirstPlay={onFirstPlay}
                            onQuartile={onQuartile}
                            onLoop={onLoop}
                        />
                    </Activity>
                )
            })
        await renderTracked('visible')
        const video = container.querySelector('video')!
        Object.defineProperty(video, 'duration', { configurable: true, value: 100 })
        await act(async () => {
            video.dispatchEvent(new Event('play'))
            video.currentTime = 30
            video.dispatchEvent(new Event('timeupdate'))
        })
        for (let i = 0; i < 2; i++) {
            await renderTracked('hidden')
            await renderTracked('visible')
            await act(async () => {
                video.dispatchEvent(new Event('play'))
                video.dispatchEvent(new Event('timeupdate'))
            })
        }
        expect(onFirstPlay).toHaveBeenCalledTimes(1)
        expect(onQuartile.mock.calls).toEqual([[0.25]])
        await act(async () => video.dispatchEvent(new Event('ended')))
        expect(onLoop).toHaveBeenLastCalledWith(1)
        await renderTracked('hidden')
        await renderTracked('visible')
        await act(async () => video.dispatchEvent(new Event('ended')))
        expect(onLoop).toHaveBeenLastCalledWith(2)
        // An actual GIF change still starts a new tracking session.
        await renderTracked('visible', { ...gif, id: 'next-tracked-video' })
        await act(async () => {
            video.dispatchEvent(new Event('play'))
            video.dispatchEvent(new Event('timeupdate'))
        })
        expect(onFirstPlay).toHaveBeenCalledTimes(2)
        expect(onQuartile.mock.calls).toEqual([[0.25], [0.25]])
    })

    it('does not pause a visible video when its GIF changes', async () => {
        await render('visible')
        const video = container.querySelector('video')!
        const nextGif = {
            ...gif,
            id: 'next-video',
            video: { assets: { '720p': { url: '/next.mp4', width: 640, height: 360 } } },
        } as IGif
        await act(async () =>
            root.render(
                <Activity mode="visible">
                    <Video gif={nextGif} width={640} height={360} />
                </Activity>
            )
        )
        expect(container.querySelector('video')).toBe(video)
        expect(video.getAttribute('src')).toBe('/next.mp4')
        expect(pause).not.toHaveBeenCalled()
        expect(video.paused).toBe(false)
    })

    it('does not pause when resizing selects a different rendition', async () => {
        const responsiveGif = {
            ...gif,
            video: {
                assets: {
                    '360p': { url: '/activity-video-small.mp4', width: 320, height: 180 },
                    '720p': { url: '/activity-video-large.mp4', width: 640, height: 360 },
                },
            },
        } as IGif
        await act(async () => root.render(<Video gif={responsiveGif} width={640} height={360} />))
        const video = container.querySelector('video')!
        expect(video.getAttribute('src')).toBe('/activity-video-large.mp4')
        video.currentTime = 12
        await act(async () => root.render(<Video gif={responsiveGif} width={320} height={180} />))
        expect(container.querySelector('video')).toBe(video)
        expect(video.getAttribute('src')).toBe('/activity-video-small.mp4')
        expect(video.currentTime).toBe(12)
        expect(pause).not.toHaveBeenCalled()
        expect(video.paused).toBe(false)
    })

    it('invalidates pending autoplay before unmount cleanup', async () => {
        let rejectFetch!: (reason: unknown) => void
        play.mockImplementationOnce(() => new Promise<void>((_resolve, reject) => (rejectFetch = reject)))
        await render('visible')
        const video = container.querySelector('video')!
        await act(async () => root.render(null))
        expect(pause).toHaveBeenCalledTimes(1)
        await act(async () => rejectFetch(new DOMException('Autoplay denied', 'NotAllowedError')))
        expect(play).toHaveBeenCalledTimes(1)
        expect(video.muted).toBe(false)
    })
})
