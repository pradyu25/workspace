import fs from "node:fs";
import path from "node:path";

const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf8"));
const lock = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "package-lock.json"), "utf8"));

const deps = { ...pkg.dependencies, ...pkg.devDependencies };
const rows = [];

for (const name of Object.keys(deps).sort()) {
  const entry = lock.packages?.[`node_modules/${name}`];
  const version = entry?.version ?? deps[name];
  const license = entry?.license ?? "See package LICENSE";
  rows.push(`| \`${name}\` | \`${version}\` | ${license} |`);
}

const doc = `# Third-Party Dependency Licence Inventory

Generated from \`package.json\` and \`package-lock.json\`. No paid or commercial-only extensions are used.

| Package | Version | Licence |
| --- | --- | --- |
${rows.join("\n")}

## Fonts & Icons
- **Geist / Geist Mono**: Loaded via \`next/font/google\` (SIL Open Font License 1.1).
- **Lucide Icons**: ISC Licence.
`;

fs.writeFileSync(path.resolve(process.cwd(), "DEPENDENCY_LICENSES.md"), doc, "utf8");
console.log(`Generated DEPENDENCY_LICENSES.md with ${rows.length} direct dependencies.`);
