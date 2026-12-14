#!/usr/bin/env node
// Checks the translation files (src/i18n/locales/<lang>/<namespace>.json):
//  1. every text in one language exists in the others, including both the
//     _one and _other plural forms, and
//  2. every key the code asks for exists in every language.
// Exits with code 1 and lists the problems if anything is missing.
// Run: npm run check:translations
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, basename } from "node:path";

const LOCALES = "src/i18n/locales";
const LANGS = readdirSync(LOCALES).filter((name) => statSync(join(LOCALES, name)).isDirectory());
// en, fr and sq all use the "one" and "other" plural forms, so those must
// match exactly; extra forms some languages have (French "many") are optional
const EXTRA_PLURAL = /_(zero|two|few|many)$/;

/** { lang: { namespace: json } } */
const data = {};
for (const lang of LANGS) {
  data[lang] = {};
  for (const file of readdirSync(join(LOCALES, lang)).filter((f) => f.endsWith(".json"))) {
    data[lang][basename(file, ".json")] = JSON.parse(readFileSync(join(LOCALES, lang, file), "utf8"));
  }
}

const problems = [];

// 1. Same texts in every language ------------------------------------------

/** All keys of a namespace (optional plural forms removed). */
function flatKeys(node, ns, prefix = "", out = new Set()) {
  for (const [key, value] of Object.entries(node)) {
    // backupText is keyed by whole English sentences: no nesting, no plurals
    if (ns === "backupText") {
      out.add(key);
      continue;
    }
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") flatKeys(value, ns, path, out);
    else out.add(path.replace(EXTRA_PLURAL, "_other"));
  }
  return out;
}

const namespaces = new Set(LANGS.flatMap((lang) => Object.keys(data[lang])));
for (const ns of namespaces) {
  const keysByLang = Object.fromEntries(
    LANGS.map((lang) => [lang, data[lang][ns] ? flatKeys(data[lang][ns], ns) : null])
  );
  for (const lang of LANGS) {
    if (!keysByLang[lang]) {
      problems.push(`${lang}/${ns}.json is missing`);
      continue;
    }
    for (const other of LANGS) {
      if (other === lang || !keysByLang[other]) continue;
      for (const key of keysByLang[other]) {
        if (!keysByLang[lang].has(key)) problems.push(`${lang}/${ns}.json: missing "${key}" (exists in ${other})`);
      }
    }
  }
}

// 2. Keys used in the code exist ---------------------------------------------

function has(lang, ns, key) {
  let node = data[lang][ns];
  if (node === undefined) return false;
  if (ns === "backupText") return key in node;
  const parts = key.split(".");
  for (let i = 0; i < parts.length; i += 1) {
    if (!node || typeof node !== "object") return false;
    const part = parts[i];
    if (part in node) {
      node = node[part];
      continue;
    }
    // t("days", { count }) is stored as days_one / days_other
    return i === parts.length - 1 && `${part}_other` in node;
  }
  return true;
}

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

const missingInCode = new Set();
function check(file, ns, key) {
  for (const lang of LANGS) {
    if (!has(lang, ns, key)) missingInCode.add(`${file}: "${ns}:${key}" missing in ${lang}`);
  }
}

for (const file of sourceFiles("src")) {
  const source = readFileSync(file, "utf8");

  // function tr(key) { return i18n.t(`ns:prefix.${key}`) } ... tr("key")
  const prefix =
    /i18n\.t\(`([a-zA-Z]+):([\w.]*)\$\{key\}`/.exec(source) ??
    /i18n\.t\(`([a-zA-Z]+):()\$\{key\}`/.exec(source);
  if (prefix && source.includes("function tr(")) {
    for (const [, key] of source.matchAll(/\btr\("([\w.]+)"/g)) check(file, prefix[1], prefix[2] + key);
  }

  // i18n.t("ns:key")
  for (const [, ns, key] of source.matchAll(/i18n\.t\(\s*"([a-zA-Z]+):([\w.]+)"/g)) check(file, ns, key);

  // useTranslation("ns") + t("key"): only when the file uses one namespace
  const nss = new Set([...source.matchAll(/useTranslation\("(\w+)"\)/g)].map((m) => m[1]));
  if (nss.size === 1 && source.includes("const { t }")) {
    const [ns] = nss;
    for (const [, raw] of source.matchAll(/\bt\("([\w.:]+)"/g)) {
      const [n2, k2] = raw.includes(":") ? raw.split(":", 2) : [ns, raw];
      check(file, n2, k2);
    }
  }
}

problems.push(...missingInCode);

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} translation problem(s).`);
  process.exit(1);
}
console.log(`Translations OK: ${LANGS.join(", ")} · ${namespaces.size} namespaces.`);
