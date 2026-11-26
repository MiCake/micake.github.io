/**
 * NuGet 包信息（MiCake.Core 的最新正式版版本号、下载量、目标框架）构建期抓取
 *
 * 站点是纯静态的（GitHub Pages），因此无法在运行时读 NuGet —— 改由构建期抓取：
 *   1. 命中本地缓存（.cache/nuget-package.json，默认 1 小时）直接返回；
 *   2. 否则请求 NuGet Registration API，过滤掉 preview/ci 等预发布版本，取最高正式版；
 *   3. 网络异常时回退到过期缓存，仍然失败则使用 FALLBACK，绝不阻断构建。
 *
 * 版本更新若想「零提交」生效，依赖 `.github/workflows/deploy.yml` 中的每日 cron 重建。
 */
import fs from 'node:fs';
import path from 'node:path';

export interface PackageInfo {
	/** 包 ID */
	id: string;
	/** 最新正式版版本号，如 10.0.0 */
	version: string;
	/** 累计下载量（取不到时为 0） */
	totalDownloads: number;
	/** 该版本的目标框架（取自 NuGet 依赖组，如 net10.0；取不到时为空串） */
	targetFramework: string;
	/** 数据来源，便于排查构建日志 */
	source: 'network' | 'cache' | 'fallback';
	/** 数据获取时间（ISO 字符串，fallback 时为空串） */
	fetchedAt: string;
}

const PACKAGE_ID = 'MiCake.Core';

/** Registration API：索引可能分页，单个条目带 listed 标记，可精确过滤下架版本 */
const REGISTRATION_URL = 'https://api.nuget.org/v3/registration5-gz-semver2/micake.core/index.json';
/** Search API：提供 totalDownloads（与 FlatContainer 相比仅此接口带下载量） */
const SEARCH_URL =
	'https://azuresearch-usnc.nuget.org/query?q=packageid:MiCake.Core&prerelease=false&semVerLevel=2.0.0';

/** 网络不可用时的兜底版本（即当前 NuGet 上的最新正式版） */
const FALLBACK_VERSION = '10.0.0';

/** 缓存有效期：1 小时；CI 每日重建时会自然过期并重新抓取 */
const CACHE_TTL_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;

/** 缓存文件按包 ID 区分，切换包时不会误用旧数据 */
const CACHE_FILE = path.join(process.cwd(), '.cache', 'nuget-micake-core.json');

const FALLBACK_INFO: PackageInfo = {
	id: PACKAGE_ID,
	version: FALLBACK_VERSION,
	totalDownloads: 0,
	targetFramework: 'net10.0',
	source: 'fallback',
	fetchedAt: '',
};

/** 正式版版本号形如 10.0.0（不含 -preview / -ci 等后缀） */
function isStableVersion(version: string | undefined): version is string {
	return typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version);
}

function compareVersions(a: string, b: string): number {
	const pa = a.split('.').map((n) => Number.parseInt(n, 10));
	const pb = b.split('.').map((n) => Number.parseInt(n, 10));
	for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
		const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
		if (diff !== 0) return diff;
	}
	return 0;
}

async function fetchJson<T>(url: string): Promise<T> {
	const response = await fetch(url, {
		headers: {
			Accept: 'application/json',
			'User-Agent': 'micake-site-build',
		},
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
	});
	if (!response.ok) {
		throw new Error(`GET ${url} -> HTTP ${response.status}`);
	}
	return (await response.json()) as T;
}

interface CatalogEntry {
	version?: string;
	listed?: boolean;
	/** 依赖组，每条带一个目标框架（如 net10.0） */
	dependencyGroups?: Array<{ targetFramework?: string }>;
}

interface RegistrationLeaf {
	catalogEntry?: CatalogEntry;
}

interface RegistrationPage {
	/** 内联条目；为空时需要按 `@id` 再取一页 */
	items?: RegistrationLeaf[];
	'@id'?: string;
}

interface RegistrationIndex {
	items?: RegistrationPage[];
}

/** 从依赖组里挑一个最能代表目标框架的值：优先 .NET 5+ 的 netX.Y */
function pickTargetFramework(entry?: CatalogEntry): string {
	const frameworks = (entry?.dependencyGroups ?? [])
		.map((group) => group.targetFramework)
		.filter((framework): framework is string => typeof framework === 'string' && framework.length > 0);
	return frameworks.find((framework) => /^net\d+\.\d+$/.test(framework)) ?? frameworks[0] ?? '';
}

interface StableRelease {
	version: string;
	targetFramework: string;
}

/** 从 Registration API 取「已上架」的最新正式版（含目标框架） */
async function fetchLatestStable(): Promise<StableRelease | null> {
	const index = await fetchJson<RegistrationIndex>(REGISTRATION_URL);
	const pages = index.items ?? [];
	const leaves: RegistrationLeaf[] = [];

	for (const page of pages) {
		if (Array.isArray(page.items)) {
			leaves.push(...page.items);
		} else if (page['@id']) {
			// 版本过多时 NuGet 会分页，需要按 @id 拉取完整条目
			const detail = await fetchJson<{ items?: RegistrationLeaf[] }>(page['@id']);
			leaves.push(...(detail.items ?? []));
		}
	}

	const releases = leaves
		.filter((leaf) => leaf.catalogEntry?.listed !== false)
		.filter((leaf) => isStableVersion(leaf.catalogEntry?.version))
		.map((leaf) => ({
			version: leaf.catalogEntry!.version!,
			targetFramework: pickTargetFramework(leaf.catalogEntry),
		}))
		.sort((a, b) => compareVersions(b.version, a.version));

	return releases[0] ?? null;
}

/** 下载量取不到不影响版本展示 */
async function fetchTotalDownloads(): Promise<number> {
	try {
		const result = await fetchJson<{ data?: Array<{ totalDownloads?: number }> }>(SEARCH_URL);
		return result.data?.[0]?.totalDownloads ?? 0;
	} catch {
		return 0;
	}
}

function readCache(): PackageInfo | null {
	try {
		if (!fs.existsSync(CACHE_FILE)) return null;
		const parsed = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8')) as Partial<PackageInfo>;
		// 缓存来自其他包（切换包 ID 后）则视为未命中
		if (parsed.id !== PACKAGE_ID) return null;
		if (!isStableVersion(parsed.version)) return null;
		return {
			id: PACKAGE_ID,
			version: parsed.version,
			totalDownloads: typeof parsed.totalDownloads === 'number' ? parsed.totalDownloads : 0,
			targetFramework: typeof parsed.targetFramework === 'string' ? parsed.targetFramework : '',
			source: 'cache',
			fetchedAt: typeof parsed.fetchedAt === 'string' ? parsed.fetchedAt : '',
		};
	} catch {
		return null;
	}
}

function writeCache(info: PackageInfo): void {
	try {
		fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
		fs.writeFileSync(CACHE_FILE, JSON.stringify(info, null, 2), 'utf-8');
	} catch (error) {
		console.warn(`[nuget] 缓存写入失败：${(error as Error).message}`);
	}
}

function isCacheFresh(info: PackageInfo): boolean {
	if (!info.fetchedAt) return false;
	const age = Date.now() - Date.parse(info.fetchedAt);
	return Number.isFinite(age) && age >= 0 && age < CACHE_TTL_MS;
}

async function resolvePackageInfo(): Promise<PackageInfo> {
	const cached = readCache();
	const forceRefresh = process.env.NUGET_REFRESH === '1';

	if (cached && isCacheFresh(cached) && !forceRefresh) {
		return cached;
	}

	try {
		const latest = await fetchLatestStable();
		if (!latest) {
			throw new Error('未找到正式版版本号');
		}
		const info: PackageInfo = {
			id: PACKAGE_ID,
			version: latest.version,
			totalDownloads: await fetchTotalDownloads(),
			targetFramework: latest.targetFramework,
			source: 'network',
			fetchedAt: new Date().toISOString(),
		};
		writeCache(info);
		return info;
	} catch (error) {
		console.warn(`[nuget] 抓取失败，使用本地降级数据：${(error as Error).message}`);
		if (cached) return cached;
		return FALLBACK_INFO;
	}
}

let pending: Promise<PackageInfo> | null = null;

/**
 * 获取 MiCake 包信息（同一次构建内只请求一次）。
 * 任何异常都会降级为缓存或固定版本，不会中断构建。
 */
export function getPackageInfo(): Promise<PackageInfo> {
	if (!pending) {
		pending = resolvePackageInfo().catch(() => FALLBACK_INFO);
	}
	return pending;
}
