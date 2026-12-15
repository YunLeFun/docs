import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test
import test from 'node:test'
import {
  renderSyncedDocument,
  rewriteMarkdownLinks,
  sha256Hex,
} from './sync-sdk-docs.mjs'

const ROUTE_MAP = new Map([
  [
    'docs/guide/apple-recommendations.md',
    { route: '/sdk/support/recommendations' },
  ],
  [
    'docs/guide/native-support.md',
    { route: '/sdk/support/native-support' },
  ],
])

const BASE_CONTEXT = {
  repository: 'YunLeFun/ylf',
  branch: 'main',
  revision: '41877e8abb9a08f6ff6b9520bf06c67a7d3dbb7e',
  routeBySourcePath: ROUTE_MAP,
}

test('rewrites sibling synced guide links, anchors, files, and directories', () => {
  const input = [
    '见[原生支持中心](native-support.md)和[支持草稿](native-support.md#页面约定)。',
    '使用 [YunleSupportUI](../../packages/apple-support/README.md) 与 [recommendations.json](../../packages/apple-support/Sources/YunleSupportUI/Resources/recommendations.json)。',
    '目录在 [Resources](../../packages/apple-support/Sources/YunleSupportUI/Resources)。',
    '页内跳转[维护目录](#维护目录)和站内[概览](/sdk/)及[外部](https://yunle.fun/about)保持不变。',
  ].join('\n')

  const output = rewriteMarkdownLinks(input, {
    ...BASE_CONTEXT,
    sourcePath: 'docs/guide/apple-recommendations.md',
  })

  assert.match(output, /\[原生支持中心\]\(\/sdk\/support\/native-support\)/)
  assert.match(output, /\[支持草稿\]\(\/sdk\/support\/native-support#页面约定\)/)
  assert.match(output, /\[YunleSupportUI\]\(https:\/\/github\.com\/YunLeFun\/ylf\/blob\/main\/packages\/apple-support\/README\.md\)/)
  assert.match(output, /\[recommendations\.json\]\(https:\/\/github\.com\/YunLeFun\/ylf\/blob\/main\/packages\/apple-support\/Sources\/YunleSupportUI\/Resources\/recommendations\.json\)/)
  assert.match(output, /\[Resources\]\(https:\/\/github\.com\/YunLeFun\/ylf\/tree\/main\/packages\/apple-support\/Sources\/YunleSupportUI\/Resources\)/)
  assert.match(output, /\[维护目录\]\(#维护目录\)/)
  assert.match(output, /\[概览\]\(\/sdk\/\)/)
  assert.match(output, /\[外部\]\(https:\/\/yunle\.fun\/about\)/)
})

test('rewrites relative images to raw.githubusercontent.com at pinned revision', () => {
  const input = '![preview](../../packages/apple-support/Sources/YunleSupportUI/Resources/product-todo.png "Todo")'
  const output = rewriteMarkdownLinks(input, {
    ...BASE_CONTEXT,
    sourcePath: 'docs/guide/apple-recommendations.md',
  })

  assert.equal(
    output,
    '![preview](https://raw.githubusercontent.com/YunLeFun/ylf/41877e8abb9a08f6ff6b9520bf06c67a7d3dbb7e/packages/apple-support/Sources/YunleSupportUI/Resources/product-todo.png "Todo")',
  )
})

test('ignores link-like syntax inside fenced code blocks and inline code', () => {
  const input = [
    '行内示例：`[not-a-link](native-support.md)` 应保持原样。',
    '',
    '```markdown',
    '[code-link](../../packages/apple-support/README.md)',
    '```',
  ].join('\n')

  const output = rewriteMarkdownLinks(input, {
    ...BASE_CONTEXT,
    sourcePath: 'docs/guide/apple-recommendations.md',
  })

  assert.equal(output, input)
})

test('throws when a relative link escapes repository root', () => {
  assert.throws(() => {
    rewriteMarkdownLinks('[escape](../../../outside.md)', {
      ...BASE_CONTEXT,
      sourcePath: 'docs/guide/apple-recommendations.md',
    })
  }, /escapes repository root/)
})

test('renderSyncedDocument injects frontmatter, editLinkUrl, and source notice after H1', () => {
  const rendered = renderSyncedDocument({
    rawMarkdown: '# 原生 App 接入统一支持中心\n\n请参阅[推荐作品](apple-recommendations.md)。\n',
    doc: {
      sourcePath: 'docs/guide/native-support.md',
      targetPath: 'sdk/support/native-support.md',
      route: '/sdk/support/native-support',
      title: '原生支持中心接入',
      description: '在原生 App 中接入云乐坊统一支持中心。',
    },
    ...BASE_CONTEXT,
  })

  assert.match(rendered, /^---\ntitle: "原生支持中心接入"\ndescription: "在原生 App 中接入云乐坊统一支持中心。"\neditLinkUrl: "https:\/\/github\.com\/YunLeFun\/ylf\/edit\/main\/docs\/guide\/native-support\.md"\n---/)
  assert.match(rendered, /<!-- Auto-generated from YunLeFun\/ylf@41877e8:docs\/guide\/native-support\.md\. Do not edit directly\. -->/)
  assert.match(rendered, /# 原生 App 接入统一支持中心\n\n::: info 文档来源\n本页同步自 \[`YunLeFun\/ylf`\]\(https:\/\/github\.com\/YunLeFun\/ylf\/blob\/41877e8abb9a08f6ff6b9520bf06c67a7d3dbb7e\/docs\/guide\/native-support\.md\)（修订 `41877e8`），如需修改请直接编辑源文档。\n:::/)
  assert.match(rendered, /请参阅\[推荐作品\]\(\/sdk\/support\/recommendations\)。/)
  assert.equal(sha256Hex('abc').length, 64)
})
