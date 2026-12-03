// Control task boundaries without act(), which eagerly flushes passive effects.
jest.mock(require.resolve('scheduler', { paths: [require.resolve('react-dom-activity-test/client')] }), () =>
    jest.requireActual(
        require.resolve('scheduler/unstable_mock', { paths: [require.resolve('react-dom-activity-test/client')] })
    )
)

import React, { createRef, startTransition, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity } from './activity'
import Grid from '../components/grid'
import type { GifsResult } from '@giphy/js-fetch-api'
import type { IGif } from '@giphy/js-types'
import fixture from '../../stories/mock-data/gif.json'

const scheduler = jest.requireActual(
    require.resolve('scheduler/unstable_mock', {
        paths: [require.resolve('react-dom-activity-test/client')],
    })
) as { unstable_flushAllWithoutAsserting: () => void; unstable_flushUntilNextPaint: () => void }

describe('Grid transition reveal task ordering', () => {
    it.each(['success', 'error'])('delivers hidden %s only after parent passive effects reconnect', async (outcome) => {
        jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
        const flags = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
        const previous = flags.IS_REACT_ACT_ENVIRONMENT
        flags.IS_REACT_ACT_ENVIRONMENT = false
        const container = document.createElement('div')
        document.body.append(container)
        const root = createRoot(container)
        try {
            let resolveFetch!: (value: GifsResult) => void
            let rejectFetch!: (error: Error) => void
            const fetchGifs = jest.fn(
                () =>
                    new Promise<GifsResult>((resolve, reject) => {
                        resolveFetch = resolve
                        rejectFetch = reject
                    })
            )
            const ref = createRef<Grid>()
            const delivered = jest.fn()
            let parentConnected = false
            const Contents = () => {
                const connected = useRef(false)
                useEffect(() => {
                    connected.current = parentConnected = true
                    return () => {
                        connected.current = parentConnected = false
                    }
                }, [])
                return (
                    <Grid
                        ref={ref}
                        width={400}
                        columns={2}
                        fetchGifs={fetchGifs}
                        onGifsFetched={() => delivered(connected.current)}
                        onGifsFetchError={() => delivered(connected.current)}
                    />
                )
            }
            const render = (mode: 'visible' | 'hidden') =>
                startTransition(() =>
                    root.render(
                        <Activity mode={mode}>
                            <Contents />
                        </Activity>
                    )
                )
            const flushAll = async () => {
                await Promise.resolve()
                scheduler.unstable_flushAllWithoutAsserting()
                await Promise.resolve()
            }
            render('visible')
            await flushAll()
            expect(parentConnected).toBe(true)
            const grid = ref.current!
            grid.onLoaderVisible(true)
            await flushAll()
            await jest.advanceTimersByTimeAsync(300)
            await flushAll()
            expect(fetchGifs).toHaveBeenCalledTimes(1)
            render('hidden')
            await flushAll()
            expect(parentConnected).toBe(false)
            if (outcome === 'success') {
                resolveFetch({
                    data: [fixture.data as unknown as IGif],
                    pagination: { count: 1, offset: 0, total_count: 1 },
                } as GifsResult)
            } else rejectFetch(new Error('hidden failure'))
            await flushAll()
            expect(delivered).not.toHaveBeenCalled()
            render('visible')
            await Promise.resolve()
            scheduler.unstable_flushUntilNextPaint()
            // Layout lifecycles reconnected, but passive effects are still pending.
            expect(ref.current).toBe(grid)
            expect(parentConnected).toBe(false)
            await Promise.resolve()
            await Promise.resolve()
            expect(delivered).not.toHaveBeenCalled()
            await flushAll()
            expect(parentConnected).toBe(true)
            expect(delivered.mock.calls).toEqual([[true]])
        } finally {
            root.unmount()
            scheduler.unstable_flushAllWithoutAsserting()
            container.remove()
            flags.IS_REACT_ACT_ENVIRONMENT = previous
            jest.useRealTimers()
        }
    })
})
