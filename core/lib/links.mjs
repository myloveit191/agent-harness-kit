// Local link and anchor checks for Markdown and HTML. No network access.
import { existsSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { insideRoot, readText } from "./util.mjs";

const isHtml = (path) => /\.html?$/i.test(path);
const isMarkdown = (path) => /\.md$/i.test(path);

function slug(heading) {
  return heading
    .replace(/<[^>]+>/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*~]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

/** Blank out fenced and inline code, keeping line numbers. */
function withoutCode(text) {
  let fence = null;
  return text
    .split(/\r?\n/)
    .map((line) => {
      const marker = line.match(/^\s*(`{3,}|~{3,})/)?.[1][0];
      if (marker && (fence === null || fence === marker)) {
        fence = fence === null ? marker : null;
        return "";
      }
      return fence === null ? line.replace(/(`+)[^`]*\1/g, "") : "";
    })
    .join("\n");
}

function stripHtml(text) {
  const blank = (match) => match.replace(/[^\n]/g, " ");
  return text
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/(<(script|style|textarea|template)\b[^>]*>)([\s\S]*?)(<\/\2\s*>)/gi, (_, open, tag, body, close) => open + blank(body) + close);
}

export function anchorsOf(path, text) {
  const anchors = new Set();
  const source = isHtml(path) ? stripHtml(text) : withoutCode(text);
  for (const match of source.matchAll(/<[a-z][^>]*?\s(?:id|name)\s*=\s*["']([^"']+)["']/gi)) anchors.add(match[1]);
  if (isMarkdown(path)) {
    const seen = new Map();
    // Headings keep their inline code text in the anchor, so read them raw.
    const raw = text.split(/\r?\n/);
    for (const [index, line] of source.split("\n").entries()) {
      if (!/^#{1,6}\s/.test(line)) continue;
      const base = slug(raw[index].replace(/^#{1,6}\s+/, "").replace(/\s+#+\s*$/, ""));
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      anchors.add(count === 0 ? base : `${base}-${count}`);
    }
  }
  return anchors;
}

export function linksOf(path, text) {
  const links = [];
  const source = isHtml(path) ? stripHtml(text) : withoutCode(text);
  const patterns = isHtml(path)
    ? [/<[a-z][^>]*?\s(?:href|src)\s*=\s*["']([^"']*)["']/gi]
    : [
        /\]\(\s*(?:<([^>]*)>|((?:[^\s()]|\([^\s()]*\))+))(?:\s+["'(][^)]*)?\s*\)/g,
        /^ {0,3}\[[^\]]+\]:\s*(?:<([^>]*)>|(\S+))/gm,
      ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const line = source.slice(0, match.index).split("\n").length;
      links.push({ target: (match[1] ?? match[2] ?? "").replace(/&amp;/g, "&"), line });
    }
  }
  return links;
}

export function checkLinks(root, paths) {
  const problems = [];
  const cache = new Map();
  const anchors = (path) => {
    if (!cache.has(path)) cache.set(path, anchorsOf(path, readText(join(root, path))));
    return cache.get(path);
  };
  for (const path of paths) {
    for (const { target, line } of linksOf(path, readText(join(root, path)))) {
      if (!target || /^(?:[a-z][a-z\d+.-]*:|\/)/i.test(target)) continue;
      const report = (reason) => problems.push(`${path}:${line}: ${reason}: ${target}`);
      let file;
      let fragment;
      try {
        const [before, after = ""] = target.split("#", 2);
        file = decodeURIComponent(before.split("?")[0]);
        fragment = decodeURIComponent(after);
      } catch {
        report("badly encoded link");
        continue;
      }
      const destination = file ? posix.normalize(posix.join(posix.dirname(path), file)) : path;
      let absolute;
      try {
        absolute = insideRoot(root, destination);
      } catch {
        report("link leaves the project");
        continue;
      }
      if (!existsSync(absolute)) {
        report("broken link");
      } else if (
        fragment &&
        statSync(absolute).isFile() &&
        (isHtml(destination) || isMarkdown(destination)) &&
        !anchors(destination).has(fragment)
      ) {
        report("missing anchor");
      }
    }
  }
  return problems;
}
