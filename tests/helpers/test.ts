import { test as base, type Page } from '@playwright/test'

const BASEMAP_HOST = 'https://tiles.openfreemap.org'
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]'])

/** A 1×1 transparent PNG, for raster tiles and the sprite sheet. */
const EMPTY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

/**
 * Answer every basemap request with an empty stand-in. The app treats the map as loaded only
 * once the style's tiles, sprite and fonts have arrived; served from here, that no longer
 * depends on the internet, and tests do not put load on OpenFreeMap.
 */
async function mockBasemap(page: Page) {
  await page.route(`${BASEMAP_HOST}/**`, async (route) => {
    const { pathname } = new URL(route.request().url())
    const headers = { 'access-control-allow-origin': '*' }

    if (pathname === '/planet') {
      // TileJSON of the vector source; its tiles are answered below.
      return route.fulfill({
        headers,
        json: {
          tilejson: '3.0.0',
          tiles: [`${BASEMAP_HOST}/planet/{z}/{x}/{y}.pbf`],
          minzoom: 0,
          maxzoom: 14,
          vector_layers: [],
        },
      })
    }
    if (pathname.endsWith('.json')) return route.fulfill({ headers, json: {} })
    if (pathname.endsWith('.png')) {
      return route.fulfill({ headers, contentType: 'image/png', body: EMPTY_PNG })
    }
    // Vector tiles and font glyphs: an empty protobuf is a valid, empty answer.
    return route.fulfill({ headers, contentType: 'application/x-protobuf', body: Buffer.alloc(0) })
  })
}

/**
 * Block every request that leaves this machine and is not mocked, and fail the test that made
 * it. Registered first, so the mocks routed later (basemap, Overpass) take precedence.
 */
async function blockExternalRequests(page: Page, blocked: string[]) {
  await page.route(
    (url) => url.protocol.startsWith('http') && !LOCAL_HOSTS.has(url.hostname),
    async (route) => {
      const url = new URL(route.request().url())
      blocked.push(url.origin + url.pathname)
      await route.abort('blockedbyclient')
    },
  )
}

/**
 * Playwright's `test`, kept off the internet: the basemap is served locally, and any other
 * external request fails the test. Mock Overpass with `mockOverpass` where a test loads roads.
 */
export const test = base.extend<{ noExternalRequests: void }>({
  noExternalRequests: [
    async ({ page }, use) => {
      const blocked: string[] = []
      await blockExternalRequests(page, blocked)
      await mockBasemap(page)
      await use()
      if (blocked.length > 0) {
        throw new Error(`Unmocked external requests:\n${[...new Set(blocked)].join('\n')}`)
      }
    },
    { auto: true },
  ],
})

export { expect } from '@playwright/test'
