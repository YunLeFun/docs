import { createHash } from 'node:crypto'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url))
const DOCS_DIR = path.resolve(SCRIPTS_DIR, '..')
const DEFAULT_MANIFEST_PATH = path.join(DOCS_DIR, '.vitepress', 'data', 'sdk-sources.json')
const CACHE_ROOT_DIR = path.join(DOCS_DIR, '.vitepress', 'cache', 'sdk-sources')

const REQUEST_TIMEOUT_MS = 15000
const MAX_FETCH_ATTEMPTS = 3

/**
 * Compute lowercase hex SHA-256 digest of text.
 * @param {string} content
 * @returns {string} Lowercase hex SHA-256 digest.
 */
export function sha256Hex(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex')
}

function assertSafeTargetPath(targetPath) {
  const normalized = path.posix.normalize(targetPath)
  if (!normalized.startsWith('sdk/') || normalized.includes('..') || path.posix.isAbsolute(normalized))
    throw new Error(`Unsafe targetPath outside docs/sdk/: ${targetPath}`)
}

function splitUrlAndTitle(rawInner) {
  const trimmed = rawInner.trim()
  if (!trimmed)
    return { url: '', titlePart: '' }

  if (trimmed.startsWith('<')) {
    const closeIdx = trimmed.indexOf('>')
    if (closeIdx > 0) {
      return {
        url: trimmed.slice(1, closeIdx).trim(),
        titlePart: trimmed.slice(closeIdx + 1),
      }
    }
  }

  const wsIdx = trimmed.search(/\s/)
  if (wsIdx > 0) {
    return {
      url: trimmed.slice(0, wsIdx),
      titlePart: trimmed.slice(wsIdx),
    }
  }

  return { url: trimmed, titlePart: '' }
}

function splitPathAndSuffix(rawUrl) {
  const queryIdx = rawUrl.indexOf('?')
  const hashIdx = rawUrl.indexOf('#')
  let splitIdx = -1
  if (queryIdx !== -1 && hashIdx !== -1)
    splitIdx = Math.min(queryIdx, hashIdx)
  else
    splitIdx = Math.max(queryIdx, hashIdx)

  if (splitIdx === -1)
    return { cleanPath: rawUrl, suffix: '' }

  return {
    cleanPath: rawUrl.slice(0, splitIdx),
    suffix: rawUrl.slice(splitIdx),
  }
}

function isExternalOrRootTarget(url) {
  if (!url)
    return true
  if (url.startsWith('#') || url.startsWith('/'))
    return true
  return /^[a-z][a-z0-9+.-]*:/i.test(url)
}

/**
 * Resolve a relative Markdown link or image target from an upstream source document.
 * @param {object} options
 * @param {string} options.rawUrl
 * @param {string} options.sourcePath
 * @param {string} options.repository
 * @param {string} options.branch
 * @param {string} options.revision
 * @param {Map<string, { route: string }>} options.routeBySourcePath
 * @param {boolean} options.isImage
 * @returns {string} Resolved URL or route.
 */
export function resolveRelativeTarget({
  rawUrl,
  sourcePath,
  repository,
  branch,
  revision,
  routeBySourcePath,
  isImage,
}) {
  if (isExternalOrRootTarget(rawUrl))
    return rawUrl

  const { cleanPath, suffix } = splitPathAndSuffix(rawUrl)
  if (!cleanPath)
    return rawUrl

  const sourceDir = path.posix.dirname(sourcePath)
  const normalized = path.posix.normalize(path.posix.join(sourceDir, cleanPath))
  if (normalized === '..' || normalized.startsWith('../') || path.posix.isAbsolute(normalized))
    throw new Error(`Relative link "${rawUrl}" in "${sourcePath}" escapes repository root`)

  const syncedDoc = routeBySourcePath.get(normalized)
  if (syncedDoc && !isImage)
    return `${syncedDoc.route}${suffix}`

  if (isImage)
    return `https://raw.githubusercontent.com/${repository}/${revision}/${normalized}${suffix}`

  const kind = path.posix.basename(normalized).includes('.')
    ? 'blob'
    : 'tree'
  return `https://github.com/${repository}/${kind}/${branch}/${normalized}${suffix}`
}

function findMatchingLinkEnd(line, openParenIdx) {
  let depth = 1
  for (let i = openParenIdx + 1; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '\\') {
      i += 1
      continue
    }
    if (ch === '(') {
      depth += 1
    }
    else if (ch === ')') {
      depth -= 1
      if (depth === 0)
        return i
    }
  }
  return -1
}

function rewriteInlineLine(line, context) {
  let result = ''
  let i = 0

  while (i < line.length) {
    if (line[i] === '`') {
      let tickCount = 1
      while (line[i + tickCount] === '`')
        tickCount += 1
      const fence = '`'.repeat(tickCount)
      const closeIdx = line.indexOf(fence, i + tickCount)
      if (closeIdx !== -1) {
        result += line.slice(i, closeIdx + tickCount)
        i = closeIdx + tickCount
        continue
      }
      result += fence
      i += tickCount
      continue
    }

    const isImage = line[i] === '!' && line[i + 1] === '['
    if (isImage || line[i] === '[') {
      const labelStart = isImage
        ? i + 2
        : i + 1
      let labelEnd = -1
      for (let j = labelStart; j < line.length; j += 1) {
        if (line[j] === '\\') {
          j += 1
          continue
        }
        if (line[j] === ']') {
          labelEnd = j
          break
        }
      }

      if (labelEnd !== -1 && line[labelEnd + 1] === '(') {
        const parenEnd = findMatchingLinkEnd(line, labelEnd + 1)
        if (parenEnd !== -1) {
          const rawInner = line.slice(labelEnd + 2, parenEnd)
          const { url, titlePart } = splitUrlAndTitle(rawInner)
          const resolvedUrl = resolveRelativeTarget({
            ...context,
            rawUrl: url,
            isImage,
          })
          const prefix = isImage ? '![' : '['
          const label = line.slice(labelStart, labelEnd)
          result += `${prefix}${label}](${resolvedUrl}${titlePart})`
          i = parenEnd + 1
          continue
        }
      }
    }

    result += line[i]
    i += 1
  }

  return result
}

/**
 * Rewrite relative links and images in a Markdown document outside fenced/inline code.
 * @param {string} markdown
 * @param {object} options
 * @param {string} options.sourcePath
 * @param {string} options.repository
 * @param {string} options.branch
 * @param {string} options.revision
 * @param {Map<string, { route: string }>} options.routeBySourcePath
 * @returns {string} Rewritten Markdown content.
 */
export function rewriteMarkdownLinks(markdown, options) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const out = []
  let activeFence = null

  for (const line of lines) {
    const fenceMatch = /^[ \t]{0,3}(`{3,}|~{3,})/.exec(line)
    if (fenceMatch) {
      const fenceToken = fenceMatch[1]
      const fenceChar = fenceToken[0]
      if (!activeFence) {
        activeFence = { char: fenceChar, length: fenceToken.length }
      }
      else if (activeFence.char === fenceChar && fenceToken.length >= activeFence.length && line.trim() === fenceToken) {
        activeFence = null
      }
      out.push(line)
      continue
    }

    if (activeFence) {
      out.push(line)
      continue
    }

    out.push(rewriteInlineLine(line, options))
  }

  return out.join('\n')
}

function stripLeadingFrontmatter(markdown) {
  const normalized = markdown.replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n'))
    return normalized
  const endIdx = normalized.indexOf('\n---\n', 4)
  if (endIdx === -1)
    return normalized
  return normalized.slice(endIdx + 5).replace(/^\n+/, '')
}

function formatYamlString(value) {
  return JSON.stringify(value)
}

/**
 * Render an upstream Markdown document into a VitePress page with frontmatter and source banner.
 * @param {object} options
 * @param {string} options.rawMarkdown
 * @param {object} options.doc
 * @param {string} options.repository
 * @param {string} options.branch
 * @param {string} options.revision
 * @param {Map<string, { route: string }>} options.routeBySourcePath
 * @returns {string} Rendered VitePress Markdown document.
 */
export function renderSyncedDocument({
  rawMarkdown,
  doc,
  repository,
  branch,
  revision,
  routeBySourcePath,
}) {
  const bodyWithoutFrontmatter = stripLeadingFrontmatter(rawMarkdown).trimEnd()
  const rewrittenBody = rewriteMarkdownLinks(bodyWithoutFrontmatter, {
    sourcePath: doc.sourcePath,
    repository,
    branch,
    revision,
    routeBySourcePath,
  })

  const shortSha = revision.slice(0, 7)
  const sourceBlobUrl = `https://github.com/${repository}/blob/${revision}/${doc.sourcePath}`
  const editLinkUrl = `https://github.com/${repository}/edit/${branch}/${doc.sourcePath}`

  const sourceBanner = [
    '::: info 文档来源',
    `本页同步自 [\`${repository}\`](${sourceBlobUrl})（修订 \`${shortSha}\`），如需修改请直接编辑源文档。`,
    ':::',
  ].join('\n')

  const lines = rewrittenBody.split('\n')
  const h1Index = lines.findIndex(line => /^#\s+\S/.test(line))
  let bodyWithBanner
  if (h1Index !== -1) {
    const before = lines.slice(0, h1Index + 1)
    const after = lines.slice(h1Index + 1)
    while (after.length > 0 && after[0].trim() === '')
      after.shift()
    bodyWithBanner = [
      ...before,
      '',
      sourceBanner,
      '',
      ...after,
    ].join('\n')
  }
  else {
    bodyWithBanner = `${sourceBanner}\n\n${rewrittenBody}`
  }

  const frontmatter = [
    '---',
    `title: ${formatYamlString(doc.title)}`,
    `description: ${formatYamlString(doc.description)}`,
    `editLinkUrl: ${formatYamlString(editLinkUrl)}`,
    '---',
  ].join('\n')

  return `${frontmatter}\n\n<!-- Auto-generated from ${repository}@${shortSha}:${doc.sourcePath}. Do not edit directly. -->\n\n${bodyWithBanner.trimEnd()}\n`
}

async function fetchTextWithRetry(url, headers = {}) {
  let lastError = null
  for (let attempt = 1; attempt <= MAX_FETCH_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'yunlefun-docs-sync/1.0',
          ...headers,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      if (!response.ok)
        throw new Error(`HTTP ${response.status} ${response.statusText} from ${url}`)
      return await response.text()
    }
    catch (error) {
      lastError = error
      if (attempt < MAX_FETCH_ATTEMPTS)
        await new Promise(resolve => setTimeout(resolve, attempt * 600))
    }
  }
  throw lastError
}

async function fetchJsonWithRetry(url) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  const headers = {
    Accept: 'application/vnd.github+json',
  }
  if (token)
    headers.Authorization = `Bearer ${token}`
  const text = await fetchTextWithRetry(url, headers)
  return JSON.parse(text)
}

async function fetchRemoteSource(repository, revision, sourcePath) {
  const urls = [
    `https://raw.githubusercontent.com/${repository}/${revision}/${sourcePath}`,
    `https://cdn.jsdelivr.net/gh/${repository}@${revision}/${sourcePath}`,
  ]
  const errors = []
  for (const url of urls) {
    try {
      return await fetchTextWithRetry(url)
    }
    catch (error) {
      errors.push(error instanceof Error
        ? error.message
        : String(error))
    }
  }
  throw new Error(`Failed to fetch ${repository}@${revision}:${sourcePath}:\n  - ${errors.join('\n  - ')}`)
}

async function readCachedSource(revision, sourcePath) {
  const cachePath = path.join(CACHE_ROOT_DIR, revision, sourcePath)
  try {
    return await readFile(cachePath, 'utf8')
  }
  catch {
    return null
  }
}

async function writeCachedSource(revision, sourcePath, content) {
  const cachePath = path.join(CACHE_ROOT_DIR, revision, sourcePath)
  await mkdir(path.dirname(cachePath), { recursive: true })
  await writeFile(cachePath, content, 'utf8')
}

async function loadSourceText({
  repository,
  revision,
  doc,
  localDir,
  allowDirty,
  skipCache,
}) {
  if (localDir) {
    const localFile = path.join(localDir, doc.sourcePath)
    const content = await readFile(localFile, 'utf8')
    const actualSha = sha256Hex(content)
    if (!allowDirty && doc.sha256 && actualSha !== doc.sha256)
      throw new Error(`SHA-256 mismatch for local file ${localFile}: expected ${doc.sha256}, got ${actualSha}`)
    return { content, sha256: actualSha, fromCache: false }
  }

  if (!skipCache && doc.sha256) {
    const cached = await readCachedSource(revision, doc.sourcePath)
    if (cached !== null && sha256Hex(cached) === doc.sha256)
      return { content: cached, sha256: doc.sha256, fromCache: true }
  }

  const content = await fetchRemoteSource(repository, revision, doc.sourcePath)
  const actualSha = sha256Hex(content)
  if (!skipCache && doc.sha256 && actualSha !== doc.sha256)
    throw new Error(`SHA-256 mismatch for ${repository}@${revision}:${doc.sourcePath}: expected ${doc.sha256}, got ${actualSha}`)

  await writeCachedSource(revision, doc.sourcePath, content)
  return { content, sha256: actualSha, fromCache: false }
}

function parseArgs(argv) {
  const args = {
    mode: 'sync',
    revision: '',
    forceRevision: false,
    localDir: process.env.YLF_DOCS_LOCAL_DIR || '',
    allowDirty: false,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--') {
      continue
    }
    else if (arg === '--check') {
      args.mode = 'check'
    }
    else if (arg === '--update') {
      args.mode = 'update'
    }
    else if (arg === '--force-revision') {
      args.forceRevision = true
    }
    else if (arg === '--allow-dirty') {
      args.allowDirty = true
    }
    else if (arg === '--revision') {
      args.revision = argv[i + 1] || ''
      i += 1
    }
    else if (arg === '--local') {
      const next = argv[i + 1]
      if (next && !next.startsWith('--')) {
        args.localDir = next
        i += 1
      }
      else {
        args.localDir = path.resolve(DOCS_DIR, '..', '..', 'ylf')
      }
    }
    else {
      throw new Error(`Unknown option: ${arg}`)
    }
  }

  if (args.localDir)
    args.localDir = path.resolve(args.localDir)

  return args
}

async function resolveTargetRevision(manifest, explicitRevision) {
  if (explicitRevision) {
    if (!/^[0-9a-f]{40}$/i.test(explicitRevision))
      throw new Error(`--revision must be a full 40-character Git SHA, got: ${explicitRevision}`)
    return explicitRevision.toLowerCase()
  }

  const commit = await fetchJsonWithRetry(
    `https://api.github.com/repos/${manifest.repository}/commits/${encodeURIComponent(manifest.branch)}`,
  )
  if (!commit?.sha)
    throw new Error(`Unable to resolve latest commit for ${manifest.repository}@${manifest.branch}`)
  return commit.sha
}

async function fetchPathCommitDate(repository, revision, sourcePath) {
  try {
    const commits = await fetchJsonWithRetry(
      `https://api.github.com/repos/${repository}/commits?sha=${revision}&path=${encodeURIComponent(sourcePath)}&per_page=1`,
    )
    const committerDate = commits?.[0]?.commit?.committer?.date || commits?.[0]?.commit?.author?.date
    return committerDate || null
  }
  catch {
    return null
  }
}

async function run() {
  const args = parseArgs(process.argv.slice(2))
  const manifestRaw = await readFile(DEFAULT_MANIFEST_PATH, 'utf8')
  const manifest = JSON.parse(manifestRaw)

  if (!manifest?.repository || !manifest?.branch || !manifest?.revision || !Array.isArray(manifest?.documents))
    throw new Error(`Invalid SDK manifest format: ${DEFAULT_MANIFEST_PATH}`)

  const routeBySourcePath = new Map()
  for (const doc of manifest.documents) {
    assertSafeTargetPath(doc.targetPath)
    routeBySourcePath.set(doc.sourcePath, { route: doc.route })
  }

  if (args.mode === 'update') {
    const targetRevision = await resolveTargetRevision(manifest, args.revision)
    const updatedDocs = []
    let contentChanged = false

    for (const doc of manifest.documents) {
      const { content, sha256 } = await loadSourceText({
        repository: manifest.repository,
        revision: targetRevision,
        doc,
        localDir: args.localDir,
        allowDirty: true,
        skipCache: true,
      })

      if (sha256 !== doc.sha256)
        contentChanged = true

      const fetchedDate = args.localDir
        ? null
        : await fetchPathCommitDate(manifest.repository, targetRevision, doc.sourcePath)

      updatedDocs.push({
        doc: {
          ...doc,
          sha256,
          updatedAt: sha256 !== doc.sha256
            ? (fetchedDate || new Date().toISOString())
            : (doc.updatedAt || fetchedDate || new Date().toISOString()),
        },
        content,
      })
    }

    if (!contentChanged && !args.forceRevision) {
      process.stdout.write(`No SDK documentation content changes at ${manifest.repository}@${targetRevision.slice(0, 7)}; manifest left at ${manifest.revision.slice(0, 7)}.\n`)
    }
    else {
      const nextManifest = {
        ...manifest,
        revision: targetRevision,
        documents: updatedDocs.map(item => item.doc),
      }
      await writeFile(DEFAULT_MANIFEST_PATH, `${JSON.stringify(nextManifest, null, 2)}\n`, 'utf8')
      manifest.revision = targetRevision
      manifest.documents = nextManifest.documents
      process.stdout.write(`Updated SDK manifest to ${manifest.repository}@${targetRevision.slice(0, 7)}.\n`)
    }
  }

  for (const doc of manifest.documents) {
    if (args.localDir) {
      const dirStat = await stat(args.localDir).catch(() => null)
      if (!dirStat?.isDirectory())
        throw new Error(`Local ylf directory does not exist: ${args.localDir}`)
    }

    const { content, fromCache } = await loadSourceText({
      repository: manifest.repository,
      revision: manifest.revision,
      doc,
      localDir: args.localDir,
      allowDirty: args.allowDirty,
      skipCache: false,
    })

    const rendered = renderSyncedDocument({
      rawMarkdown: content,
      doc,
      repository: manifest.repository,
      branch: manifest.branch,
      revision: manifest.revision,
      routeBySourcePath,
    })

    const outputPath = path.join(DOCS_DIR, doc.targetPath)
    if (args.mode === 'check') {
      const existing = await readFile(outputPath, 'utf8').catch(() => null)
      if (existing !== rendered)
        throw new Error(`Synced document out of date: docs/${doc.targetPath}. Run "pnpm sync:sdk".`)
    }
    else {
      await mkdir(path.dirname(outputPath), { recursive: true })
      const existing = await readFile(outputPath, 'utf8').catch(() => null)
      if (existing !== rendered)
        await writeFile(outputPath, rendered, 'utf8')
      process.stdout.write(`Synced ${doc.sourcePath} -> docs/${doc.targetPath} (${fromCache ? 'cache' : 'fetched'})\n`)
    }
  }

  if (args.mode === 'check')
    process.stdout.write(`Verified ${manifest.documents.length} synced SDK documents at ${manifest.revision.slice(0, 7)}.\n`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((error) => {
    process.stderr.write(`${error instanceof Error
      ? error.stack || error.message
      : String(error)}\n`)
    process.exitCode = 1
  })
}
