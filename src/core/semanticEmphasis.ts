interface SemanticToken {
  text: string;
  isCjk: boolean;
  start?: number;
  end?: number;
}

const ENGLISH_STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
  "can", "could", "did", "do", "does", "for", "from", "had", "has", "have",
  "he", "her", "here", "hers", "him", "his", "how", "i", "if", "in", "into",
  "is", "it", "its", "me", "might", "my", "no", "not", "of", "on", "or",
  "our", "ours", "she", "should", "so", "than", "that", "the", "their",
  "theirs", "them", "there", "these", "they", "this", "those", "to", "us",
  "was", "we", "were", "what", "when", "where", "which", "who", "will",
  "with", "without", "would", "you", "your", "yours",
]);

const CHINESE_STOPWORDS = new Set([
  "的", "了", "是", "在", "就", "都", "而", "及", "与", "着", "或", "一个",
  "没有", "我们", "你们", "他们", "她们", "它们", "以及", "并", "对", "为",
  "被", "把", "这", "那", "也", "还", "要", "会",
]);
const CHINESE_STOPWORD_CHARACTERS = new Set(
  Array.from(CHINESE_STOPWORDS).flatMap((word) => Array.from(word)),
);

const TECHNICAL_TERMS = new Set([
  "ai", "api", "app", "css", "dom", "epub", "html", "http", "https", "js",
  "json", "markdown", "obsidian", "pdf", "plugin", "react", "typescript",
  "javascript", "github", "electron", "chatgpt", "codex", "stripe", "resend",
  "twilio", "database", "frontend", "backend", "vibe", "coding", "toggle",
  "系统", "功能", "需求", "开发", "应用", "代码", "编程", "项目", "配置",
  "接口", "服务", "流程", "设计", "测试", "实现", "生成", "处理", "管理",
  "权限", "支付", "语音", "批量", "部署", "插件", "数据库", "模型", "阅读",
  "分词", "强调", "渲染", "组件", "客户端", "服务器",
]);

const NUMBER_ONLY_PATTERN = /^\p{N}+$/u;

function normalizeToken(token: SemanticToken): string {
  const normalized = token.text.toLocaleLowerCase();
  return token.isCjk ? normalized.replace(/们$/u, "") : normalized;
}

function isChineseStopword(normalized: string): boolean {
  return CHINESE_STOPWORDS.has(normalized)
    || Array.from(normalized).every((character) => CHINESE_STOPWORDS.has(character));
}

function isStopword(token: SemanticToken, normalized: string): boolean {
  return token.isCjk
    ? isChineseStopword(normalized)
    : ENGLISH_STOPWORDS.has(normalized);
}

function isUppercaseWord(text: string): boolean {
  const upper = text.toLocaleUpperCase();
  const lower = text.toLocaleLowerCase();
  return upper === text && lower !== text;
}

function isTitleCaseWord(text: string): boolean {
  const first = Array.from(text)[0];
  return Boolean(
    first
    && first.toLocaleUpperCase() === first
    && first.toLocaleLowerCase() !== first,
  );
}

function hasTechnicalShape(text: string, normalized: string): boolean {
  if (TECHNICAL_TERMS.has(normalized)) {
    return true;
  }

  if (/\p{N}/u.test(text) && /\p{L}/u.test(text)) {
    return true;
  }

  if (isUppercaseWord(text) && text.length >= 2) {
    return true;
  }

  return /(?:api|sdk|ui|ux|css|html|js|db|http|sql)$/iu.test(text);
}

function isEligible(token: SemanticToken, normalized: string): boolean {
  if (!normalized || NUMBER_ONLY_PATTERN.test(normalized) || isStopword(token, normalized)) {
    return false;
  }

  const length = Array.from(token.text).length;
  if (
    token.isCjk
    && length === 1
    && CHINESE_STOPWORD_CHARACTERS.has(normalized)
  ) {
    return false;
  }

  return length >= 2 || hasTechnicalShape(token.text, normalized);
}

function scoreToken(
  token: SemanticToken,
  normalized: string,
  frequency: number,
): number {
  const length = Array.from(token.text).length;
  let score = 1;

  if (length >= 5) {
    score += 1;
  }
  if (length >= 8) {
    score += 2;
  }
  if (token.isCjk && length >= 4) {
    score += 1;
  }
  if (hasTechnicalShape(token.text, normalized)) {
    score += 3;
  }
  if (!token.isCjk && isUppercaseWord(token.text)) {
    score += 2;
  } else if (!token.isCjk && isTitleCaseWord(token.text)) {
    score += 1;
  }

  score += 1 / frequency;
  return score;
}

function isNearby(index: number, selected: Set<number>, gap: number): boolean {
  for (const selectedIndex of selected) {
    if (Math.abs(selectedIndex - index) <= gap) {
      return true;
    }
  }

  return false;
}

export function selectSemanticTokenIndexes(
  tokens: SemanticToken[],
  density = 0.25,
  semanticScores?: Array<{ start: number; end: number; score: number }>,
): Set<number> {
  if (tokens.length === 0) {
    return new Set();
  }

  const frequency = new Map<string, number>();
  const candidates: Array<{ index: number; normalized: string; score: number }> = [];

  tokens.forEach((token, index) => {
    const normalized = normalizeToken(token);
    if (!isEligible(token, normalized)) {
      return;
    }

    frequency.set(normalized, (frequency.get(normalized) ?? 0) + 1);
    const externalScore = semanticScores?.find(
      (score) => score.start === token.start && score.end === token.end,
    )?.score ?? 0;
    if (semanticScores && externalScore <= 0) {
      return;
    }
    candidates.push({
      index,
      normalized,
      score: externalScore ?? 0,
    });
  });

  if (candidates.length === 0) {
    return new Set();
  }

  candidates.forEach((candidate) => {
    if (semanticScores) {
      return;
    }

    candidate.score = scoreToken(
      tokens[candidate.index],
      candidate.normalized,
      frequency.get(candidate.normalized) ?? 1,
    );
  });

  candidates.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }

    return left.index - right.index;
  });

  const clampedDensity = Math.min(1, Math.max(0, density));
  const target = Math.min(
    candidates.length,
    Math.max(1, Math.round(tokens.length * clampedDensity)),
  );
  const selected = new Set<number>();
  const selectedNormalized = new Map<string, number>();

  for (let gap = 2; gap >= 0 && selected.size < target; gap -= 1) {
    for (const candidate of candidates) {
      if (selected.size >= target) {
        break;
      }
      if (selected.has(candidate.index) || isNearby(candidate.index, selected, gap)) {
        continue;
      }
      if ((selectedNormalized.get(candidate.normalized) ?? 0) >= 1) {
        continue;
      }

      selected.add(candidate.index);
      selectedNormalized.set(
        candidate.normalized,
        (selectedNormalized.get(candidate.normalized) ?? 0) + 1,
      );
    }
  }

  return selected;
}
