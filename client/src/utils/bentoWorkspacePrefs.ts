export type BentoRoleScope = 'admin' | 'teacher';
export type BentoLayoutMode = 'smart' | 'manual';
export type BentoCardSizeTier = 'sm' | 'md' | 'lg' | 'xl';

export interface BentoWorkspacePrefs {
    v: 1;
    mode: BentoLayoutMode;
    order: string[];
    clicks: Record<string, number>;
    sizes: Record<string, BentoCardSizeTier>;
    updatedAt?: number;
}

export interface BentoPackableDescriptor {
    id: string;
    defaultWeight?: BentoCardSizeTier;
}

export interface PackedBentoCardItem {
    id: string;
    tier: BentoCardSizeTier;
    clicks: number;
    priorityRank: number;
    isTopPriority: boolean;
    /** Desktop 24-column span (every row sums to exactly 24 for 100% flush outer edges) */
    colSpan24: number;
    /** Tablet 12-column span (every row sums to exactly 12) */
    colSpan12Tablet: number;
    /** Mobile 2-column span (1 for paired small cards, 2 otherwise) */
    colSpan2Mobile: 1 | 2;
    rowIndex: number;
}

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 365 days

/**
 * Distinct target widths on a 24-column desktop grid:
 * - sm ('S'): ~5 cols (~21% width — 4 to 5 small cards per row)
 * - md ('M'): ~8 cols (~33% width — 3 medium cards per row)
 * - lg ('L'): ~12 cols (~50% width — 2 large cards per row)
 * - xl ('XL'): ~16 cols (~67%+ width — hero card + companion, or full row)
 */
const TIER_TARGET_24: Record<BentoCardSizeTier, number> = {
    sm: 5,
    md: 8,
    lg: 12,
    xl: 16
};

const TIER_MIN_24: Record<BentoCardSizeTier, number> = {
    sm: 4,
    md: 6,
    lg: 9,
    xl: 14
};

const TIER_MAX_24: Record<BentoCardSizeTier, number> = {
    sm: 7,
    md: 11,
    lg: 15,
    xl: 24
};

const TIER_CYCLE: BentoCardSizeTier[] = ['sm', 'md', 'lg', 'xl'];

function sanitizeScopeKey(userId: string): string {
    return (userId || 'anon').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
}

function getCookieKey(scope: BentoRoleScope, userId: string): string {
    return `fr_bento_${scope}_v1_${sanitizeScopeKey(userId)}`;
}

function readRawCookie(name: string): string | null {
    if (typeof document === 'undefined') return null;
    try {
        const prefix = `${encodeURIComponent(name)}=`;
        const parts = document.cookie ? document.cookie.split('; ') : [];
        for (const part of parts) {
            if (part.startsWith(prefix)) {
                return decodeURIComponent(part.slice(prefix.length));
            }
        }
    } catch {
        // Ignore cookie parsing errors
    }
    return null;
}

function writeRawCookie(name: string, value: string): void {
    if (typeof document === 'undefined') return;
    try {
        const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:';
        const secureAttr = isSecure ? '; Secure' : '';
        document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; Path=/; Max-Age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax${secureAttr}`;
    } catch {
        // Ignore cookie write errors
    }
}

export function createDefaultBentoPrefs(defaultIds: string[]): BentoWorkspacePrefs {
    return {
        v: 1,
        mode: 'smart',
        order: [...defaultIds],
        clicks: {},
        sizes: {}
    };
}

export function sanitizeBentoWorkspacePrefs(
    parsed: Partial<BentoWorkspacePrefs> | null | undefined,
    defaultIds: string[]
): BentoWorkspacePrefs {
    const fallback = createDefaultBentoPrefs(defaultIds);
    if (!parsed || typeof parsed !== 'object') return fallback;

    const validSet = new Set(defaultIds);
    const mode: BentoLayoutMode = parsed.mode === 'manual' ? 'manual' : 'smart';

    const savedOrder = Array.isArray(parsed.order)
        ? parsed.order.filter((id): id is string => typeof id === 'string' && validSet.has(id))
        : [];
    const seen = new Set(savedOrder);
    const mergedOrder = [...savedOrder, ...defaultIds.filter(id => !seen.has(id))];

    const clicks: Record<string, number> = {};
    if (parsed.clicks && typeof parsed.clicks === 'object') {
        for (const [id, val] of Object.entries(parsed.clicks)) {
            if (validSet.has(id) && typeof val === 'number' && Number.isFinite(val) && val > 0) {
                clicks[id] = Math.min(9999, Math.floor(val));
            }
        }
    }

    const sizes: Record<string, BentoCardSizeTier> = {};
    if (parsed.sizes && typeof parsed.sizes === 'object') {
        for (const [id, tier] of Object.entries(parsed.sizes)) {
            if (validSet.has(id) && (tier === 'sm' || tier === 'md' || tier === 'lg' || tier === 'xl')) {
                sizes[id] = tier;
            }
        }
    }

    const updatedAt = typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) && parsed.updatedAt > 0
        ? Math.floor(parsed.updatedAt)
        : undefined;

    return {
        v: 1,
        mode,
        order: mergedOrder,
        clicks,
        sizes,
        ...(updatedAt ? { updatedAt } : {})
    };
}

export function hasCustomBentoPrefs(prefs: BentoWorkspacePrefs): boolean {
    return (
        prefs.mode === 'manual' ||
        Object.keys(prefs.sizes).length > 0 ||
        Object.keys(prefs.clicks).length > 0
    );
}

export function readBentoWorkspacePrefs(
    scope: BentoRoleScope,
    userId: string,
    defaultIds: string[]
): BentoWorkspacePrefs {
    const fallback = createDefaultBentoPrefs(defaultIds);
    if (typeof window === 'undefined') return fallback;

    const key = getCookieKey(scope, userId);
    const raw = readRawCookie(key) ?? (() => {
        try {
            return window.localStorage.getItem(key);
        } catch {
            return null;
        }
    })();

    if (!raw) return fallback;

    try {
        const parsed = JSON.parse(raw) as Partial<BentoWorkspacePrefs>;
        return sanitizeBentoWorkspacePrefs(parsed, defaultIds);
    } catch {
        return fallback;
    }
}

export function writeBentoWorkspacePrefs(
    scope: BentoRoleScope,
    userId: string,
    prefs: BentoWorkspacePrefs
): void {
    if (typeof window === 'undefined') return;
    const key = getCookieKey(scope, userId);
    const serialized = JSON.stringify(prefs);
    writeRawCookie(key, serialized);
    try {
        window.localStorage.setItem(key, serialized);
    } catch {
        // Ignore storage quota errors
    }
}

export function cycleBentoSizeTier(current: BentoCardSizeTier): BentoCardSizeTier {
    const idx = TIER_CYCLE.indexOf(current);
    return TIER_CYCLE[(idx + 1) % TIER_CYCLE.length];
}

interface ResolvedCardNode {
    id: string;
    tier: BentoCardSizeTier;
    target: number;
    clicks: number;
    priorityRank: number;
    isTopPriority: boolean;
}

/**
 * Group resolved items into rows based on actual target widths (24-col budget)
 * so 'sm' cards genuinely pack 4-5 per row (~20-25% width) and 'xl' cards claim
 * 65-100% width instead of colliding with 'lg' or 'md'.
 */
function buildWeightDrivenRows(items: ResolvedCardNode[]): ResolvedCardNode[][] {
    if (items.length === 0) return [];

    const rows: ResolvedCardNode[][] = [];
    let currentRow: ResolvedCardNode[] = [];
    let currentSum = 0;

    for (const item of items) {
        const nextSum = currentSum + item.target;
        const maxCardsInRow = currentRow.every(r => r.tier === 'sm') && item.tier === 'sm' ? 5 : 4;

        if (
            currentRow.length > 0 &&
            (currentRow.length >= maxCardsInRow || nextSum > 26)
        ) {
            rows.push(currentRow);
            currentRow = [item];
            currentSum = item.target;
        } else {
            currentRow.push(item);
            currentSum = nextSum;
        }
    }
    if (currentRow.length > 0) {
        rows.push(currentRow);
    }

    // Rebalance trailing sparse row so a lone 'sm' or 'md' card at the end isn't stretched across all 24 cols
    if (rows.length >= 2) {
        const lastIdx = rows.length - 1;
        const tail = rows[lastIdx];
        const prev = rows[lastIdx - 1];
        const tailSum = tail.reduce((s, x) => s + x.target, 0);
        const prevSum = prev.reduce((s, x) => s + x.target, 0);

        if (tail.length === 1 && tail[0].tier !== 'xl') {
            if (prev.length <= 4 && prevSum + tailSum <= 29) {
                // Merge into previous row
                prev.push(...tail);
                rows.pop();
            } else if (prev.length >= 3) {
                // Pull one item down from previous row so tail has 2 cards
                const moved = prev.pop()!;
                tail.unshift(moved);
            }
        } else if (tailSum <= 11 && prev.length >= 4) {
            // Pull one card from a 4-5 card previous row so two 'sm' cards become 3 cards instead of 12+12
            const moved = prev.pop()!;
            tail.unshift(moved);
        }
    }

    return rows;
}

function computeInternalSeams(spans: number[]): Set<number> {
    const seams = new Set<number>();
    let acc = 0;
    for (let i = 0; i < spans.length - 1; i++) {
        acc += spans[i];
        seams.add(acc);
    }
    return seams;
}

function distributeRowSpans24(
    row: ResolvedCardNode[],
    rowIndex: number,
    prevSeams: Set<number>
): number[] {
    const n = row.length;
    if (n === 0) return [];
    if (n === 1) return [24];

    // Add gentle organic variance only among equal-tier neighbors so inner seams stagger naturally
    const weights = row.map((item, idx) => {
        const base = item.target;
        const allSameTier = row.every(r => r.tier === item.tier);
        if (!allSameTier) return base;
        if (n === 2) {
            return (rowIndex + idx) % 2 === 0 ? base - 1.2 : base + 1.2;
        }
        if (n === 3) {
            const offsets = rowIndex % 2 === 0 ? [-1.1, 1.4, -0.3] : [1.3, -1.1, -0.2];
            return base + offsets[idx];
        }
        const offsets4 = rowIndex % 2 === 0 ? [-0.8, 0.9, -0.6, 0.5] : [0.8, -0.7, 0.6, -0.7];
        return base + offsets4[idx % offsets4.length];
    });

    const minCols = row.map(r => (n >= 5 ? 4 : Math.min(TIER_MIN_24[r.tier], Math.floor(24 / n))));
    const maxCols = row.map(r => Math.max(TIER_MAX_24[r.tier], Math.ceil(24 / n) + 3));

    const weightSum = weights.reduce((s, w) => s + w, 0) || n;
    const raw = weights.map(w => (w / weightSum) * 24);
    const spans = raw.map((v, i) => Math.max(minCols[i], Math.min(maxCols[i], Math.round(v))));

    let diff = 24 - spans.reduce((s, v) => s + v, 0);
    let guard = 0;
    while (diff !== 0 && guard < 48) {
        guard += 1;
        if (diff > 0) {
            let bestIdx = -1;
            let bestScore = -Infinity;
            for (let i = 0; i < n; i++) {
                const cap = guard > 24 ? 24 - (n - 1) * 4 : maxCols[i];
                if (spans[i] < cap) {
                    const score = raw[i] - spans[i] + weights[i] * 0.02;
                    if (score > bestScore) {
                        bestScore = score;
                        bestIdx = i;
                    }
                }
            }
            if (bestIdx === -1) break;
            spans[bestIdx] += 1;
            diff -= 1;
        } else {
            let bestIdx = -1;
            let bestScore = -Infinity;
            for (let i = 0; i < n; i++) {
                const floor = guard > 24 ? 4 : minCols[i];
                if (spans[i] > floor) {
                    const score = spans[i] - raw[i];
                    if (score > bestScore) {
                        bestScore = score;
                        bestIdx = i;
                    }
                }
            }
            if (bestIdx === -1) break;
            spans[bestIdx] -= 1;
            diff += 1;
        }
    }

    // Stagger seams relative to previous row so vertical lines don't stack directly
    if (prevSeams.size > 0 && n >= 2) {
        const currentSeams = computeInternalSeams(spans);
        if ([...currentSeams].some(s => prevSeams.has(s))) {
            for (let i = 0; i < n - 1; i++) {
                for (const delta of [1, -1, 2, -2]) {
                    const a = spans[i] + delta;
                    const b = spans[i + 1] - delta;
                    if (a >= minCols[i] && a <= maxCols[i] && b >= minCols[i + 1] && b <= maxCols[i + 1]) {
                        const next = [...spans];
                        next[i] = a;
                        next[i + 1] = b;
                        const testSeams = computeInternalSeams(next);
                        if (![...testSeams].some(s => prevSeams.has(s))) {
                            spans[i] = a;
                            spans[i + 1] = b;
                            return spans;
                        }
                    }
                }
            }
        }
    }

    return spans;
}

function distributeTabletSpans12(spans24: number[]): number[] {
    const n = spans24.length;
    if (n === 0) return [];
    if (n === 1) return [12];
    if (n >= 5) {
        // On narrower tablets, 5 small cards wrap cleanly as 3+2 summing to 12+12
        return [4, 4, 4, 6, 6].slice(0, n);
    }

    const spans12 = spans24.map(s => Math.max(3, Math.min(9, Math.round(s / 2))));
    let diff = 12 - spans12.reduce((a, b) => a + b, 0);
    let idx = 0;
    let guard = 0;
    while (diff !== 0 && guard < 24) {
        guard += 1;
        const i = idx % n;
        if (diff > 0 && spans12[i] < 9) {
            spans12[i] += 1;
            diff -= 1;
        } else if (diff < 0 && spans12[i] > 2) {
            spans12[i] -= 1;
            diff += 1;
        }
        idx += 1;
    }
    return spans12;
}

export function packBentoMosaicCards(
    descriptors: BentoPackableDescriptor[],
    prefs: BentoWorkspacePrefs
): PackedBentoCardItem[] {
    if (descriptors.length === 0) return [];

    const descriptorMap = new Map(descriptors.map(d => [d.id, d]));
    const baseOrder = prefs.order.filter(id => descriptorMap.has(id));
    for (const d of descriptors) {
        if (!baseOrder.includes(d.id)) baseOrder.push(d.id);
    }

    const orderedIds = [...baseOrder];
    if (prefs.mode === 'smart') {
        const originalIndex = new Map(baseOrder.map((id, idx) => [id, idx]));
        orderedIds.sort((a, b) => {
            const clicksA = prefs.clicks[a] || 0;
            const clicksB = prefs.clicks[b] || 0;
            if (clicksB !== clicksA) return clicksB - clicksA;
            const defaultA = TIER_TARGET_24[descriptorMap.get(a)?.defaultWeight || 'md'];
            const defaultB = TIER_TARGET_24[descriptorMap.get(b)?.defaultWeight || 'md'];
            if (defaultB !== defaultA) return defaultB - defaultA;
            return (originalIndex.get(a) ?? 0) - (originalIndex.get(b) ?? 0);
        });
    }

    const rankedByUsage = [...orderedIds].sort((a, b) => {
        const ca = prefs.clicks[a] || 0;
        const cb = prefs.clicks[b] || 0;
        if (cb !== ca) return cb - ca;
        return orderedIds.indexOf(a) - orderedIds.indexOf(b);
    });
    const usageRankMap = new Map(rankedByUsage.map((id, idx) => [id, idx]));
    const maxClicks = Math.max(0, ...Object.values(prefs.clicks));

    const resolvedNodes: ResolvedCardNode[] = orderedIds.map((id, idx) => {
        const desc = descriptorMap.get(id)!;
        const explicitTier = prefs.sizes[id];
        const clicks = prefs.clicks[id] || 0;
        const usageRank = usageRankMap.get(id) ?? idx;

        let tier: BentoCardSizeTier;
        if (explicitTier) {
            tier = explicitTier;
        } else if (prefs.mode === 'smart') {
            if (maxClicks > 0) {
                if (usageRank === 0) tier = 'xl';
                else if (usageRank <= 2) tier = 'lg';
                else if (usageRank <= Math.floor(orderedIds.length * 0.55)) tier = 'md';
                else tier = 'sm';
            } else {
                tier = desc.defaultWeight || (idx === 0 ? 'xl' : idx === 1 ? 'lg' : idx >= orderedIds.length - 3 ? 'sm' : 'md');
            }
        } else {
            tier = desc.defaultWeight || 'md';
        }

        return {
            id,
            tier,
            target: TIER_TARGET_24[tier],
            clicks,
            priorityRank: usageRank + 1,
            isTopPriority: usageRank < 2 && clicks > 0
        };
    });

    const rows = buildWeightDrivenRows(resolvedNodes);
    const packed: PackedBentoCardItem[] = [];
    let prevSeams = new Set<number>();

    // Determine mobile 2-col pairing for adjacent 'sm' cards
    const mobileSpans = new Map<string, 1 | 2>();
    let mIdx = 0;
    while (mIdx < resolvedNodes.length) {
        if (
            resolvedNodes[mIdx].tier === 'sm' &&
            mIdx + 1 < resolvedNodes.length &&
            resolvedNodes[mIdx + 1].tier === 'sm'
        ) {
            mobileSpans.set(resolvedNodes[mIdx].id, 1);
            mobileSpans.set(resolvedNodes[mIdx + 1].id, 1);
            mIdx += 2;
        } else {
            mobileSpans.set(resolvedNodes[mIdx].id, 2);
            mIdx += 1;
        }
    }

    rows.forEach((row, rowIndex) => {
        const spans24 = distributeRowSpans24(row, rowIndex, prevSeams);
        prevSeams = computeInternalSeams(spans24);
        const spans12Tablet = distributeTabletSpans12(spans24);

        row.forEach((node, idx) => {
            packed.push({
                id: node.id,
                tier: node.tier,
                clicks: node.clicks,
                priorityRank: node.priorityRank,
                isTopPriority: node.isTopPriority,
                colSpan24: spans24[idx],
                colSpan12Tablet: spans12Tablet[idx],
                colSpan2Mobile: mobileSpans.get(node.id) ?? 2,
                rowIndex
            });
        });
    });

    return packed;
}
