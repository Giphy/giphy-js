import Grid from '../components/grid'
import type { IGif } from '@giphy/js-types'
import type { GifsResult } from '@giphy/js-fetch-api'

// Expose the debounced async operation so rejected consumer callbacks can be awaited.
jest.mock('throttle-debounce', () => ({ debounce: (_delay: number, callback: () => Promise<void>) => callback }))

describe('Grid consumer callback errors', () => {
    it.each([false, true])('does not report callback errors as fetch failures (hidden: %s)', async (hidden) => {
        const gif = { id: 'next' } as IGif
        const error = new Error('consumer callback failed')
        const onGifsFetchError = jest.fn()
        const onGifsFetched = jest.fn(() => {
            throw error
        })
        const grid = new Grid({
            width: 400,
            columns: 2,
            gutter: 6,
            user: {},
            fetchGifs: jest.fn().mockResolvedValue({
                data: [gif],
                pagination: { count: 1, offset: 0, total_count: 1 },
            } as GifsResult),
            onGifsFetched,
            onGifsFetchError,
        })
        // No renderer is needed: exercise the real async fetch and lifecycle methods.
        jest.spyOn(grid, 'setState').mockImplementation((update) => {
            Object.assign(grid.state, update)
        })
        Object.assign(grid.state, { isLoaderVisible: true })
        const fetch = grid.onFetch as unknown as () => Promise<void>
        if (hidden) {
            let resolveFetch!: (value: IGif[]) => void
            jest.spyOn(grid, 'paginator').mockImplementation(
                () =>
                    new Promise((resolve) => {
                        resolveFetch = resolve
                    })
            )
            const pending = fetch()
            grid.componentWillUnmount()
            resolveFetch([gif])
            await pending
            const onFetch = jest.spyOn(grid, 'onFetch').mockImplementation(() => undefined)
            expect(() => grid.componentDidMount()).toThrow(error)
            expect(onFetch).toHaveBeenCalledTimes(1)
            expect(grid.pendingFetch).toBeUndefined()
        } else {
            await expect(fetch()).rejects.toBe(error)
        }
        expect(onGifsFetched).toHaveBeenCalledTimes(1)
        expect(onGifsFetchError).not.toHaveBeenCalled()
        expect(grid.state.isError).toBe(false)
        expect(grid.state.isFetching).toBe(false)
    })
})
