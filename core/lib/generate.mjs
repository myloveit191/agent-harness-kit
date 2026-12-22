// Render one set of skills and roles into each client's native layout.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { HarnessError, listFiles, parseFrontmatter, readText } from "./util.mjs";

const SKILL_ROOTS = { claude: ".claude/skills", codex: ".agents/skills", antigravity: ".agents/skills" };
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function entries(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith("."))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

function addSkills(skills, directory, label) {
  for (const entry of entries(directory)) {
    if (!entry.isDirectory()) continue;
    const path = join(directory, entry.name, "SKILL.md");
    if (!existsSync(path)) {
      throw new HarnessError(`${label}/${entry.name}: SKILL.md must be directly inside the skill folder.`);
    }
    const data = parseFrontmatter(readText(path))?.data;
    if (!NAME.test(entry.name) || data?.name !== entry.name) {
      throw new HarnessError(`${label}/${entry.name}: name must match the folder name, in lowercase-with-hyphens.`);
    }
    if (!data.description || data.description.length > 1024) {
      throw new HarnessError(`${label}/${entry.name}: description is required, 1024 characters at most.`);
    }
    skills.set(entry.name, join(directory, entry.name));
  }
}

function addRoles(roles, directory, label) {
  for (const entry of entries(directory)) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const name = entry.name.slice(0, -3);
    const parsed = parseFrontmatter(readText(join(directory, entry.name)));
    const data = parsed?.data;
    if (!NAME.test(name) || data?.name !== name || !data.description) {
      throw new HarnessError(`${label}/${entry.name}: needs a description and a name that matches the file name.`);
    }
    if (!["read-only", "write"].includes(data.access)) {
      throw new HarnessError(`${label}/${entry.name}: access must be read-only or write.`);
    }
    roles.set(name, { ...data, skills: data.skills ?? [], body: parsed.body.trim() });
  }
}

function yaml(fields) {
  const lines = Object.entries(fields)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? `[${value.join(", ")}]` : JSON.stringify(value)}`);
  return `---\n${lines.join("\n")}\n---\n`;
}

const NOTICE = "Generated from roles/. Do not edit here; edit the source and run harness sync.";

const RENDER_ROLE = {
  claude(role, model) {
    return [
      `.claude/agents/${role.name}.md`,
      `${yaml({
        name: role.name,
        description: role.description,
        model,
        skills: role.skills.length > 0 ? role.skills : undefined,
        disallowedTools: role.access === "read-only" ? "Edit, Write, NotebookEdit" : undefined,
      })}\n<!-- ${NOTICE} -->\n\n${role.body}\n`,
    ];
  },
  codex(role, model) {
    const body = role.body.replace(/\\/g, "\\\\").replace(/"""/g, '""\\"');
    return [
      `.codex/agents/${role.name}.toml`,
      [
        `# ${NOTICE}`,
        `name = ${JSON.stringify(role.name)}`,
        `description = ${JSON.stringify(role.description)}`,
        ...(model ? [`model = ${JSON.stringify(model)}`] : []),
        `developer_instructions = """\n${body}\n"""`,
        "",
      ].join("\n"),
    ];
  },
  antigravity(role, model) {
    return [
      `.agents/agents/${role.name}.md`,
      `${yaml({ name: role.name, description: role.description, model })}\n<!-- ${NOTICE} -->\n\n${role.body}\n`,
    ];
  },
};

/**
 * coreDir holds the released skills/roles; `.project/skills` and
 * `.project/roles` add project ones or replace a core one of the same name.
 */
export function generate(root, coreDir, config) {
  const skills = new Map();
  const roles = new Map();
  addSkills(skills, join(coreDir, "skills"), "skills");
  addRoles(roles, join(coreDir, "roles"), "roles");
  addSkills(skills, join(root, ".project/skills"), ".project/skills");
  addRoles(roles, join(root, ".project/roles"), ".project/roles");

  for (const role of roles.values()) {
    const missing = role.skills.filter((name) => !skills.has(name));
    if (missing.length > 0) {
      throw new HarnessError(`Role ${role.name} refers to missing skills: ${missing.join(", ")}.`);
    }
  }

  const files = new Map();
  for (const client of config.clients) {
    for (const [name, directory] of skills) {
      for (const file of listFiles(directory)) {
        files.set(`${SKILL_ROOTS[client]}/${name}/${file}`, readFileSync(join(directory, file)));
      }
    }
    for (const role of roles.values()) {
      const [path, content] = RENDER_ROLE[client](role, config.models?.[client]?.[role.name]);
      files.set(path, content);
    }
  }
  return files;
}
