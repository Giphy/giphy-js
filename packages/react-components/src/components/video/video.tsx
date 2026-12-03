import { pingback } from '@giphy/js-analytics'
import { IGif, IImage } from '@giphy/js-types'
import { getBestVideo, getGifHeight } from '@giphy/js-util'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import useIsomorphicLayoutEffect from 'react-use/lib/useIsomorphicLayoutEffect'
import { invalidatePlayRequest, playVideo } from './play-video'
import { getErrorMessage, QuartileEvent, shouldFireQuartile } from './util'

const quartileEvents: QuartileEvent[] = [0.25, 0.5, 0.75]
export type MEDIA_STATE = 'playing' | 'paused'
const videoClassName = 'giphy-video'
const Network = {
    // The element has not yet been initialized. All attributes are in their initial states.
    EMPTY: 0,
    // The element's resource selection algorithm is active and has selected a resource, but it is not actually using the network at this time.
    IDLE: 1,
    // The user agent is actively trying to download data.
    LOADING: 2,
    // The element's resource selection algorithm is active, but it has not yet found a resource to use.
    NO_SOURCE: 3,
}

type IVideo = NonNullable<IGif['video']>

type Props = {
    onStateChange?: (state: MEDIA_STATE) => void
    onPlaying?: React.ReactEventHandler<HTMLVideoElement>
    onLoadedData?: React.ReactEventHandler<HTMLVideoElement>
    onLoadedMetadata?: React.ReactEventHandler<HTMLVideoElement>
    onTimeUpdate?: (playhead: number) => void
    onError?: (error: number) => void
    onCanPlay?: () => void
    onFirstPlay?: (msTillPlay: number) => void
    onEnded?: () => void
    onWaiting?: (count: number) => void
    onLoop?: (count: number) => void
    onEndFullscreen?: () => void
    setVideoEl?: (el: HTMLVideoElement) => void
    onQuartile?: (quartile: QuartileEvent) => void
    onMuted?: (isMuted: boolean) => void
    muted?: boolean
    ccEnabled?: boolean
    ccLanguage?: keyof NonNullable<IVideo['captions']>
    loop?: boolean
    gif: IGif
    width: number
    percentWidth?: string
    height?: number
    volume?: number
    className?: string
    isInPlayer?: boolean
}
const Video = ({
    muted,
    ccEnabled = false,
    ccLanguage = 'en',
    loop = true,
    onStateChange,
    onPlaying,
    onLoadedData,
    onLoadedMetadata,
    onTimeUpdate,
    onCanPlay,
    onFirstPlay,
    onWaiting,
    onMuted,
    onError,
    onEnded,
    onLoop,
    onQuartile,
    onEndFullscreen,
    setVideoEl,
    gif,
    width,
    percentWidth,
    height: height_,
    volume = 0.7,
    className = videoClassName,
    isInPlayer,
}: Props) => {
    const height = height_ || getGifHeight(gif, width)
    let percentHeight: string | undefined
    if (percentWidth) {
        const ratio = Math.round((height / width) * 100)
        percentHeight = `${ratio}%`
    }
    // state
    const [media, setMedia] = useState(getBestVideo(gif.video, width, height))
    const seek = useRef(0)

    if (!media) {
        // Not all gif requests have video content
        // use { type: 'videos' } for search or trending endpoints
        console.warn(`GiphyJS No video content for id: ${gif.id}`)
    }

    const mountTime = useRef(Date.now())
    const hasPlayingFired = useRef(false)
    const loopNumber = useRef<number>(1)
    const waitingCount = useRef<number>(0)
    const quartilesFired = useRef<Set<number>>(new Set())
    const trackedGifId = useRef<IGif['id']>(gif.id)

    // reset the above when the gif.id changes
    useEffect(() => {
        // Activity reconnects effects for the same GIF; retain its tracking session.
        if (trackedGifId.current === gif.id) return
        trackedGifId.current = gif.id
        mountTime.current = Date.now()
        hasPlayingFired.current = false
        loopNumber.current = 1
        waitingCount.current = 0
        quartilesFired.current = new Set()
    }, [gif.id])

    const videoEl = useRef<HTMLVideoElement | null>(null)
    const shouldPlayOnConnect = useRef(true)
    const initializedVideo = useRef<HTMLVideoElement | null>(null)

    // Source changes cancel stale policy retries without pausing visible playback.
    useEffect(() => {
        const el = videoEl.current
        return () => {
            if (el) invalidatePlayRequest(el)
        }
    }, [gif.id, media?.url])

    useEffect(() => {
        // when the width and height change, check if there's a new url
        const newMedia = getBestVideo(gif.video, width, height) as IImage
        if (videoEl.current && media?.url && newMedia.url !== media.url) {
            // we may have changed gifs, we don't want to seek then
            if (media.url.indexOf(String(gif.id)) !== -1) {
                // when the media changes set the current seek time
                seek.current = videoEl.current.currentTime
            }
            // triggers re-render with above seek time
            setMedia(newMedia)
        }
    }, [width, height_, gif.video, height, media?.url, gif.id])

    useEffect(() => {
        if (videoEl.current && media?.url && seek.current) {
            videoEl.current.currentTime = seek.current
            seek.current = 0
        }
    }, [media?.url, seek])

    const _onError = useCallback(() => {
        const el = videoEl.current
        const code = el?.error?.code
        if (code && el?.src) {
            const message = getErrorMessage(code, el?.src)
            console.error(message)
            onError?.(code)
        }
    }, [onError])
    const _onPlay = useCallback(() => {
        onStateChange?.('playing')
        if (!hasPlayingFired.current) {
            hasPlayingFired.current = true
            if (gif.analytics_response_payload) {
                pingback({ actionType: 'START', analyticsResponsePayload: gif.analytics_response_payload })
            }
            onFirstPlay?.(Date.now() - mountTime.current)
        }
    }, [onFirstPlay, onStateChange, gif])
    const _onPaused = useCallback(() => onStateChange?.('paused'), [onStateChange])
    const _onTimeUpdate = useCallback(() => {
        const el = videoEl.current
        if (el) {
            const playhead = el.currentTime
            quartileEvents.some((q: QuartileEvent) => {
                if (shouldFireQuartile(q, playhead, el.duration, quartilesFired.current, loopNumber.current)) {
                    onQuartile?.(q)
                    return true
                }
                return false
            })
            onTimeUpdate?.(playhead || 0)
        }
    }, [onQuartile, onTimeUpdate])
    const _onCanPlay = useCallback(() => onCanPlay?.(), [onCanPlay])
    const _onWaiting = useCallback(() => {
        const el = videoEl.current
        // we get a waiting event after a loop, so ignore the first one while the play head is 0
        if (el?.currentTime !== 0 && el?.networkState !== Network.IDLE) {
            onWaiting?.(++waitingCount.current)
        }
    }, [onWaiting])
    const _onEnded = useCallback(() => {
        if (loop && videoEl.current) {
            playVideo(videoEl.current)
        }
        onLoop?.(loopNumber.current)
        loopNumber.current = loopNumber.current + 1
        // helps prevent two ended events when changing media
        if (!hasPlayingFired.current) {
            return
        }
        onEnded?.()
    }, [onEnded, loop, onLoop])
    const _onEndFullscreen = useCallback(() => onEndFullscreen?.(), [onEndFullscreen])
    useIsomorphicLayoutEffect(() => {
        const el = videoEl.current
        if (!el) return
        const shouldStart = shouldPlayOnConnect.current
        let connected = true
        let playRequested = false
        if (shouldStart) {
            // StrictMode can clean up and replay setup before this connection starts.
            Promise.resolve().then(() => {
                if (!connected) return
                playRequested = true
                const firstConnection = initializedVideo.current !== el
                if (firstConnection) {
                    initializedVideo.current = el
                    if (!isNaN(volume)) el.volume = volume
                }
                if (!hasPlayingFired.current) mountTime.current = Date.now()
                playVideo(el, { retryMuted: true, onMuted })
                if (firstConnection) setVideoEl?.(el)
            })
        }
        return () => {
            connected = false
            // A cancelled queued start is still owed its first playback attempt.
            if (playRequested || !shouldStart) shouldPlayOnConnect.current = !el.paused
            invalidatePlayRequest(el)
            el.pause()
        }
        // Autoplay initially, then preserve playback intent across any reconnection.
        // Prop changes must not pause playback.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        const el = videoEl.current
        if (el) {
            el.addEventListener('webkitendfullscreen', _onEndFullscreen) // this is needed for iOS
        }
        return () => {
            if (el) {
                el.removeEventListener('webkitendfullscreen', _onEndFullscreen)
            }
        }
    }, [_onEndFullscreen])
    const captionSrc = gif.video?.captions?.[ccLanguage]?.vtt
    return media?.url ? (
        <video
            crossOrigin="anonymous"
            draggable={true}
            className={className}
            width={isInPlayer ? '100%' : percentWidth || width}
            height={isInPlayer ? '100%' : percentHeight || height}
            muted={muted}
            autoPlay
            playsInline
            ref={videoEl}
            src={media?.url}
            onPlay={_onPlay}
            onPause={_onPaused}
            onError={_onError}
            onTimeUpdate={_onTimeUpdate}
            onCanPlay={_onCanPlay}
            onEnded={_onEnded}
            onWaiting={_onWaiting}
            data-giphy-id={gif.id}
            onPlaying={onPlaying}
            onLoadedData={onLoadedData}
            onLoadedMetadata={onLoadedMetadata}
        >
            {ccEnabled && captionSrc && (
                <track label="English" kind="subtitles" srcLang={ccLanguage} src={captionSrc} default />
            )}
        </video>
    ) : null
}

Video.className = videoClassName

export default Video
