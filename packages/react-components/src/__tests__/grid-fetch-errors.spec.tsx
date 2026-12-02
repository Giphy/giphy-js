import React, { act, createRef } from 'react'
import { createRoot, Root } from 'react-dom/client'
import Grid from '../components/grid'
import { Activity } from './activity'
import type { GifsResult } from '@giphy/js-fetch-api'

class GridProbe extends Grid {
    render() {
        return <div data-testid="grid">{this.state.gifs.length}</div>
    }
}

class ErrorBoundary extends React.Component<
    { onError: (error: Error) => void; children: React.ReactNode },
    { failed: boolean }
> {
    state = { failed: false }
    static getDerivedStateFromError() {
        return { failed: true }
    }

    componentDidCatch(error: Error) {
        this.props.onError(error)
    }

    render() {
        return this.state.failed ? <div>boundary fallback</div> : this.props.children
    }
}

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('Grid consumer callback errors', () => {
    let container: HTMLDivElement
    let root: Root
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

    it.each(['success', 'error'])(
        'keeps a throwing %s callback out of React commit error handling on reveal',
        async (outcome) => {
            let resolveFetch!: (value: GifsResult) => void
            let rejectFetch!: (error: Error) => void
            const fetchGifs = jest.fn(
                () =>
                    new Promise<GifsResult>((resolve, reject) => {
                        resolveFetch = resolve
                        rejectFetch = reject
                    })
            )
            const consumerError = new Error('consumer callback failed')
            const requestError = new Error('request failed')
            const onFetched = jest.fn(() => {
                throw consumerError
            })
            const onFetchError = jest.fn(() => {
                throw consumerError
            })
            const boundaryError = jest.fn()
            const completionError = jest.fn()
            const ref = createRef<GridProbe>()
            const render = (mode: 'visible' | 'hidden') =>
                act(async () => {
                    root.render(
                        <ErrorBoundary onError={boundaryError}>
                            <Activity mode={mode}>
                                <GridProbe
                                    ref={ref}
                                    width={400}
                                    columns={2}
                                    fetchGifs={fetchGifs}
                                    onGifsFetched={onFetched}
                                    onGifsFetchError={onFetchError}
                                />
                            </Activity>
                        </ErrorBoundary>
                    )
                })
            await render('visible')
            const grid = ref.current!
            const completeFetch = grid.completeFetch.bind(grid)
            // Observe the expected rejected completion promise so Jest does not treat it
            // as an unhandled rejection. React must never catch this consumer error.
            jest.spyOn(grid, 'completeFetch').mockImplementation(async (complete) => {
                try {
                    await completeFetch(complete)
                } catch (error) {
                    completionError(error)
                }
            })
            jest.spyOn(console, 'error').mockImplementation(() => undefined)
            await act(async () => grid.onLoaderVisible(true))
            await act(async () => jest.advanceTimersByTimeAsync(300))
            await render('hidden')
            await act(async () => {
                if (outcome === 'success') {
                    resolveFetch({
                        data: [{ id: 'next' }],
                        pagination: { count: 1, offset: 0, total_count: 1 },
                    } as GifsResult)
                } else rejectFetch(requestError)
            })
            expect(onFetched).not.toHaveBeenCalled()
            expect(onFetchError).not.toHaveBeenCalled()
            await render('visible')
            expect(boundaryError).not.toHaveBeenCalled()
            expect(ref.current).toBe(grid)
            expect(container.querySelector('[data-testid="grid"]')).not.toBeNull()
            expect(completionError).toHaveBeenCalledTimes(1)
            expect(completionError).toHaveBeenCalledWith(consumerError)
            if (outcome === 'success') {
                expect(onFetched).toHaveBeenCalledTimes(1)
                expect(onFetchError).not.toHaveBeenCalled()
                expect(grid.state.isError).toBe(false)
            } else {
                expect(onFetchError).toHaveBeenCalledTimes(1)
                expect(onFetchError).toHaveBeenCalledWith(requestError)
                expect(onFetched).not.toHaveBeenCalled()
            }
            expect(grid.state.isFetching).toBe(false)
        }
    )
})
