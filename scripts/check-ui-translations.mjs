import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const translatedAttributes = new Set([
  "alt",
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-valuetext",
  "placeholder",
  "title",
]);
const findings = [];

function inspectText(source, node, text) {
  if (!/\p{L}/u.test(text)) return;
  const line =
    source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  findings.push(`${source.fileName}:${line}`);
}

function inspectExpression(source, node) {
  if (ts.isStringLiteralLike(node)) inspectText(source, node, node.text);
  if (ts.isTemplateExpression(node)) {
    inspectText(
      source,
      node,
      node.head.text +
        node.templateSpans.map(({ literal }) => literal.text).join(""),
    );
  }
  if (ts.isConditionalExpression(node)) {
    inspectExpression(source, node.whenTrue);
    inspectExpression(source, node.whenFalse);
  }
  if (ts.isParenthesizedExpression(node))
    inspectExpression(source, node.expression);
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.kind;
    if (operator === ts.SyntaxKind.AmpersandAmpersandToken)
      inspectExpression(source, node.right);
    if (
      operator === ts.SyntaxKind.BarBarToken ||
      operator === ts.SyntaxKind.QuestionQuestionToken ||
      operator === ts.SyntaxKind.PlusToken
    ) {
      inspectExpression(source, node.left);
      inspectExpression(source, node.right);
    }
  }
}

function inspectFile(path) {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  function visit(node) {
    if (ts.isJsxText(node)) inspectText(source, node, node.getText(source));
    if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (!ts.isJsxAttribute(node.parent) ||
        translatedAttributes.has(node.parent.name.getText(source)))
    ) {
      inspectExpression(source, node.expression);
    }
    if (
      ts.isJsxAttribute(node) &&
      node.initializer &&
      ts.isStringLiteral(node.initializer) &&
      translatedAttributes.has(node.name.getText(source))
    ) {
      inspectText(source, node.initializer, node.initializer.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

function inspectDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) inspectDirectory(path);
    else if (entry.isFile() && /\.[jt]sx$/.test(entry.name)) inspectFile(path);
  }
}

for (const directory of process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["apps/web/src"])
  inspectDirectory(directory);
if (findings.length) {
  console.error(
    `Use translations for user-facing JSX text:\n${findings.join("\n")}`,
  );
  process.exitCode = 1;
}
