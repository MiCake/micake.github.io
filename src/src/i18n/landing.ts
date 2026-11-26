/**
 * 首页（落地页）多语言文案字典 —— 唯一数据源
 *
 * 语言策略与 Starlight 保持一致：
 *   - 默认语言：中文，路径 `/`（Starlight `defaultLocale: 'root'` / `lang: 'zh-CN'`）
 *   - 英文：路径 `/en/`
 *   - 文档路径前缀同样遵循该约定（中文根目录、英文 `/en/`），
 *     因此首页所有指向文档的链接都由 DOCS_PREFIX 拼装，天然与文档页语言联动。
 *
 * 新增/修改文案时只需要改这一个文件，React 岛只接收纯数据 props（保证可序列化 + 无 hydration mismatch）。
 */

export type LandingLocale = 'zh' | 'en';

export const LANDING_LOCALES: LandingLocale[] = ['zh', 'en'];

/** <html lang> 取值 */
export const LANDING_HTML_LANG: Record<LandingLocale, string> = {
	zh: 'zh-CN',
	en: 'en',
};

/** 首页自身路径（用于语言切换 / hreflang） */
export const LANDING_PATHS: Record<LandingLocale, string> = {
	zh: '/',
	en: '/en/',
};

/** 文档路径前缀：中文在根目录，英文在 /en/ 下 */
export const DOCS_PREFIX: Record<LandingLocale, string> = {
	zh: '/',
	en: '/en/',
};

export const GITHUB_URL = 'https://github.com/MiCake/MiCake';
export const NUGET_URL = 'https://www.nuget.org/packages/MiCake.Core';

/** 下载量占位符，由 LandingPage 在构建期用 NuGet 真实数据替换 */
export const DOWNLOADS_TOKEN = '{downloads}';

/** .NET 目标框架占位符，由 LandingPage 在构建期用 NuGet 元数据替换 */
export const DOTNET_TOKEN = '{dotnet}';

export interface Link {
	label: string;
	href: string;
}

export interface ExternalLink extends Link {
	external: boolean;
}

export interface Stat {
	value: string;
	label: string;
}

export interface NavStrings {
	logoHref: string;
	links: Link[];
	themeAria: string;
	menuAria: string;
	githubAria: string;
	githubHref: string;
	/** 切换到另一种语言的首页 */
	langSwitch: {
		href: string;
		label: string;
		ariaLabel: string;
	};
}

export interface HeroStrings {
	badge: string;
	/** 徽章点击后跳转的 NuGet 包主页 */
	badgeHref: string;
	titleLead: string;
	titleAccent: string;
	subtitleBefore: string;
	subtitleHighlight: string;
	subtitleAfter: string;
	ctaPrimary: Link;
	ctaSecondary: ExternalLink;
	stats: Stat[];
	scrollHint: string;
}

export interface FeatureItem {
	id: string;
	title: string;
	description: string;
	icon: string;
	size: 'large' | 'medium' | 'small';
	color: string;
}

export interface FeaturesStrings {
	badge: string;
	title: string;
	description: string;
	/** 大卡片底部的 DDD 模式标签 */
	patterns: string[];
	items: FeatureItem[];
}

export interface CodeStrings {
	badge: string;
	title: string;
	description: string;
	tabLabel: string;
	tabIcon: string;
	language: string;
	code: string;
	copyAria: string;
}

export interface CtaStrings {
	title: string;
	description: string;
	primary: Link & { icon: string };
	secondary: Link & { icon: string };
}

export interface FooterStrings {
	tagline: string;
	headings: {
		docs: string;
		resources: string;
		community: string;
	};
	docs: Link[];
	resources: Link[];
	community: ExternalLink[];
	copyright: string;
	madeWith: string;
}

export interface PageStrings {
	meta: {
		title: string;
		description: string;
	};
	nav: NavStrings;
	hero: HeroStrings;
	features: FeaturesStrings;
	code: CodeStrings;
	cta: CtaStrings;
	footer: FooterStrings;
}

/** 首页命令行示例（中英文共用，属于真实终端输出） */
const TERMINAL_CODE = `❯ dotnet new install MiCake.Templates
  Creating project...
❯ dotnet new micake-webapi -n YourProjectName
❯ cd YourProjectName
❯ dotnet run

  Building...
  🍰 MiCake initialized!
  Now listening on: https://localhost:port
  [Done] MiCake app is ready! ✨`;

/** 构建期填充版本号，避免在字典里写死 */
const VERSION_TOKEN = '{version}';

function buildNav(locale: LandingLocale): NavStrings {
	const base = DOCS_PREFIX[locale];
	const isZh = locale === 'zh';
	const other: LandingLocale = isZh ? 'en' : 'zh';

	return {
		logoHref: LANDING_PATHS[locale],
		links: [
			{ label: isZh ? '文档' : 'Docs', href: `${base}getting-started/introduction/` },
		],
		themeAria: isZh ? '切换主题' : 'Toggle theme',
		menuAria: isZh ? '菜单' : 'Menu',
		githubAria: 'GitHub',
		githubHref: GITHUB_URL,
		langSwitch: {
			href: LANDING_PATHS[other],
			label: isZh ? 'EN' : '中文',
			ariaLabel: isZh ? 'Switch to English' : '切换到简体中文',
		},
	};
}

function buildHero(locale: LandingLocale): HeroStrings {
	const base = DOCS_PREFIX[locale];
	const isZh = locale === 'zh';

	if (isZh) {
		return {
			badge: `v${VERSION_TOKEN} 现已发布`,
			badgeHref: NUGET_URL,
			titleLead: '为 .NET 精心烘焙的',
			titleAccent: '开发体验',
			subtitleBefore: '轻量级 .NET 领域驱动设计工具包。内置经过实战检验的',
			subtitleHighlight: 'DDD 模式',
			subtitleAfter: '、自动审计与模块化架构，助你更快交付。',
			ctaPrimary: { label: '快速开始', href: `${base}getting-started/quick-start/` },
			ctaSecondary: { label: '在 GitHub 上加星', href: GITHUB_URL, external: true },
			stats: [
				{ value: DOWNLOADS_TOKEN, label: '下载量' },
				{ value: '100%', label: '开源' },
				{ value: DOTNET_TOKEN, label: '已就绪' },
			],
			scrollHint: '向下滚动探索',
		};
	}

	return {
		badge: `v${VERSION_TOKEN} Now Available`,
		badgeHref: NUGET_URL,
		titleLead: 'Baked for',
		titleAccent: '.NET Experience',
		subtitleBefore: 'A lightweight Domain-Driven Design toolkit for .NET. Ship faster with battle-tested',
		subtitleHighlight: 'DDD patterns',
		subtitleAfter: ', auto-audit, and modular architecture.',
		ctaPrimary: { label: 'Get Started', href: `${base}getting-started/quick-start/` },
		ctaSecondary: { label: 'Star on GitHub', href: GITHUB_URL, external: true },
		stats: [
			{ value: DOWNLOADS_TOKEN, label: 'Downloads' },
			{ value: '100%', label: 'Open Source' },
			{ value: DOTNET_TOKEN, label: 'Ready' },
		],
		scrollHint: 'Scroll to explore',
	};
}

function buildFeatures(locale: LandingLocale): FeaturesStrings {
	const isZh = locale === 'zh';

	return {
		badge: isZh ? '核心特性' : 'FEATURES',
		title: isZh ? '你所需的一切' : 'Everything you need',
		description: isZh
			? '一套完整的工具包，让你自信地构建领域驱动的 .NET 应用。'
			: 'A complete toolkit for building domain-driven .NET applications with confidence.',
		patterns: isZh
			? ['聚合根', '实体', '值对象', '仓储', '领域事件']
			: ['Aggregate', 'Entity', 'Value Object', 'Repository', 'Domain Event'],
		items: [
			{
				id: 'ddd',
				title: isZh ? 'DDD 战术模式' : 'DDD Tactical Patterns',
				description: isZh
					? '原生支持聚合根、实体、值对象、领域事件与仓储模式。构建能随业务演进的富领域模型。'
					: 'First-class support for Aggregate, Entity, Value Object, Domain Event, and Repository patterns. Build rich domain models that evolve with your business.',
				icon: '🏗️',
				size: 'large',
				color: 'var(--brand-primary)',
			},
			{
				id: 'non-intrusive',
				title: isZh ? '非侵入式' : 'Non-Intrusive',
				description: isZh
					? '以最少的配置即插即用于 ASP.NET Core，不强制继承，也没有魔法约定。'
					: 'Plug & play into ASP.NET Core with minimal configuration. No forced inheritance or magic conventions.',
				icon: '🔌',
				size: 'medium',
				color: 'var(--brand-secondary)',
			},
			{
				id: 'modular',
				title: isZh ? '模块化设计' : 'Modular Design',
				description: isZh
					? '按需取用。每个功能独立打包，让应用保持精简。'
					: 'Use only what you need. Each feature is independently packaged so your app stays lean.',
				icon: '📦',
				size: 'medium',
				color: '#F97316',
			},
			{
				id: 'audit',
				title: isZh ? '自动审计' : 'Auto Audit',
				description: isZh
					? '自动记录 CreatedAt、ModifiedBy 等审计信息，并内置软删除支持。'
					: 'Automatic tracking of CreatedAt, ModifiedBy, and more. Soft delete support included.',
				icon: '📋',
				size: 'small',
				color: 'var(--brand-primary)',
			},
			{
				id: 'events',
				title: isZh ? '领域事件' : 'Domain Events',
				description: isZh
					? '借助强大的事件分发机制解耦领域逻辑。'
					: 'Decouple your domain logic with powerful event dispatching.',
				icon: '📡',
				size: 'small',
				color: 'var(--brand-secondary)',
			},
		],
	};
}

function buildCode(locale: LandingLocale): CodeStrings {
	const isZh = locale === 'zh';

	return {
		badge: isZh ? '代码体验' : 'CODE EXPERIENCE',
		title: isZh ? '简洁 · 清爽 · 优雅' : 'Simple. Clean. Elegant.',
		description: isZh ? '用稳健的模板即刻启动你的项目。' : 'Launch your project instantly with a robust template.',
		tabLabel: isZh ? '终端' : 'Terminal',
		tabIcon: '⚡',
		language: 'bash',
		code: TERMINAL_CODE,
		copyAria: isZh ? '复制代码' : 'Copy code',
	};
}

function buildCta(locale: LandingLocale): CtaStrings {
	const base = DOCS_PREFIX[locale];
	const isZh = locale === 'zh';

	return {
		title: isZh ? '准备好烘焙点惊艳的东西了吗？' : 'Ready to bake something amazing?',
		description: isZh
			? '加入全球正在用 MiCake 构建更好 .NET 应用的开发者行列。'
			: 'Join developers worldwide building better .NET applications with MiCake.',
		primary: { label: isZh ? '阅读文档' : 'Read the Docs', href: `${base}getting-started/quick-start/`, icon: '📚' },
		secondary: { label: isZh ? '在 GitHub 上加星' : 'Star on GitHub', href: GITHUB_URL, icon: 'GitHub' },
	};
}

function buildFooter(locale: LandingLocale): FooterStrings {
	const base = DOCS_PREFIX[locale];
	const isZh = locale === 'zh';

	return {
		tagline: isZh
			? '为追求速度与优雅的 .NET 开发者打造的轻量级 DDD 工具包。'
			: 'A lightweight DDD toolkit for .NET developers who demand speed and elegance.',
		headings: {
			docs: isZh ? '文档' : 'Documentation',
			resources: isZh ? '资源' : 'Resources',
			community: isZh ? '社区' : 'Community',
		},
		docs: [
			{ label: isZh ? '快速开始' : 'Quick Start', href: `${base}getting-started/quick-start/` },
			{ label: isZh ? '核心概念' : 'Core Concepts', href: `${base}getting-started/core-concepts/` },
			{ label: isZh ? 'MiCake 简介' : 'Introduction', href: `${base}getting-started/introduction/` },
		],
		resources: [
			{ label: isZh ? '实体' : 'Entity', href: `${base}domain-driven/entity/` },
			{ label: isZh ? '聚合根' : 'Aggregate Root', href: `${base}domain-driven/aggregate-root/` },
			{ label: isZh ? '仓储' : 'Repository', href: `${base}domain-driven/repository/` },
		],
		community: [
			{ label: 'GitHub', href: GITHUB_URL, external: true },
			{ label: isZh ? '问题反馈' : 'Issues', href: `${GITHUB_URL}/issues`, external: true },
			{ label: isZh ? '讨论' : 'Discussions', href: `${GITHUB_URL}/discussions`, external: true },
		],
		copyright: isZh ? '基于 MIT 许可证发布。' : 'Released under the MIT License.',
		madeWith: isZh ? '用 💛 为 .NET 社区打造' : 'Made with 💛 for the .NET community',
	};
}

/** 取指定语言的全部首页文案（版本号/下载量仍是占位符，由调用方替换） */
export function getPageStrings(locale: LandingLocale): PageStrings {
	const isZh = locale === 'zh';

	return {
		meta: {
			title: isZh
				? 'MiCake - 轻量级 .NET 领域驱动设计框架'
				: 'MiCake - Lightweight DDD Framework for .NET',
			description: isZh
				? 'MiCake 是一个轻量级的 .NET 领域驱动设计工具包，提供 DDD 战术模式、自动审计、软删除等能力。'
				: 'MiCake is a lightweight Domain-Driven Design toolkit for .NET, providing DDD tactical patterns, auto-audit, soft delete, and more.',
		},
		nav: buildNav(locale),
		hero: buildHero(locale),
		features: buildFeatures(locale),
		code: buildCode(locale),
		cta: buildCta(locale),
		footer: buildFooter(locale),
	};
}

/** 版本徽章文案：填充 {version} */
export function formatVersionBadge(locale: LandingLocale, version: string): string {
	return buildHero(locale).badge.replace(VERSION_TOKEN, version);
}

/** 下载量展示：千分位分隔；无数据时回退为站点原有文案 */
export function formatDownloads(locale: LandingLocale, totalDownloads: number): string {
	if (!Number.isFinite(totalDownloads) || totalDownloads <= 0) {
		return '10K+';
	}
	return new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US').format(totalDownloads);
}

/**
 * NuGet 目标框架 → 首页展示值
 * net10.0 → .NET 10（.NET 5+ 只显示主版本）；net48 → .NET Framework 4.8；无法解析时回退 .NET 10
 */
export function formatDotNetVersion(targetFramework: string): string {
	const match = /^net(\d+)\.(\d+)$/.exec(targetFramework);
	if (!match) return '.NET 10';
	const major = Number.parseInt(match[1], 10);
	if (major >= 5) return `.NET ${major}`;
	return `.NET Framework ${major}.${match[2]}`;
}
