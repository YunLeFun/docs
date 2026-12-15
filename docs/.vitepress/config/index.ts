import type { DefaultTheme } from 'vitepress'
import { getVitepressConfig } from '@yunyoujun/docs'
import { defineConfig } from 'vitepress'
import { groupIconMdPlugin } from 'vitepress-plugin-group-icons'
import { withYunlefun, yunlefunMarkdown, zhThemeConfig } from 'vitepress-theme-yunlefun/config'
import sdkSources from '../data/sdk-sources.json' with { type: 'json' }

const GUIDES: DefaultTheme.NavItemWithLink[] = [
  { text: '文档定位', link: '/guide/what-is' },
  { text: '快速开始', link: '/guide/getting-started' },
  { text: '常见问题', link: '/guide/faq' },
  { text: '文档维护', link: '/guide/configuration' },
]

const APP_GUIDES: DefaultTheme.NavItemWithLink[] = [
  { text: '应用接入概览', link: '/app/' },
  { text: '应用提交流程', link: '/app/submission' },
  { text: '审核与上架规范', link: '/app/review' },
  { text: '个人工坊', link: '/app/workshops' },
  { text: '公开目录接口', link: '/app/catalog' },
  { text: '原生 JSAPI', link: '/app/jsapi' },
]

const APPS_DOCS: DefaultTheme.NavItemWithLink[] = [
  { text: '产品文档概览', link: '/apps/' },
  { text: '云待办', link: '/apps/todo' },
]

const ACCOUNT_GUIDES: DefaultTheme.NavItemWithLink[] = [
  { text: '账号与支付概览', link: '/account/' },
  { text: '云币与会员', link: '/account/payment' },
  { text: '统一登录 SDK', link: '/account/auth' },
  { text: 'SSO 与登录', link: '/account/sso' },
]

const SDK_GUIDES: DefaultTheme.NavItemWithLink[] = [
  { text: 'SDK 概览', link: '/sdk/' },
  ...sdkSources.documents.map(doc => ({
    text: doc.title,
    link: doc.route,
  })),
]

const sdkUpdatedAtByPath = new Map<string, number>(
  sdkSources.documents.map(doc => [
    doc.targetPath,
    Date.parse(doc.updatedAt),
  ]),
)

const vpConfig = getVitepressConfig({
  repo: 'https://github.com/YunLeFun/docs',
})

export default defineConfig(withYunlefun({
  ...vpConfig,

  title: '云乐坊开发者文档',
  description: '云乐坊应用接入文档：个人工坊、公开目录、第一方 SSO、账户约定与原生 JSAPI。',
  lang: 'zh-CN',
  markdown: {
    languages: [
      'js',
      'jsx',
      'ts',
      'tsx',
      'swift',
      'yaml',
    ],
    config: (md) => {
      md.use(groupIconMdPlugin)
      md.use(yunlefunMarkdown)
    },
  },
  cleanUrls: true,
  transformPageData(pageData) {
    const syncedUpdatedAt = sdkUpdatedAtByPath.get(pageData.relativePath)
    if (typeof syncedUpdatedAt === 'number' && !Number.isNaN(syncedUpdatedAt))
      pageData.lastUpdated = syncedUpdatedAt
  },

  themeConfig: {
    ...vpConfig.themeConfig,
    ...zhThemeConfig,
    siteTitle: '云乐坊文档 · 预览',

    editLink: {
      pattern: ({ filePath, frontmatter }) => {
        if (typeof frontmatter?.editLinkUrl === 'string' && frontmatter.editLinkUrl.length > 0)
          return frontmatter.editLinkUrl
        return `https://github.com/YunLeFun/docs/edit/main/docs/${filePath}`
      },
      text: '在 GitHub 编辑此页',
    },
    logo: undefined,
    brand: { icon: 'brand-mark', hero: false },

    nav: [
      {
        text: '指南',
        items: [
          {
            items: GUIDES,
          },
        ],
      },
      {
        text: '应用接入',
        link: '/app/',
      },
      {
        text: '产品文档',
        link: '/apps/',
      },
      {
        text: '账号与支付',
        link: '/account/',
      },
      {
        text: 'SDK',
        link: '/sdk/',
      },
      {
        text: '应用生态',
        link: 'https://www.yunle.fun/developer',
      },
      {
        text: '返回官网',
        link: 'https://www.yunle.fun',
      },
      {
        text: '更新记录',
        link: '/changelog',
      },
    ],
    sidebar: {
      '/': [
        {
          text: '指南',
          items: GUIDES,
        },
        {
          text: '应用接入',
          items: APP_GUIDES,
        },
        {
          text: '产品文档',
          items: APPS_DOCS,
        },
        {
          text: '账号与支付',
          items: ACCOUNT_GUIDES,
        },
        {
          text: 'SDK',
          items: SDK_GUIDES,
        },
        {
          text: '站点',
          items: [
            { text: '公开站点', link: '/sites/' },
          ],
        },
      ],
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/YunLeFun/docs' },
    ],

    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2026-PRESENT YunLeFun.',
    },
  },

  head: [
    [
      'link',
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
    [
      'link',
      {
        rel: 'icon',
        href: '/favicon-32.png',
        type: 'image/png',
        sizes: '32x32',
      },
    ],
    [
      'link',
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png', sizes: '180x180' },
    ],
    [
      'link',
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
    [
      'link',
      { rel: 'mask-icon', href: '/brand/brand-mark.svg', color: '#2563EB' },
    ],
    [
      'meta',
      { name: 'theme-color', content: '#0B1220' },
    ],
    [
      'meta',
      { name: 'author', content: 'YunLeFun' },
    ],
    [
      'meta',
      { property: 'og:title', content: '云乐坊开发者文档' },
    ],
    [
      'meta',
      { property: 'og:description', content: '个人工坊、公开目录、第一方 SSO、账户约定与原生 JSAPI。' },
    ],
    [
      'meta',
      { property: 'og:image', content: 'https://docs.yunle.fun/og-default.png' },
    ],
    [
      'meta',
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    [
      'meta',
      { name: 'viewport', content: 'width=device-width, initial-scale=1.0, viewport-fit=cover' },
    ],
  ],
}))
