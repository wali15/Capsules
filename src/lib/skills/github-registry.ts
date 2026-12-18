import matter from "gray-matter";
import { inspectSkillSecurity } from "./security";
import type { SkillSecurityFinding } from "./types";

const MAX_SKILL_BYTES = 256 * 1024;
const FETCH_TIMEOUT_MS = 5000;

export interface ParsedGitHubSkillRef {
  owner: string;
  repo: string;
  ref: string;
  subdir: string;
  rawUrl: string;
  repoUrl: string;
}

export interface LoadedGitHubSkill {
  ref: ParsedGitHubSkillRef;
  name: string;
  description: string;
  author: string;
  license: string;
  instructions: string;
  securityFindings: SkillSecurityFinding[];
  metrics: {
    fetchMs: number;
    parseMs: number;
    scanMs: number;
    totalMs: number;
  };
}

export function parseGitHubSkillUrl(input: string): ParsedGitHubSkillRef {
  if (input.includes("..")) {
    throw new Error("Path traversal segments are not allowed.");
  }
  let parsed: URL;
  try {
    parsed = new URL(input.trim());
  } catch {
    throw new Error("Invalid GitHub URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Only https:// GitHub URLs are allowed.");
  }
  if (parsed.hostname !== "github.com" && parsed.hostname !== "raw.githubusercontent.com") {
    throw new Error(`Unsupported host: ${parsed.hostname}. Only github.com is allowed.`);
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    throw new Error("GitHub URL must include owner and repository.");
  }
  if (segments.some((s) => s === ".." || s === ".")) {
    throw new Error("Path traversal segments are not allowed.");
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/, "");
  let ref = "main";
  let subdir = "";

  if (segments[2] === "tree" && segments.length >= 4) {
    ref = segments[3];
    subdir = segments.slice(4).join("/");
  } else if (segments[2] === "blob" && segments.length >= 5) {
    ref = segments[3];
    const fileParts = segments.slice(4);
    if (fileParts[fileParts.length - 1]?.toUpperCase() === "SKILL.MD") {
      fileParts.pop();
    }
    subdir = fileParts.join("/");
  }

  const skillPath = subdir ? `${subdir}/SKILL.md` : "SKILL.md";
  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${skillPath}`;
  const repoUrl = `https://github.com/${owner}/${repo}`;

  return { owner, repo, ref, subdir, rawUrl, repoUrl };
}

export function parseSkillMarkdown(
  rawMarkdown: string,
  ref: ParsedGitHubSkillRef
): Omit<LoadedGitHubSkill, "metrics"> {
  const parseStart = Date.now();
  const { data, content } = matter(rawMarkdown);
  const instructions = content.trim();
  if (!instructions) {
    throw new Error("SKILL.md contains no instructions.");
  }

  const scanStart = Date.now();
  const securityFindings = inspectSkillSecurity(instructions);
  void parseStart;
  void scanStart;

  return {
    ref,
    name: String(data.name || ref.subdir || ref.repo),
    description: String(data.description || ""),
    author: String(data.author || ref.owner),
    license: String(data.license || "See repository"),
    instructions,
    securityFindings,
  };
}

async function resolveDefaultBranch(owner: string, repo: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      signal: controller.signal,
      redirect: "error",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "CAPSULE-Skill-Loader",
      },
    });
    if (res.status === 404) {
      throw new Error(`Repository not found or private: https://github.com/${owner}/${repo}`);
    }
    if (!res.ok) return "main";
    const data = (await res.json()) as { default_branch?: string };
    return data.default_branch || "main";
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAndInspectGitHubSkill(
  githubUrl: string
): Promise<LoadedGitHubSkill> {
  const totalStart = Date.now();
  const ref = parseGitHubSkillUrl(githubUrl);

  const hasExplicitRef =
    githubUrl.includes("/tree/") || githubUrl.includes("/blob/");
  if (!hasExplicitRef) {
    ref.ref = await resolveDefaultBranch(ref.owner, ref.repo);
    const skillPath = ref.subdir ? `${ref.subdir}/SKILL.md` : "SKILL.md";
    ref.rawUrl = `https://raw.githubusercontent.com/${ref.owner}/${ref.repo}/${ref.ref}/${skillPath}`;
  }

  const fetchStart = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let rawText = "";
  try {
    const res = await fetch(ref.rawUrl, {
      signal: controller.signal,
      redirect: "error",
      headers: { Accept: "text/plain" },
    });
    if (res.status === 404) {
      throw new Error(
        `SKILL.md not found at ${ref.rawUrl}. Verify the branch (${ref.ref}) or pass a specific skill subdirectory URL (e.g. ${ref.repoUrl}/tree/${ref.ref}/<skill-dir>).`
      );
    }
    if (!res.ok) {
      throw new Error(`GitHub returned HTTP ${res.status} for ${ref.rawUrl}`);
    }
    const contentLength = Number(res.headers.get("content-length") || 0);
    if (contentLength > MAX_SKILL_BYTES) {
      throw new Error("SKILL.md exceeds 256 KB size limit.");
    }
    rawText = await res.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_SKILL_BYTES) {
      throw new Error("SKILL.md exceeds 256 KB size limit.");
    }
  } finally {
    clearTimeout(timer);
  }
  const fetchMs = Date.now() - fetchStart;

  const parseStart = Date.now();
  const { data, content } = matter(rawText);
  const instructions = content.trim();
  if (!instructions) {
    throw new Error("SKILL.md contains no instructions.");
  }
  const parseMs = Date.now() - parseStart;

  const scanStart = Date.now();
  const securityFindings = inspectSkillSecurity(instructions);
  const scanMs = Date.now() - scanStart;

  return {
    ref,
    name: String(data.name || ref.subdir || ref.repo),
    description: String(data.description || ""),
    author: String(data.author || ref.owner),
    license: String(data.license || "See repository"),
    instructions,
    securityFindings,
    metrics: {
      fetchMs,
      parseMs,
      scanMs,
      totalMs: Date.now() - totalStart,
    },
  };
}
