import { Activity } from './activity'
import React, { act, createRef, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import SDKGrid from '../components/grid'
import type { GifsResult } from '@giphy/js-fetch-api'
import type { IGif } from '@giphy/js-types'

import fixture from '../../stories/mock-data/gif.json'
;(globalThis as { React?: typeof React }).React = React
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('SDK Grid with native Activity preservation', () => {
    let root: Root
    let container: HTMLDivElement
    const initial = { ...fixture.data, id: 'initial' } as unknown as IGif
    const next = { ...fixture.data, id: 'next' } as unknown as IGif
    const result = {
        data: [next],
        pagination: { count: 1, offset: 1, total_count: 2 },
        meta: { status: 200, msg: 'OK', response_id: 'activity-test' },
    } as GifsResult

    beforeEach(() => {
        jest.useFakeTimers()
        container = document.createElement('div')
        document.body.append(container)
        root = createRoot(container)
    })
    afterEach(async () => {
        await act(async () => root.unmount())
        container.remove()
        jest.useRealTimers()
        jest.restoreAllMocks()
    })

    it('also resumes a retained Grid when Suspense reconnects only layout lifecycles', async () => {
        let resolveFetch!: (value: GifsResult) => void
        const fetchGifs = jest.fn(
            () =>
                new Promise<GifsResult>((resolve) => {
                    resolveFetch = resolve
                })
        )
        const suspended = new Promise<void>(() => {})
        const Suspend = ({ hidden }: { hidden: boolean }) => {
            if (hidden) throw suspended
            return null
        }
        const onFetched = jest.fn()
        const ref = createRef<SDKGrid>()
        const render = (hidden: boolean) =>
            act(async () => {
                root.render(
                    <Suspense fallback={<div>loading</div>}>
                        <SDKGrid ref={ref} width={400} columns={2} fetchGifs={fetchGifs} onGifsFetched={onFetched} />
                        <Suspend hidden={hidden} />
                    </Suspense>
                )
            })
        await render(false)
        const grid = ref.current!
        await act(async () => grid.onLoaderVisible(true))
        await act(async () => jest.advanceTimersByTimeAsync(300))
        await render(true)
        expect(grid.unmounted).toBe(true)
        await act(async () => resolveFetch(result))
        expect(onFetched).not.toHaveBeenCalled()
        await render(false)
        expect(ref.current).toBe(grid)
        expect(onFetched).toHaveBeenCalledTimes(1)
        expect(grid.state.isFetching).toBe(false)
    })

    it('reconnects the real loader observer and removes the loader after hidden completion', async () => {
        const callbacks: IntersectionObserverCallback[] = []
        const disconnect = jest.fn()
        jest.spyOn(window, 'IntersectionObserver').mockImplementation((callback) => {
            callbacks.push(callback)
            return { observe: jest.fn(), disconnect } as unknown as IntersectionObserver
        })
        let resolveFetch!: (value: GifsResult) => void
        const fetchGifs = jest.fn(
            () =>
                new Promise<GifsResult>((resolve) => {
                    resolveFetch = resolve
                })
        )
        const ref = createRef<SDKGrid>()
        const render = (mode: 'visible' | 'hidden') =>
            act(async () => {
                root.render(
                    <Activity mode={mode}>
                        <SDKGrid ref={ref} width={400} columns={2} fetchGifs={fetchGifs} />
                    </Activity>
                )
            })
        await render('visible')
        const grid = ref.current!
        expect(container.querySelector('.loader')).not.toBeNull()
        await act(async () =>
            callbacks[0]([{ isIntersecting: true }] as IntersectionObserverEntry[], {} as IntersectionObserver)
        )
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(fetchGifs).toHaveBeenCalledTimes(1)
        await render('hidden')
        expect(disconnect).toHaveBeenCalledTimes(1)
        await act(async () =>
            resolveFetch({ ...result, data: [], pagination: { count: 0, offset: 0, total_count: 0 } })
        )
        await render('visible')
        expect(ref.current).toBe(grid)
        expect(callbacks).toHaveLength(2)
        expect(container.querySelector('.loader')).toBeNull()
        expect(grid.state.isFetching).toBe(false)
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(fetchGifs).toHaveBeenCalledTimes(1)
    })

    it('keeps the SDK instance, loaded GIFs and completed paginator when hidden and shown', async () => {
        const fetch = jest.fn().mockResolvedValue(result)
        const ref = createRef<SDKGrid>()
        const render = (mode: 'visible' | 'hidden') =>
            act(async () => {
                root.render(
                    <Activity mode={mode}>
                        <SDKGrid ref={ref} initialGifs={[initial]} fetchGifs={fetch} width={400} columns={2} />
                    </Activity>
                )
            })
        await render('visible')
        const grid = ref.current!
        await act(async () => grid.onLoaderVisible(true))
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(grid.state.gifs.map((gif) => gif.id)).toEqual(['initial', 'next'])
        await render('hidden')
        await render('visible')
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(ref.current).toBe(grid)
        expect(grid.state.gifs.map((gif) => gif.id)).toEqual(['initial', 'next'])
        expect(fetch).toHaveBeenCalledWith(1)
        expect(fetch).toHaveBeenCalledTimes(1)
        expect(grid.state.isDoneFetching).toBe(true)
        expect(grid.state.isFetching).toBe(false)
    })

    it('reuses a pending request when revealed before it completes', async () => {
        let resolveFetch!: (value: GifsResult) => void
        const fetchGifs = jest.fn(
            () =>
                new Promise<GifsResult>((resolve) => {
                    resolveFetch = resolve
                })
        )
        const onFetched = jest.fn()
        const ref = createRef<SDKGrid>()
        const render = (mode: 'visible' | 'hidden') =>
            act(async () => {
                root.render(
                    <Activity mode={mode}>
                        <SDKGrid
                            ref={ref}
                            initialGifs={[initial]}
                            fetchGifs={fetchGifs}
                            onGifsFetched={onFetched}
                            width={400}
                            columns={2}
                        />
                    </Activity>
                )
            })
        await render('visible')
        const grid = ref.current!
        await act(async () => grid.onLoaderVisible(true))
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(fetchGifs.mock.calls).toEqual([[1]])

        await render('hidden')
        await act(async () => jest.advanceTimersByTimeAsync(300))
        await render('visible')
        await act(async () => grid.onLoaderVisible(true))
        await act(async () => jest.advanceTimersByTimeAsync(600))
        expect(ref.current).toBe(grid)
        expect(grid.state.isFetching).toBe(true)
        expect(fetchGifs.mock.calls).toEqual([[1]])
        expect(onFetched).not.toHaveBeenCalled()

        await act(async () => resolveFetch(result))
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(grid.state.gifs).toEqual([initial, next])
        expect(grid.state.isFetching).toBe(false)
        expect(fetchGifs.mock.calls).toEqual([[1]])
        expect(onFetched).toHaveBeenCalledTimes(1)
        expect(onFetched).toHaveBeenCalledWith([initial, next])
    })

    it('settles a fetch that completes while hidden and resumes pagination on return', async () => {
        let resolveFetch!: (result: GifsResult) => void
        const fetch = jest.fn(() => new Promise<GifsResult>((resolve) => (resolveFetch = resolve)))
        const ref = createRef<SDKGrid>()
        const onFetched = jest.fn()
        const onReconnected = jest.fn()
        const Contents = () => {
            const [gifs, setGifs] = useState([initial])
            const connected = useRef(false)
            useEffect(() => {
                connected.current = true
                return () => {
                    connected.current = false
                }
            }, [])
            return (
                <SDKGrid
                    ref={ref}
                    initialGifs={[initial]}
                    externalGifs={gifs}
                    onGifsFetched={(next) => {
                        onReconnected(connected.current)
                        onFetched(next)
                        setGifs(next)
                    }}
                    fetchGifs={fetch}
                    width={400}
                    columns={2}
                />
            )
        }
        const render = (mode: 'visible' | 'hidden') =>
            act(async () => {
                root.render(
                    <Activity mode={mode}>
                        <Contents />
                    </Activity>
                )
            })
        await render('visible')
        const grid = ref.current!
        await act(async () => grid.onLoaderVisible(true))
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(grid.state.isFetching).toBe(true)
        await render('hidden')
        await act(async () => resolveFetch(result))
        expect(onFetched).not.toHaveBeenCalled()
        await render('visible')
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(ref.current).toBe(grid)
        expect(grid.state.isFetching).toBe(false)
        expect(grid.state.gifs.map((gif) => gif.id)).toEqual(['initial', 'next'])
        expect(fetch).toHaveBeenCalledWith(1)
        expect(onFetched).toHaveBeenCalledWith([initial, next])
        expect(onReconnected.mock.calls).toEqual([[true]])
        await render('hidden')
        await render('visible')
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(fetch).toHaveBeenCalledTimes(1)
        expect(onFetched).toHaveBeenCalledTimes(1)
    })

    it('delivers a failure completed while hidden and allows a retry on return', async () => {
        let rejectFetch!: (error: Error) => void
        const error = new Error('request failed while hidden')
        const fetch = jest
            .fn()
            .mockImplementationOnce(() => new Promise<GifsResult>((_resolve, reject) => (rejectFetch = reject)))
            .mockResolvedValue(result)
        const onError = jest.fn()
        const ref = createRef<SDKGrid>()
        const render = (mode: 'visible' | 'hidden') =>
            act(async () => {
                root.render(
                    <Activity mode={mode}>
                        <SDKGrid
                            ref={ref}
                            initialGifs={[initial]}
                            fetchGifs={fetch}
                            onGifsFetchError={onError}
                            width={400}
                            columns={2}
                        />
                    </Activity>
                )
            })
        await render('visible')
        const grid = ref.current!
        await act(async () => grid.onLoaderVisible(true))
        await act(async () => jest.advanceTimersByTimeAsync(300))
        await render('hidden')
        await act(async () => rejectFetch(error))
        expect(onError).not.toHaveBeenCalled()
        await render('visible')
        expect(onError).toHaveBeenCalledWith(error)
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(grid.state.isFetching).toBe(false)
        expect(grid.state.gifs.map((gif) => gif.id)).toEqual(['initial', 'next'])
        expect(fetch).toHaveBeenCalledTimes(2)
        expect(fetch.mock.calls).toEqual([[1], [1]])
        await render('hidden')
        await render('visible')
        expect(onError).toHaveBeenCalledTimes(1)
    })

    it('continues from the retained offset after a hidden success', async () => {
        let resolveFetch!: (result: GifsResult) => void
        const last = { ...fixture.data, id: 'last' } as unknown as IGif
        const fetch = jest
            .fn()
            .mockImplementationOnce(() => new Promise<GifsResult>((resolve) => (resolveFetch = resolve)))
            .mockResolvedValue({ ...result, data: [last], pagination: { count: 1, offset: 2, total_count: 3 } })
        const ref = createRef<SDKGrid>()
        const onFetched = jest.fn()
        const render = (mode: 'visible' | 'hidden') =>
            act(async () => {
                root.render(
                    <Activity mode={mode}>
                        <SDKGrid
                            ref={ref}
                            initialGifs={[initial]}
                            fetchGifs={fetch}
                            onGifsFetched={onFetched}
                            width={400}
                            columns={2}
                        />
                    </Activity>
                )
            })
        await render('visible')
        const grid = ref.current!
        await act(async () => grid.onLoaderVisible(true))
        await act(async () => jest.advanceTimersByTimeAsync(300))
        await render('hidden')
        await act(async () => resolveFetch({ ...result, pagination: { count: 1, offset: 1, total_count: 3 } }))
        expect(onFetched).not.toHaveBeenCalled()
        await render('visible')
        await act(async () => jest.advanceTimersByTimeAsync(300))
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(ref.current).toBe(grid)
        expect(fetch.mock.calls).toEqual([[1], [2]])
        expect(grid.state.gifs).toEqual([initial, next, last])
        expect(grid.state.isDoneFetching).toBe(true)
        expect(grid.state.isFetching).toBe(false)
        expect(onFetched.mock.calls).toEqual([[[initial, next]], [[initial, next, last]]])
    })

    it.each(['success', 'error'])('does not deliver a pending %s after unmount', async (outcome) => {
        let resolveFetch!: (result: GifsResult) => void
        let rejectFetch!: (error: Error) => void
        const fetch = jest.fn(
            () =>
                new Promise<GifsResult>((resolve, reject) => {
                    resolveFetch = resolve
                    rejectFetch = reject
                })
        )
        const ref = createRef<SDKGrid>()
        const onFetched = jest.fn()
        const onError = jest.fn()
        await act(async () =>
            root.render(
                <SDKGrid
                    ref={ref}
                    initialGifs={[initial]}
                    fetchGifs={fetch}
                    onGifsFetched={onFetched}
                    onGifsFetchError={onError}
                    width={400}
                    columns={2}
                />
            )
        )
        const grid = ref.current!
        await act(async () => grid.onLoaderVisible(true))
        await act(async () => jest.advanceTimersByTimeAsync(300))
        expect(fetch).toHaveBeenCalledTimes(1)
        await act(async () => root.render(null))
        await act(async () => {
            if (outcome === 'success') resolveFetch(result)
            else rejectFetch(new Error('unmounted'))
        })
        await act(async () => jest.advanceTimersByTimeAsync(600))
        expect(onFetched).not.toHaveBeenCalled()
        expect(onError).not.toHaveBeenCalled()
        expect(fetch).toHaveBeenCalledTimes(1)
    })
})
