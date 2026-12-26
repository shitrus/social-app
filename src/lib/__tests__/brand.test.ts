/* oxlint-disable import/no-nodejs-modules -- reads the repository's files */
import type * as crypto from 'node:crypto'
import fs from 'fs'
import path from 'path'

import {APP_NAME} from '#/lib/brand'
import {bskyTitle} from '#/lib/strings/headings'

// The test setup replaces `crypto`
const {createHash} = jest.requireActual<typeof crypto>('node:crypto')

/*
 * Upstream's updates are merged over this fork's name and pictures. This fails
 * when one of them brings Bluesky's name or logo back into the web app.
 */
const ROOT = path.resolve(__dirname, '../../..')

/** The start of each drawing of Bluesky's butterfly or name. */
const LOGO_PATHS = [
  'M13.873 3.805',
  'M13.223 3.602',
  'M7.06102 1.95468',
  'M6.335 4.212',
  'M101.821 7.673',
  'm454.459 63.823',
  'M8.478 6.252',
  'M52.8842 14.3087',
  'M390 4706',
]

/** Upstream's pictures that this fork replaced, by the start of their SHA-1. */
const PICTURES: Record<string, string> = {
  'assets/favicon.png': 'c0024fe58884',
  'assets/illustrations/illustration-mobile-dark-safe.webp': '59802abb7e1c',
  'assets/illustrations/illustration-mobile-dark.webp': 'c930e1611c4c',
  'assets/illustrations/illustration-mobile-safe.webp': 'f58557ce79c8',
  'assets/illustrations/illustration-mobile.webp': 'a31c78d38bc5',
  'assets/images/chat-invite-friends.webp': '71dc76d74d39',
  'assets/images/find_friends_illustration.webp': '30bd588dba49',
  'assets/images/initial_verification_announcement_1.png': '2cee36853227',
  'assets/images/invite_friends_announcement_nux.webp': '3447be9e4afb',
  'assets/kawaii.png': 'b3efeea26a58',
  'assets/kawaii_smol.png': '9889665031af',
  'assets/logo.png': '2bbe97f53e2d',
  'bskyweb/static/apple-touch-icon.png': '69f2b6a951bb',
  'bskyweb/static/favicon-16x16.png': 'b84e0b8de78d',
  'bskyweb/static/favicon-32x32.png': '353d31c86405',
  'bskyweb/static/favicon.png': 'c0024fe58884',
  'bskyweb/static/social-card-default-gradient.png': 'ad681f01b822',
  'bskyweb/static/social-card-default.png': '8e42f9099dd0',
}

/** Where a page around the app may name Bluesky: as the network, not the site. */
const ALLOWED_IN_PAGES = [
  'your Bluesky feed',
  'works with Bluesky accounts',
  'not made by Bluesky',
  'Join this group chat on Bluesky',
  'Learn more about Bluesky at',
]

/** Ways upstream's source calls the app itself Bluesky. */
const OWN_NAME_IN_SOURCE = [
  /[—–-] Bluesky[`'"]/,
  /["'`>]Bluesky - /,
  /accessibilityLabel="Bluesky"/,
  /Leaving Bluesky/,
  /(Sign in|Welcome) to Bluesky/,
  /About Bluesky/,
  /blueskyweb\.zendesk\.com\/hc\/(\$|requests|en-us[`'"])/,
  /https:\/\/events\.bsky\.app/,
]

/** Only in the iOS and Android apps, which this fork doesn't build. */
const NATIVE_ONLY = /\.(ios|android|native)\.tsx?$|^src\/Splash\.tsx$/
const NOT_SHIPPED =
  /\/__(tests|mocks|fixtures)__\/|\.test\.|\.e2e\.|\/locale\/locales\/|[Ss]torybook/

function filesIn(dir: string): string[] {
  return fs
    .readdirSync(path.join(ROOT, dir), {withFileTypes: true})
    .flatMap(entry => {
      const file = `${dir}/${entry.name}`
      return entry.isDirectory() ? filesIn(file) : [file]
    })
}
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8')

/** The built bundle is left out: it's made of the sources checked here. */
const pages = ['bskyweb/templates', 'bskyweb/static', 'public']
  .flatMap(filesIn)
  .filter(file => /\.(html|json|svg|txt|webmanifest)$/.test(file))
  .filter(file => !/static\/(_expo|js|css|media|assets)\//.test(file))
const sources = filesIn('src').filter(
  file =>
    /\.tsx?$/.test(file) && !NATIVE_ONLY.test(file) && !NOT_SHIPPED.test(file),
)

function find(files: string[], isWrong: (line: string) => boolean) {
  return files.flatMap(file =>
    read(file)
      .split('\n')
      .flatMap((line, i) =>
        isWrong(line) ? [`${file}:${i + 1} ${line.trim().slice(0, 100)}`] : [],
      ),
  )
}

it('titles pages with the name of this app', () => {
  expect(APP_NAME).toBe('The Sports App')
  expect(bskyTitle('Settings')).toBe('Settings — The Sports App')
  expect(bskyTitle('Settings', '3')).toBe('(3) Settings — The Sports App')
})

it("has none of Bluesky's logo drawings", () => {
  expect(sources.length).toBeGreaterThan(1000)
  expect(pages.length).toBeGreaterThan(10)
  const svgs = filesIn('assets/icons/brands')
  expect(
    find([...pages, ...sources, ...svgs], line =>
      LOGO_PATHS.some(d => line.includes(d)),
    ),
  ).toEqual([])
})

it("has none of Bluesky's pictures that were replaced", () => {
  const theirs = Object.entries(PICTURES).filter(([file, sha]) =>
    createHash('sha1')
      .update(fs.readFileSync(path.join(ROOT, file)))
      .digest('hex')
      .startsWith(sha),
  )
  expect(theirs).toEqual([])
})

it("doesn't call the site Bluesky in the pages around the app", () => {
  expect(
    find(pages, line =>
      ALLOWED_IN_PAGES.reduce((rest, ok) => rest.replaceAll(ok, ''), line)
        // Links and file names aren't read by visitors
        .replace(/https?:\/\/\S+/g, '')
        .includes('Bluesky'),
    ),
  ).toEqual([])
})

it("doesn't call the app Bluesky in its own texts", () => {
  expect(
    find(sources, line => OWN_NAME_IN_SOURCE.some(re => re.test(line))),
  ).toEqual([])
})
